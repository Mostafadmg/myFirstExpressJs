# Local payment provider for Marketspace

An independent Node.js simulator. No account, real Stripe key, bank, card number, money, network tunnel or extra npm dependency is required. It binds only to `127.0.0.1`. It is a **documented Stripe-style subset**, not an exact Stripe emulator and not suitable for real payments.

The simulator owns provider sessions, a hosted payment page, event signatures and delivery attempts. **It does not implement Marketspace orders, stock reservations, checkout controllers, webhook receivers or fulfilment.** Those remain learner-written backend exercises. The earlier React Preview simulation remains available and unchanged.

## Start

From `mock-payments/` run `npm start`. Open **http://127.0.0.1:4243/**. Node 22.20+ is sufficient; no install is needed.

Run `npm test` for model, signature, persistence and actual HTTP/webhook receiver tests.

For custom settings, copy `.env.example` to `.env` in this folder. Defaults:

```env
MOCK_PAYMENT_PORT=4243
MOCK_PAYMENT_API_KEY=sk_test_mock_marketspace
MOCK_PAYMENT_WEBHOOK_SECRET=whsec_mock_marketspace
MOCK_PAYMENT_WEBHOOK_URL=http://127.0.0.1:5000/api/webhooks/mock-payments
```

These are deliberately public simulator values. **Do not supply real Stripe credentials.** A custom simulator key must still start `sk_test_mock_`. Never send this local key to Stripe or use a genuine Stripe key here. The provider API key and webhook signing secret have different jobs.

The dashboard uses the default fake key. If configured differently, enter your custom mock key in its API-key field. Only local HTTP callback/return URLs are supported. Do not enter personal information. Runtime state is ignored by Git under `.data/state.json`. It survives restart; this simulator supports one process, no high-availability guarantees. If archiving/resetting it, stop the process first and move the state file aside; no Marketspace data is stored there.

## Explore before integration

1. Open the provider dashboard. Change the product, order reference, amount, currency, brand name, button colour and checkout message.
2. Choose a scenario, webhook delay or duplicate delivery. Create a session, then open the returned hosted checkout.
3. Select a test outcome on the hosted page. No real card fields exist.
4. Return to the dashboard, press Refresh activity, inspect event JSON and delivery attempts.
5. Until you build your receiver, delivery to Marketspace returns 404. This is expected. Once the receiver exists, replay the same event or send a duplicate pair.

### Scenarios

| Scenario | Provider behaviour |
| --- | --- |
| approved | Session complete/paid; completed and payment-intent success events |
| declined | 402/card_declined; unpaid/open; payment failure event; can retry |
| insufficient_funds | 402/card_declined with insufficient_funds decline code |
| verification | Explicit simulated approval/cancel; no payment before approval |
| async_success | Session completes unpaid, then pays after about three seconds |
| async_failure | Session completes unpaid, then emits asynchronous failure |
| lost_response | Provider records payment and queues events, then returns a simulated gateway 504 instead of the success result; recover with GET |
| expired | Expire unpaid session and emit checkout.session.expired |

The last-four labels are UI mnemonics only. Actual full test-card-number input, bank authentication and a real Stripe integration are not implemented. The hosted test-outcome controls intentionally let a learner choose results; real payments cannot trust customer-selected outcomes.

## HTTP API subset

Server-side calls authenticate with `Authorization: Bearer sk_test_mock_marketspace`.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/v1/checkout/sessions` | Create provider session; optional `Idempotency-Key` |
| GET | `/v1/checkout/sessions/:id` | Retrieve authoritative provider session/payment status |
| GET | `/v1/checkout/sessions/:id/line_items` | Frozen line items |
| POST | `/v1/checkout/sessions/:id/expire` | Expire open session |
| GET | `/v1/payment_intents/:id` | Inspect simulated intent status |
| GET | `/v1/events` | Inspect event snapshots |
| GET | `/v1/checkout/sessions` | Inspect newest sessions |

Lists return at most 50 records and `has_more`; pagination parameters are not implemented. Dashboard displays newest 30. Other Stripe endpoints/parameters are not implemented. No Stripe SDK is required; use normal server-side `fetch`. Do not infer support for subscriptions, refunds, payouts, saved payment methods, Connect, automatic tax, remote deployment or live money.

### Create request (JSON or Stripe-style bracketed form encoding)

```json
{
  "mode": "payment",
  "client_reference_id": "your-database-order-id",
  "metadata": { "order_id": "your-database-order-id" },
  "line_items": [{
    "price_data": {
      "currency": "usd", "unit_amount": 6800,
      "product_data": { "name": "Oatmeal linen throw" }
    },
    "quantity": 1
  }],
  "success_url": "http://localhost:5173/orders/123?session_id={CHECKOUT_SESSION_ID}",
  "cancel_url": "http://localhost:5173/cart",
  "branding_settings": { "display_name": "Marketspace", "button_color": "#435a49" },
  "custom_text": { "submit": { "message": "This is a practice checkout." } },
  "_mock": { "scenario": "approved", "webhook_delay_ms": 0, "duplicate_webhook": false }
}
```

Supported optional parameters: `customer_email`, `expires_at` (Unix seconds, 1 second to 24 hours ahead for testing), `payment_method_types: ["card"]`, and ONE selected `shipping_options` entry:

```json
{ "shipping_rate_data": { "type": "fixed_amount", "fixed_amount": { "amount": 795, "currency": "usd" } } }
```

Money is integer minor units, all items/shipping have one currency (USD/GBP/EUR); quantities 1–99; max 50 lines. The provider computes totals from the server-supplied lines. **Your backend must compute those lines from PostgreSQL rather than forwarding browser prices.** `_mock` is our simulator extension, not a Stripe API parameter.

Session-create response uses HTTP 200 and a Stripe-style object, including:

```json
{
  "id": "cs_test_mock_...", "object": "checkout.session",
  "url": "http://127.0.0.1:4243/checkout/cs_test_mock_...",
  "status": "open", "payment_status": "unpaid",
  "amount_total": 6800, "currency": "usd",
  "payment_intent": "pi_mock_...", "metadata": { "order_id": "123" },
  "livemode": false
}
```

The frontend redirects to `url`; it should not directly create sessions with a backend API key. Session IDs are unpredictable bearer capabilities for this local hosted page. Same create key and equivalent JSON key ordering return the same session; changed parameters get 409. Idempotency records do not expire here; replays retrieve the session's **current** state (a simplification from Stripe's cached initial response). Keys are global within this one-provider-account simulator; your app must still scope its checkout idempotency to the signed-in user.

Errors have `{ "error": { "type", "code", "message", "decline_code"? } }`. `/__checkout/*` and `/__admin/*` are simulator-only control endpoints, not Stripe API endpoints. Hosted mutations require the session's client capability and reject cross-origin browser writes. The tool only calls a configured loopback webhook URL, with redirects rejected.

## Signed webhooks

Events include a stable `id`, `type`, `livemode: false`, and `data.object`, a snapshot of the relevant session or payment intent. Types supported:

```text
checkout.session.completed
checkout.session.expired
checkout.session.async_payment_succeeded
checkout.session.async_payment_failed
payment_intent.succeeded
payment_intent.payment_failed
```

Only treat the session as paid when `payment_status === "paid"` in this simulator. `checkout.session.completed` alone may be unpaid for delayed methods. Map events to a known provider session + stored order reference; verify expected amount/currency. Browser redirect and metadata alone are not proof of payment.

Each POST carries `Stripe-Signature: t=<seconds>,v1=<hex>` using HMAC-SHA256 over `<timestamp>.<EXACT raw JSON body>`. `lib/signatures.js` exports the tested `verifyEvent(rawBody, header, secret)` helper. The signature format follows Stripe's convention, but the issuer is **our simulator**, not Stripe. Verification with a shared fake secret does not establish trust in a real payment provider.

Your future Express receiver needs `express.raw({ type: "application/json" })` **before** global `express.json()` for this route. Pass the raw Buffer to verification, not `JSON.stringify(req.body)` after parsing. Store/deduplicate event IDs and make the payment/order transition atomic so replay doesn't repeat stock/fulfilment.

Any 2xx acknowledges a delivery. Non-2xx, timeout, connection errors and redirects retry after approximately 1s, 5s, 15s and 60s (five attempts total). Dashboard supports replay after exhaustion, duplicate pairs, configurable initial delay and inspecting all response statuses. Delivery state survives restart. A crash after receiver processing but before provider acknowledgement can redeliver—at-least-once delivery, not exactly once. A duplicate pair shares the exact event ID/payload; signatures are recomputed per HTTP attempt. Sessions expire automatically. Scheduled async results survive restart.

## Your integration lessons (not implemented here)

1. Keep finishing cart stock validation (including existing quantity and PATCH); cart is not a reservation.
2. Design pending orders, stock reservations/expiry and payment attempts. Current schema has only basic orders/lines. Never hold a SQL transaction open during browser payment or external API calls.
3. Write Marketspace's checkout route: authenticated server cart, validate amounts/stock, short DB transaction for order/reservation; provider request with idempotency; durably attach provider ID; recover failures between systems.
4. React connected checkout now accepts `{ checkoutUrl, orderId }` and navigates to the local provider URL. The learner must still implement the Marketspace endpoint returning this response. Preview simulation remains separately labelled and does not call that endpoint.
5. Write the raw-body webhook route and verify signatures, amount, currency, session/order binding and permitted state transitions. Handle duplicates/delayed/expired events; release reservations when appropriate; never fulfil twice.
6. Write order-status reads/polling, cancellation, transaction/concurrency tests, webhook retry and response-loss recovery tests. Integrating the simulator must not be mistaken for integrating a real provider.

See also `backend/CHECKOUT_CONTRACT.md` for the earlier direct-simulation milestone; this hosted-provider path supersedes that live contract once we implement it together.
