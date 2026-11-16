import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { ApiError, createProvider } from "./lib/provider.js";

const root = dirname(fileURLToPath(import.meta.url));

function decodeForm(source) {
  const result = Object.create(null);
  const entries = [...new URLSearchParams(source)];
  if (entries.length > 1000) throw new ApiError("Too many form parameters.");
  for (const [key, value] of entries) {
    const path = key.match(/[^\[\]]+/g) || [];
    if (
      path.length > 8 ||
      path.some((part) =>
        ["__proto__", "prototype", "constructor"].includes(part),
      ) ||
      !path.length
    )
      throw new ApiError("Invalid form parameter.");
    let target = result;
    for (let i = 0; i < path.length - 1; i++) {
      const nextArray = /^\d+$/.test(path[i + 1]);
      if (nextArray && Number(path[i + 1]) > 49)
        throw new ApiError("Array index too large.");
      target[path[i]] ??= nextArray ? [] : Object.create(null);
      if (typeof target[path[i]] !== "object")
        throw new ApiError("Conflicting form parameters.");
      target = target[path[i]];
    }
    target[path.at(-1)] = value;
  }
  return result;
}
async function readBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 65536) throw new ApiError("Request body exceeds 64 KB.", 413);
    chunks.push(chunk);
  }
  const source = Buffer.concat(chunks).toString("utf8");
  try {
    if (
      (req.headers["content-type"] || "").includes(
        "application/x-www-form-urlencoded",
      )
    )
      return decodeForm(source);
    const body = source ? JSON.parse(source) : {};
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new ApiError("Request body must be an object.");
    }
    return body;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("Invalid request body.");
  }
}
function json(res, status, body, headers = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    ...headers,
  });
  res.end(JSON.stringify(body));
}

export async function startServer(options = {}) {
  const port = options.port ?? Number(process.env.MOCK_PAYMENT_PORT || 4243);
  const apiKey =
    options.apiKey ??
    process.env.MOCK_PAYMENT_API_KEY ??
    "sk_test_mock_marketspace";
  const webhookSecret =
    options.webhookSecret ??
    process.env.MOCK_PAYMENT_WEBHOOK_SECRET ??
    "whsec_mock_marketspace";
  // Do not accidentally reuse an actual credential pasted from a payment account.
  if (!apiKey.startsWith("sk_test_mock_"))
    throw new Error(
      "Use a simulator key beginning sk_test_mock_, never a real Stripe credential.",
    );
  let provider;
  let origin;
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    try {
      const incoming = new URL(req.url, `http://${req.headers.host}`);
      if (!["127.0.0.1", "localhost"].includes(incoming.hostname))
        throw new ApiError("Loopback Host required.", 403);
      if (
        req.method === "POST" &&
        req.headers.origin &&
        req.headers.origin !== incoming.origin
      )
        throw new ApiError(
          "Cross-origin browser mutations are not allowed.",
          403,
        );
      if (incoming.pathname === "/health" && req.method === "GET")
        return json(res, 200, {
          status: "ok",
          provider: "local-simulator",
          realPayments: false,
        });
      const api =
        incoming.pathname.startsWith("/v1/") ||
        incoming.pathname.startsWith("/__admin/");
      if (api && req.headers.authorization !== `Bearer ${apiKey}`)
        throw new ApiError(
          "Invalid mock API key.",
          401,
          "api_key_invalid",
          "authentication_error",
        );
      const sessionMatch = incoming.pathname.match(
        /^\/v1\/checkout\/sessions\/([^/]+)(?:\/(line_items|expire))?$/,
      );
      if (
        incoming.pathname === "/v1/checkout/sessions" &&
        req.method === "POST"
      ) {
        const { session, replay } = await provider.create(
          await readBody(req),
          req.headers["idempotency-key"],
        );
        return json(res, 200, session, {
          "Idempotent-Replayed": String(replay),
          "Request-Id": `req_mock_${Date.now()}`,
        });
      }
      if (incoming.pathname === "/v1/checkout/sessions" && req.method === "GET")
        return json(res, 200, {
          object: "list",
          data: provider.inspect().sessions.slice(0, 50),
          has_more: provider.inspect().sessions.length > 50,
          url: incoming.pathname,
        });
      if (sessionMatch) {
        const [, sessionId, action] = sessionMatch;
        if (req.method === "GET" && !action)
          return json(res, 200, await provider.get(sessionId));
        if (req.method === "GET" && action === "line_items")
          return json(res, 200, provider.lines(sessionId));
        if (req.method === "POST" && action === "expire")
          return json(res, 200, await provider.expire(sessionId));
      }
      const intentMatch = incoming.pathname.match(
        /^\/v1\/payment_intents\/([^/]+)$/,
      );
      if (intentMatch && req.method === "GET")
        return json(res, 200, provider.paymentIntent(intentMatch[1]));
      if (incoming.pathname === "/v1/events" && req.method === "GET")
        return json(res, 200, {
          object: "list",
          data: provider.inspect().events.slice(0, 50),
          has_more: provider.inspect().events.length > 50,
          url: incoming.pathname,
        });
      if (incoming.pathname === "/__admin/state" && req.method === "GET")
        return json(res, 200, provider.inspect());
      const retryMatch = incoming.pathname.match(
        /^\/__admin\/events\/([^/]+)\/retry$/,
      );
      if (retryMatch && req.method === "POST") {
        const body = await readBody(req);
        await provider.resend(retryMatch[1], body.copies ?? 1);
        return json(res, 200, { queued: true });
      }
      const viewMatch = incoming.pathname.match(/^\/__checkout\/([^/]+)$/);
      if (viewMatch && req.method === "GET")
        return json(res, 200, await provider.checkoutView(viewMatch[1]));
      const payMatch = incoming.pathname.match(/^\/__checkout\/([^/]+)\/pay$/);
      if (payMatch && req.method === "POST") {
        const body = await readBody(req);
        const result = await provider.pay(
          payMatch[1],
          body.clientToken,
          body.scenario,
          body.action || "pay",
        );
        if (result.lostResponse) {
          // A bare socket drop can be transparently retried by Chromium.
          // A gateway timeout makes this learning scenario deterministic.
          return json(res, 504, {
            error: {
              type: "api_error",
              code: "mock_response_lost",
              message: "The response was lost. Payment may already have succeeded. Press Recover / refresh status instead of starting a new order.",
            },
          });
        }
        return json(res, 200, result);
      }
      const staticFiles = {
        "/app.js": ["app.js", "text/javascript"],
        "/style.css": ["style.css", "text/css"],
      };
      if (staticFiles[incoming.pathname] && req.method === "GET") {
        const [file, type] = staticFiles[incoming.pathname];
        res.writeHead(200, { "Content-Type": `${type}; charset=utf-8` });
        return res.end(await readFile(join(root, "public", file)));
      }
      if (
        req.method === "GET" &&
        (incoming.pathname === "/" ||
          incoming.pathname === "/return" ||
          /^\/checkout\/cs_test_mock_[a-f0-9]+$/.test(incoming.pathname))
      ) {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(await readFile(join(root, "public/index.html")));
      }
      throw new ApiError(
        `No mock route ${req.method} ${incoming.pathname}.`,
        404,
        "resource_missing",
      );
    } catch (error) {
      if (res.destroyed) return;
      const known = error instanceof ApiError;
      json(res, known ? error.status : 500, {
        error: {
          type: error.type || "api_error",
          code: error.code || "internal_error",
          message: known
            ? error.message
            : "Mock provider failed to process the request.",
          ...(error.decline_code ? { decline_code: error.decline_code } : {}),
        },
      });
      if (!known) console.error("Mock provider error:", error.name);
    }
  });
  // Initialise the provider before accepting requests (port 0 is useful in tests).
  const webhookUrl =
    options.webhookUrl ??
    process.env.MOCK_PAYMENT_WEBHOOK_URL ??
    "http://127.0.0.1:5000/api/webhooks/mock-payments";
  origin = `http://127.0.0.1:${port}`;
  provider = await createProvider({
    origin,
    webhookUrl,
    webhookSecret,
    storePath: options.memory ? null : join(root, ".data/state.json"),
    retryMs: options.retryMs,
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  const actualPort = server.address().port;
  if (port === 0) {
    origin = `http://127.0.0.1:${actualPort}`;
    provider = await createProvider({
      origin,
      webhookUrl,
      webhookSecret,
      storePath: null,
      retryMs: options.retryMs,
    });
  }
  const interval = setInterval(() => {
    provider
      .tick()
      .catch((error) => console.error("Mock delivery error:", error.name));
  }, 500);
  interval.unref();
  return {
    server,
    provider,
    origin,
    close: async () => {
      clearInterval(interval);
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await provider.save();
    },
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const running = await startServer();
  console.log(`Local payment simulator: ${running.origin} (no real payments)`);
  console.log(
    "Marketspace checkout integration is not implemented. See mock-payments/README.md.",
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => {
      running.close().then(() => process.exit(0));
    });
}
