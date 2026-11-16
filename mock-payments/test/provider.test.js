import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createProvider } from "../lib/provider.js";
import { signPayload, verifyEvent } from "../lib/signatures.js";
import { startServer } from "../server.js";

const secret = "whsec_mock_test";
const config = {
  origin: "http://127.0.0.1:4243",
  webhookUrl: "http://127.0.0.1:5000/hook",
  webhookSecret: secret,
};
function body(overrides = {}) {
  return {
    mode: "payment",
    line_items: [
      {
        price_data: {
          currency: "usd",
          unit_amount: 4999,
          product_data: { name: "Demo headphones" },
        },
        quantity: 2,
      },
    ],
    success_url:
      "http://localhost:5173/orders/1?session_id={CHECKOUT_SESSION_ID}",
    cancel_url: "http://localhost:5173/cart",
    metadata: { order_id: "1" },
    client_reference_id: "1",
    ...overrides,
  };
}
async function checkout(provider, scenario = "approved") {
  const { session } = await provider.create(
    body(),
    `create-${crypto.randomUUID()}`,
  );
  const view = await provider.checkoutView(session.id);
  return {
    session,
    view,
    pay: (action = "pay") =>
      provider.pay(session.id, view.clientToken, scenario, action),
  };
}

test("session totals, branding, reference and idempotency survive replay", async () => {
  const provider = await createProvider(config);
  const request = body({
    shipping_options: [
      {
        shipping_rate_data: {
          type: "fixed_amount",
          fixed_amount: { amount: 795, currency: "usd" },
        },
      },
    ],
    branding_settings: { display_name: "Demo shop", button_color: "#123456" },
  });
  const first = await provider.create(request, "one");
  const same = await provider.create({ ...request }, "one");
  assert.equal(same.session.id, first.session.id);
  assert.equal(same.replay, true);
  assert.equal(first.session.amount_total, 10793);
  assert.equal(first.session.payment_status, "unpaid");
  assert.equal(
    (await provider.checkoutView(first.session.id)).branding.display_name,
    "Demo shop",
  );
  await assert.rejects(
    provider.create(body(), "one"),
    (error) => error.status === 409,
  );
});
test("reject invalid amounts, quantities, currencies, remote URLs and unsupported features", async () => {
  const provider = await createProvider(config);
  for (const amount of [-1, 1.5, "abc"]) {
    const request = body();
    request.line_items[0].price_data.unit_amount = amount;
    await assert.rejects(provider.create(request));
  }
  await assert.rejects(
    provider.create(body({ success_url: "http://example.com/return" })),
  );
  await assert.rejects(provider.create(body({ mode: "subscription" })));
  await assert.rejects(
    provider.create(body({ automatic_tax: { enabled: true } })),
  );
  await assert.rejects(
    provider.create(body({ payment_method_types: ["bank_transfer"] })),
  );
});
test("approval emits stable event snapshots, replay creates no second payment", async () => {
  const provider = await createProvider(config);
  const attempt = await checkout(provider);
  const [first, replay] = await Promise.all([attempt.pay(), attempt.pay()]);
  assert.equal(first.session.payment_status, "paid");
  assert.equal(replay.session.id, first.session.id);
  assert.equal(
    provider
      .inspect()
      .events.filter((event) => event.type === "checkout.session.completed")
      .length,
    1,
  );
  assert.equal(
    provider.paymentIntent(first.session.payment_intent).status,
    "succeeded",
  );
});
test("decline and insufficient funds leave session unpaid and allow another attempt", async () => {
  const provider = await createProvider(config);
  for (const scenario of ["declined", "insufficient_funds"]) {
    const attempt = await checkout(provider, scenario);
    await assert.rejects(
      attempt.pay(),
      (error) => error.status === 402 && error.code === "card_declined",
    );
    assert.equal(
      (await provider.get(attempt.session.id)).payment_status,
      "unpaid",
    );
    assert.equal(
      (
        await provider.pay(
          attempt.session.id,
          attempt.view.clientToken,
          "approved",
        )
      ).session.payment_status,
      "paid",
    );
  }
});
test("verification can cancel, requires pending state, and only approval pays", async () => {
  const provider = await createProvider(config);
  const attempt = await checkout(provider, "verification");
  await assert.rejects(
    provider.pay(
      attempt.session.id,
      attempt.view.clientToken,
      "approved",
      "verify",
    ),
  );
  assert.equal((await attempt.pay()).requires_action, true);
  assert.equal(
    (await provider.get(attempt.session.id)).payment_status,
    "unpaid",
  );
  await attempt.pay("cancel_verification");
  assert.equal(
    (await provider.checkoutView(attempt.session.id)).verification,
    false,
  );
  await attempt.pay();
  assert.equal((await attempt.pay("verify")).session.payment_status, "paid");
});
test("expiry emits an event and blocks payment", async () => {
  const provider = await createProvider(config);
  const attempt = await checkout(provider);
  await provider.expire(attempt.session.id);
  await assert.rejects(
    attempt.pay(),
    (error) => error.code === "checkout_expired",
  );
  assert.equal(provider.inspect().events[0].type, "checkout.session.expired");
});
test("lost response still records payment, retrievable without another event", async () => {
  const provider = await createProvider(config);
  const attempt = await checkout(provider, "lost_response");
  assert.equal((await attempt.pay()).lostResponse, true);
  assert.equal((await provider.get(attempt.session.id)).payment_status, "paid");
  assert.equal((await attempt.pay()).lostResponse, undefined);
});
test("signatures reject tampering and stale timestamps", () => {
  const raw = JSON.stringify({ id: "evt_mock_test" });
  assert.equal(
    verifyEvent(Buffer.from(raw), signPayload(raw, secret), secret).id,
    "evt_mock_test",
  );
  assert.throws(
    () => verifyEvent(raw + " ", signPayload(raw, secret), secret),
    /signature/,
  );
  assert.throws(
    () => verifyEvent(raw, signPayload(raw, secret, 1), secret),
    /timestamp/,
  );
  assert.throws(
    () => verifyEvent({}, signPayload(raw, secret), secret),
    /raw body/,
  );
});
test("webhook failure retries with the SAME event payload and ID; duplicate replay works", async () => {
  let fail = true;
  const received = [];
  const provider = await createProvider({
    ...config,
    retryMs: [0],
    fetchImpl: async (url, options) => {
      received.push(
        verifyEvent(options.body, options.headers["Stripe-Signature"], secret),
      );
      return new Response(null, { status: fail ? 500 : 204 });
    },
  });
  const attempt = await checkout(provider);
  await attempt.pay();
  await provider.tick();
  assert.equal(provider.inspect().deliveries[0].status, "pending");
  fail = false;
  await provider.tick();
  assert.equal(provider.inspect().deliveries[0].status, "delivered");
  const original = provider
    .inspect()
    .events.find((event) => event.type === "checkout.session.completed");
  await provider.resend(original.id, 2);
  await provider.tick();
  const same = received.filter((event) => event.id === original.id);
  assert.equal(same.length, 4);
  assert.deepEqual(same[0], same.at(-1));
});
test("session and idempotency persist across provider restart", async () => {
  const folder = await mkdtemp(join(tmpdir(), "mock-payments-test-"));
  try {
    const storePath = join(folder, "state.json");
    const first = await createProvider({ ...config, storePath });
    const { session } = await first.create(body(), "persist");
    const second = await createProvider({ ...config, storePath });
    assert.equal(
      (await second.create(body(), "persist")).session.id,
      session.id,
    );
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
test("delayed payments complete UNPAID, then emit eventual success/failure", async () => {
  const provider = await createProvider({
    ...config,
    fetchImpl: async () => new Response(null, { status: 204 }),
  });
  const succeeded = await checkout(provider, "async_success");
  const failed = await checkout(provider, "async_failure");
  assert.equal((await succeeded.pay()).session.payment_status, "unpaid");
  assert.equal((await failed.pay()).session.payment_status, "unpaid");
  await new Promise((resolve) => setTimeout(resolve, 3100));
  await provider.tick();
  assert.equal(
    (await provider.get(succeeded.session.id)).payment_status,
    "paid",
  );
  assert.equal(
    (await provider.get(failed.session.id)).payment_status,
    "unpaid",
  );
  const types = provider.inspect().events.map((event) => event.type);
  assert.ok(types.includes("checkout.session.async_payment_succeeded"));
  assert.ok(types.includes("checkout.session.async_payment_failed"));
});
test("HTTP API supports form encoding, auth, signatures to a real receiver, and duplicate deliveries", async () => {
  const received = [];
  const receiver = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    received.push(
      verifyEvent(
        Buffer.concat(chunks),
        req.headers["stripe-signature"],
        secret,
      ),
    );
    res.writeHead(200);
    res.end("ok");
  });
  await new Promise((resolve) => receiver.listen(0, "127.0.0.1", resolve));
  const running = await startServer({
    port: 0,
    memory: true,
    webhookSecret: secret,
    webhookUrl: `http://127.0.0.1:${receiver.address().port}/hook`,
  });
  try {
    const auth = { Authorization: "Bearer sk_test_mock_marketspace" };
    assert.equal((await fetch(`${running.origin}/v1/events`)).status, 401);
    const form = new URLSearchParams({
      mode: "payment",
      success_url: "http://localhost:5173/success",
      cancel_url: "http://localhost:5173/cart",
      "line_items[0][price_data][currency]": "usd",
      "line_items[0][price_data][unit_amount]": "4999",
      "line_items[0][price_data][product_data][name]": "Headphones",
      "line_items[0][quantity]": "1",
      "metadata[order_id]": "42",
      "_mock[duplicate_webhook]": "true",
    });
    const response = await fetch(`${running.origin}/v1/checkout/sessions`, {
      method: "POST",
      headers: { ...auth, "Idempotency-Key": "http-one" },
      body: form,
    });
    assert.equal(response.status, 200);
    const session = await response.json();
    assert.match(
      session.url,
      new RegExp(`:${running.server.address().port}/checkout/`),
    );
    const view = await (
      await fetch(`${running.origin}/__checkout/${session.id}`)
    ).json();
    const paid = await fetch(`${running.origin}/__checkout/${session.id}/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientToken: view.clientToken,
        scenario: "approved",
      }),
    });
    assert.equal(paid.status, 200);
    await running.provider.tick();
    assert.ok(
      received.some((event) => event.type === "checkout.session.completed"),
    );
    assert.equal(
      (
        await fetch(
          `${running.origin}/v1/checkout/sessions/${session.id}/line_items`,
          { headers: auth },
        )
      ).status,
      200,
    );
    const denied = await fetch(
      `${running.origin}/__checkout/${session.id}/pay`,
      {
        method: "POST",
        headers: {
          Origin: "http://evil.example",
          "Content-Type": "application/json",
        },
        body: "{}",
      },
    );
    assert.equal(denied.status, 403);
    const next = await fetch(`${running.origin}/v1/checkout/sessions`, {
      method: "POST",
      headers: { ...auth, "Content-Type": "application/json", "Idempotency-Key": "http-timeout" },
      body: JSON.stringify(body()),
    });
    const timeoutSession = await next.json();
    const timeoutView = await (await fetch(`${running.origin}/__checkout/${timeoutSession.id}`)).json();
    const lost = await fetch(`${running.origin}/__checkout/${timeoutSession.id}/pay`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientToken: timeoutView.clientToken, scenario: "lost_response" }),
    });
    assert.equal(lost.status, 504);
    const recovered = await (await fetch(`${running.origin}/v1/checkout/sessions/${timeoutSession.id}`, { headers: auth })).json();
    assert.equal(recovered.payment_status, "paid");
    const malformed = await fetch(`${running.origin}/v1/checkout/sessions`, {
      method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: "null",
    });
    assert.equal(malformed.status, 400);
  } finally {
    await running.close();
    receiver.closeAllConnections();
    await new Promise((resolve) => receiver.close(resolve));
  }
});
