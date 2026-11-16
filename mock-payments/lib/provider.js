import { randomUUID, randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { dirname } from "node:path";
import { signPayload } from "./signatures.js";

export const SCENARIOS = [
  "approved",
  "declined",
  "insufficient_funds",
  "verification",
  "async_success",
  "async_failure",
  "lost_response",
  "expired",
];
const id = (prefix) => `${prefix}_mock_${randomUUID().replaceAll("-", "")}`;
const now = () => Math.floor(Date.now() / 1000);
export class ApiError extends Error {
  constructor(
    message,
    status = 400,
    code = "parameter_invalid",
    type = "invalid_request_error",
  ) {
    super(message);
    Object.assign(this, { status, code, type });
  }
}
export function loopbackUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new ApiError("URL must be an absolute localhost HTTP URL.");
  }
  if (
    url.protocol !== "http:" ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.username ||
    url.password
  )
    throw new ApiError("This simulator only permits HTTP loopback URLs.");
  return url;
}
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])]),
    );
  return value;
}
function integer(value, minimum, maximum, field) {
  const parsed =
    typeof value === "number"
      ? value
      : /^\d+$/.test(value ?? "")
        ? Number(value)
        : NaN;
  if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum)
    throw new ApiError(
      `${field} must be an integer between ${minimum} and ${maximum}.`,
    );
  return parsed;
}
function text(value, field, maximum = 200, required = false) {
  if (value == null && !required) return null;
  if (
    typeof value !== "string" ||
    value.length > maximum ||
    (required && !value.trim())
  )
    throw new ApiError(`Invalid ${field}.`);
  return value;
}

export async function createProvider({
  origin,
  webhookUrl,
  webhookSecret,
  storePath = null,
  retryMs = [1000, 5000, 15000, 60000],
  fetchImpl = fetch,
}) {
  loopbackUrl(origin);
  loopbackUrl(webhookUrl);
  let state = {
    sessions: {},
    intents: {},
    events: [],
    deliveries: [],
    keys: {},
  };
  if (storePath) {
    try {
      state = JSON.parse(await readFile(storePath, "utf8"));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  let writes = Promise.resolve();
  let draining = false;
  async function save() {
    if (!storePath) return;
    const snapshot = JSON.stringify(state);
    const current = writes.then(async () => {
      await mkdir(dirname(storePath), { recursive: true });
      await writeFile(`${storePath}.tmp`, snapshot, { mode: 0o600 });
      await rename(`${storePath}.tmp`, storePath);
    });
    writes = current.catch(() => {});
    await current;
  }
  function emit(type, object, record, delayMs = 0) {
    const event = {
      id: id("evt"),
      object: "event",
      api_version: "mock-2026-11-16",
      created: now(),
      livemode: false,
      type,
      data: { object: structuredClone(object) },
      pending_webhooks: 1,
      request: { id: null, idempotency_key: record.idempotencyKey || null },
    };
    state.events.push(event);
    const copies = record.simulation.duplicate_webhook ? 2 : 1;
    for (let i = 0; i < copies; i++)
      state.deliveries.push({
        id: id("delivery"),
        eventId: event.id,
        attempts: [],
        status: "pending",
        nextAt: Date.now() + delayMs + i * 50,
      });
    return event;
  }
  function intent(record, status, lastError = null) {
    const session = record.session;
    const payment = {
      id: session.payment_intent,
      object: "payment_intent",
      amount: session.amount_total,
      currency: session.currency,
      status,
      metadata: session.metadata,
      livemode: false,
      created: session.created,
      last_payment_error: lastError,
    };
    state.intents[payment.id] = payment;
    return payment;
  }
  function recordFor(sessionId) {
    const record = state.sessions[sessionId];
    if (!record)
      throw new ApiError("No such checkout session.", 404, "resource_missing");
    return record;
  }
  async function expire(record) {
    if (record.session.status !== "open") return;
    record.session.status = "expired";
    record.verification = false;
    intent(record, "canceled");
    emit("checkout.session.expired", record.session, record);
    await save();
  }
  async function get(sessionId) {
    const record = recordFor(sessionId);
    if (record.session.status === "open" && record.session.expires_at <= now())
      await expire(record);
    return structuredClone(record.session);
  }
  async function create(body, key) {
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new ApiError("Expected an object.");
    const allowed = [
      "mode",
      "line_items",
      "success_url",
      "cancel_url",
      "client_reference_id",
      "customer_email",
      "metadata",
      "expires_at",
      "branding_settings",
      "custom_text",
      "shipping_options",
      "payment_method_types",
      "_mock",
    ];
    for (const field of Object.keys(body))
      if (!allowed.includes(field))
        throw new ApiError(`Unsupported simulator parameter: ${field}.`);
    if (body.mode !== "payment")
      throw new ApiError("Only mode=payment is implemented.");
    if (
      body.payment_method_types &&
      JSON.stringify(body.payment_method_types) !== '["card"]'
    )
      throw new ApiError("Only payment_method_types=[card] is implemented.");
    loopbackUrl(body.success_url);
    loopbackUrl(body.cancel_url);
    if (
      !Array.isArray(body.line_items) ||
      !body.line_items.length ||
      body.line_items.length > 50
    )
      throw new ApiError("Provide 1–50 line_items using price_data.");
    const lines = body.line_items.map((line) => {
      const price = line?.price_data;
      const currency = text(
        price?.currency,
        "currency",
        3,
        true,
      )?.toLowerCase();
      if (!["usd", "gbp", "eur"].includes(currency))
        throw new ApiError("Supported currencies: usd, gbp, eur.");
      const unit_amount = integer(
        price.unit_amount,
        0,
        100000000,
        "unit_amount",
      );
      const quantity = integer(line.quantity, 1, 99, "quantity");
      return {
        id: id("li"),
        object: "item",
        description: text(price.product_data?.name, "product name", 160, true),
        quantity,
        currency,
        amount_subtotal: unit_amount * quantity,
        amount_total: unit_amount * quantity,
        price: { object: "price", unit_amount, currency },
      };
    });
    const currency = lines[0].currency;
    if (lines.some((line) => line.currency !== currency))
      throw new ApiError("All line items must use one currency.");
    const subtotal = lines.reduce((sum, line) => sum + line.amount_total, 0);
    if (!Number.isSafeInteger(subtotal) || subtotal > 100000000)
      throw new ApiError("Session amount exceeds this simulator's limit.");
    let shipping = 0;
    if (body.shipping_options) {
      if (
        !Array.isArray(body.shipping_options) ||
        body.shipping_options.length !== 1
      )
        throw new ApiError(
          "Simulator supports one selected shipping_options entry.",
        );
      const rate = body.shipping_options[0]?.shipping_rate_data;
      if (
        rate?.type !== "fixed_amount" ||
        rate.fixed_amount?.currency !== currency
      )
        throw new ApiError(
          "Shipping requires fixed_amount and the session currency.",
        );
      shipping = integer(
        rate.fixed_amount.amount,
        0,
        1000000,
        "shipping amount",
      );
    }
    const metadata = body.metadata ?? {};
    if (
      !metadata ||
      typeof metadata !== "object" ||
      Array.isArray(metadata) ||
      Object.keys(metadata).length > 20
    )
      throw new ApiError("metadata must be an object with at most 20 entries.");
    for (const [name, value] of Object.entries(metadata)) {
      text(name, "metadata key", 40, true);
      text(value, "metadata value", 500, true);
    }
    const branding = body.branding_settings ?? {};
    const color = branding.button_color ?? "#4b3b85";
    if (!/^#[a-f0-9]{6}$/i.test(color))
      throw new ApiError(
        "branding_settings.button_color must be a hex colour.",
      );
    const simulation = {
      scenario: body._mock?.scenario ?? "approved",
      webhook_delay_ms: integer(
        body._mock?.webhook_delay_ms ?? 0,
        0,
        60000,
        "webhook delay",
      ),
      duplicate_webhook:
        body._mock?.duplicate_webhook === true ||
        body._mock?.duplicate_webhook === "true",
    };
    if (!SCENARIOS.includes(simulation.scenario))
      throw new ApiError("Unknown _mock.scenario.");
    const fingerprint = JSON.stringify(canonical(body));
    if (key) {
      text(key, "Idempotency-Key", 200, true);
      const previous = state.keys[key];
      if (previous) {
        if (previous.fingerprint !== fingerprint)
          throw new ApiError(
            "Idempotency-Key already used with different parameters.",
            409,
            "idempotency_key_in_use",
            "idempotency_error",
          );
        return {
          session: structuredClone(recordFor(previous.sessionId).session),
          replay: true,
        };
      }
    }
    if (Object.keys(state.sessions).length >= 1000)
      throw new ApiError(
        "Local session limit reached; archive .data/state.json while the provider is stopped.",
        429,
      );
    const sessionId = id("cs_test");
    const session = {
      id: sessionId,
      object: "checkout.session",
      mode: "payment",
      status: "open",
      payment_status: "unpaid",
      amount_subtotal: subtotal,
      amount_total: subtotal + shipping,
      total_details: {
        amount_shipping: shipping,
        amount_tax: 0,
        amount_discount: 0,
      },
      currency,
      client_reference_id: text(
        body.client_reference_id,
        "client_reference_id",
      ),
      customer_email: text(body.customer_email, "customer_email", 254),
      metadata,
      payment_intent: id("pi"),
      success_url: body.success_url,
      cancel_url: body.cancel_url,
      url: `${origin}/checkout/${sessionId}`,
      created: now(),
      expires_at: integer(
        body.expires_at ?? now() + 3600,
        now() + 1,
        now() + 86400,
        "expires_at",
      ),
      livemode: false,
    };
    const record = {
      session,
      lines,
      branding: {
        display_name: text(
          branding.display_name ?? "Marketspace",
          "display name",
          80,
          true,
        ),
        button_color: color,
      },
      message: text(
        body.custom_text?.submit?.message ?? "",
        "submit message",
        400,
      ),
      simulation,
      clientToken: randomBytes(32).toString("hex"),
      idempotencyKey: key || null,
      verification: false,
      settleAt: null,
      settleFailure: false,
    };
    state.sessions[sessionId] = record;
    if (key) state.keys[key] = { fingerprint, sessionId };
    intent(record, "requires_payment_method");
    await save();
    return { session: structuredClone(session), replay: false };
  }
  async function checkoutView(sessionId) {
    await get(sessionId);
    const record = recordFor(sessionId);
    return {
      session: structuredClone(record.session),
      lines: record.lines,
      branding: record.branding,
      message: record.message,
      clientToken: record.clientToken,
      scenario: record.simulation.scenario,
      verification: record.verification,
      paymentIntentStatus: state.intents[record.session.payment_intent]?.status,
    };
  }
  async function pay(sessionId, token, scenario, action = "pay") {
    const record = recordFor(sessionId);
    if (typeof token !== "string" || token !== record.clientToken)
      throw new ApiError("Invalid checkout capability.", 403);
    if (!["pay", "verify", "cancel_verification"].includes(action))
      throw new ApiError("Unknown checkout action.");
    await get(sessionId);
    if (record.session.status === "expired")
      throw new ApiError("This checkout has expired.", 409, "checkout_expired");
    if (record.session.status === "complete")
      return { session: structuredClone(record.session) };
    if (action === "cancel_verification") {
      record.verification = false;
      intent(record, "requires_payment_method");
      await save();
      return { cancelled: true };
    }
    if (action === "verify") {
      if (!record.verification)
        throw new ApiError("No verification is pending.", 409);
      scenario = "approved";
    } else if (record.verification) return { requires_action: true };
    if (!SCENARIOS.includes(scenario))
      throw new ApiError("Unknown payment scenario.");
    if (scenario === "expired") {
      await expire(record);
      throw new ApiError("This checkout has expired.", 409, "checkout_expired");
    }
    if (["declined", "insufficient_funds"].includes(scenario)) {
      const failure = {
        code: "card_declined",
        decline_code:
          scenario === "declined" ? "generic_decline" : "insufficient_funds",
        message:
          scenario === "declined"
            ? "The demo card was declined. Try another test outcome."
            : "The demo card has insufficient funds. Try another test outcome.",
      };
      emit(
        "payment_intent.payment_failed",
        intent(record, "requires_payment_method", failure),
        record,
        record.simulation.webhook_delay_ms,
      );
      await save();
      const error = new ApiError(
        failure.message,
        402,
        failure.code,
        "card_error",
      );
      error.decline_code = failure.decline_code;
      throw error;
    }
    if (scenario === "verification") {
      record.verification = true;
      intent(record, "requires_action");
      await save();
      return { requires_action: true };
    }
    record.verification = false;
    record.session.status = "complete";
    const delayed =
      scenario === "async_success" || scenario === "async_failure";
    record.session.payment_status = delayed ? "unpaid" : "paid";
    intent(record, delayed ? "processing" : "succeeded");
    emit(
      "checkout.session.completed",
      record.session,
      record,
      record.simulation.webhook_delay_ms,
    );
    if (delayed) {
      record.settleAt = Date.now() + 3000;
      record.settleFailure = scenario === "async_failure";
    } else
      emit(
        "payment_intent.succeeded",
        state.intents[record.session.payment_intent],
        record,
        record.simulation.webhook_delay_ms,
      );
    await save();
    return {
      session: structuredClone(record.session),
      lostResponse: scenario === "lost_response",
    };
  }
  async function tick() {
    if (draining) return;
    draining = true;
    try {
      for (const record of Object.values(state.sessions)) {
        if (
          record.session.status === "open" &&
          record.session.expires_at <= now()
        )
          await expire(record);
        if (record.settleAt && record.settleAt <= Date.now()) {
          record.settleAt = null;
          record.session.payment_status = record.settleFailure
            ? "unpaid"
            : "paid";
          intent(
            record,
            record.settleFailure ? "requires_payment_method" : "succeeded",
          );
          emit(
            record.settleFailure
              ? "checkout.session.async_payment_failed"
              : "checkout.session.async_payment_succeeded",
            record.session,
            record,
            record.simulation.webhook_delay_ms,
          );
          await save();
        }
      }
      for (const delivery of state.deliveries
        .filter(
          (entry) => entry.status === "pending" && entry.nextAt <= Date.now(),
        )
        .slice(0, 10)) {
        const event = state.events.find(
          (entry) => entry.id === delivery.eventId,
        );
        const rawBody = JSON.stringify(event);
        const started = Date.now();
        let status = null,
          error = null;
        try {
          const response = await fetchImpl(webhookUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Stripe-Signature": signPayload(rawBody, webhookSecret),
              "User-Agent": "MarketspaceMockPayments/1.0",
            },
            body: rawBody,
            signal: AbortSignal.timeout(3000),
            redirect: "error",
          });
          status = response.status;
          await response.body?.cancel();
          if (!response.ok) error = `HTTP ${status}`;
        } catch (failure) {
          error =
            failure.name === "TimeoutError"
              ? "Receiver timed out"
              : "Receiver unreachable or redirect rejected";
        }
        delivery.attempts.push({ at: started, status, error });
        if (!error) delivery.status = "delivered";
        else if (delivery.attempts.length > retryMs.length)
          delivery.status = "failed";
        else
          delivery.nextAt = Date.now() + retryMs[delivery.attempts.length - 1];
        await save();
      }
    } finally {
      draining = false;
    }
  }
  async function resend(eventId, count = 1) {
    if (!state.events.some((event) => event.id === eventId))
      throw new ApiError("No such event.", 404, "resource_missing");
    integer(count, 1, 3, "copies");
    for (let i = 0; i < count; i++)
      state.deliveries.push({
        id: id("delivery"),
        eventId,
        attempts: [],
        status: "pending",
        nextAt: Date.now(),
      });
    await save();
  }
  return {
    create,
    get,
    checkoutView,
    pay,
    tick,
    resend,
    save,
    expire: async (sessionId) => {
      const record = recordFor(sessionId);
      if (record.session.status !== "open")
        throw new ApiError("Only open sessions can expire.", 409);
      await expire(record);
      return structuredClone(record.session);
    },
    lines: (sessionId) => ({
      object: "list",
      data: structuredClone(recordFor(sessionId).lines),
      has_more: false,
      url: `/v1/checkout/sessions/${sessionId}/line_items`,
    }),
    paymentIntent: (intentId) => {
      if (!state.intents[intentId])
        throw new ApiError("No such payment intent.", 404);
      return structuredClone(state.intents[intentId]);
    },
    inspect: () =>
      structuredClone({
        sessions: Object.values(state.sessions)
          .map((record) => record.session)
          .reverse(),
        events: state.events.slice().reverse(),
        deliveries: state.deliveries.slice().reverse(),
        webhookUrl,
      }),
  };
}
