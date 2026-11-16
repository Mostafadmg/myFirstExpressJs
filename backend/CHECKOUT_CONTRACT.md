# Checkout learning contract

Prepared 2026-11-16. This is the target for learner-written backend code, not an implemented API.

**Learning direction updated:** the learner requested an independent, account-free payment provider. `../mock-payments/` now supplies a separate hosted checkout and signed webhook simulator. Read `../mock-payments/README.md` before the payment lessons. The existing frontend Preview simulation remains valid; the direct fake-paid live contract below is the earlier milestone, not the eventual hosted-provider design. Marketspace checkout/webhook/reservation integration remains unwritten. A future live response will return a checkout URL/order ID rather than claiming immediate payment success.

## Frontend modes

- `/checkout` defaults to **Preview simulation**. It reads the real cart, or builds a clearly labelled temporary sample basket from real catalogue reads. No checkout HTTP calls, real orders, stock changes, cart changes, card data or payment processing. Receipts and idempotency replay live only in page memory; refreshing discards them.
- **Connect my backend** uses the real cart and calls the APIs below. It never silently falls back to simulated success. Missing endpoints show an explanatory error. No payment provider is connected in either mode.
- All amounts are integer USD cents, matching the existing catalogue. The total is items plus delivery. No additional tax, discounts, currency conversion, real email or fulfilment is implemented.

## POST /api/orders/checkout

Require `requireAuth`. Browser sends the session cookie and an `Idempotency-Key` UUID header.

Example body (fictional address):

```json
{
  "shippingAddress": {
    "fullName": "Demo Buyer", "email": "buyer@example.test",
    "line1": "12 Example Road", "line2": "", "city": "Bristol",
    "postalCode": "BS1 1AA", "country": "GB"
  },
  "deliveryMethod": "standard",
  "paymentMethodStub": "approved",
  "expectedItems": [{ "listingId": 15, "quantity": 1, "unitPriceCents": 6800 }]
}
```

Validate all fields, lengths, supported countries (GB/US/CA), positive integer quantities/IDs, allowed method enums and UUID. Do not trust client identity, price, stock, total or payment success. `expectedItems` is only a stale-cart/price check against the authenticated user's server cart, never the authoritative source of purchase rows. Reject changes with a useful conflict; ask the buyer to reload/review. Frontend whitespace is trimmed but server validation is mandatory.

Delivery rates: `standard` 0, `express` 795, `collection` 0. Estimates shown by the UI are illustrative, not delivery guarantees. Calculate fees on the server from these IDs, not client totals.

Success: HTTP 201 (or 200 replay), object:

```json
{
  "id": 31, "status": "paid", "createdAt": "2026-11-16T12:00:00Z",
  "subtotalInCents": 6800, "shippingInCents": 795, "totalInCents": 7595,
  "paymentReference": "SIM-example", "deliveryMethod": "express",
  "shippingAddress": { "fullName": "Demo Buyer", "line1": "12 Example Road" },
  "items": [{ "listingId": 15, "title": "Oatmeal linen throw", "quantity": 1, "price": 6800 }]
}
```

Use full validated address in the actual response. `items[].price` is the frozen unit price, not line total. Receipt screen uses this response directly; live order-detail/history routes remain separate lessons.

Error JSON: `{ "code": "OUT_OF_STOCK", "message": "..." }`. Suggested statuses: 400 invalid/empty cart, 401 unauthenticated, 403 banned/own listing, 409 stale cart/price/stock/idempotency mismatch, 402 fake declined payment. Failed attempts must not leave stock decremented or an emptied cart.

### First learning milestone

Implement `approved` with standard delivery first: one transaction on ONE borrowed `pg` client, server-cart read, product/ownership/stock checks, deterministic row-lock ordering, price/title/address snapshots, stock decrement, order + lines, cart clearing, commit/rollback and `finally` release. Do not use independent `pool.query` calls within a transaction. Reject services (including legacy cart entries) and null stock. The frontend stock check is only a convenience.

### Further milestones, not required in the first lesson

- Persist per-user idempotency keys + request fingerprint + stable receipt/result, including concurrent duplicate requests. Same user/key/body returns the same result, different body gets 409. A button disabled in React does not enforce this. Scope keys by authenticated user and endpoint. Do not claim replay safety until backed by database constraints/transactions.
- Extend schema progressively: current `orders.shipping_address` is TEXT (can initially store a serialized address snapshot). Current orders lack delivery/payment fields and a payment-attempt/idempotency table. Add appropriate durable fields/tables as those concepts are learned; keep schema source aligned. Include shipping in order totals/admin revenue deliberately and update assertions.
- `declined`: simulated failure; do not create a paid order or consume stock/cart.
- `timeout`: server stores one completed order/payment result, then deliberately loses/delays the response in **development only**. Same-key retry recovers that result, not a second purchase.
- `verification`: return 202 `{ "status": "requires_action", "attemptId": "opaque-id" }`. Record an expiring pending attempt, no approved order/stock/cart changes yet. Confirmation must recheck stock/cart/price atomically. Do not hold an open DB transaction while waiting for a person.
- `POST /api/orders/checkout/:attemptId/confirm`, same session/key, body `{ "approved": true }`: validate owner, pending state, expiry, replay and server-side simulation before returning the stable paid receipt. Approve/cancel is a browser simulation, not genuine bank authentication. Cancelling the frontend verification panel does not call a cancel API; pending server attempts need expiry and no reserved funds/stock. Build explicit cancellation later if adding reservations.
- Only enable fake payment scenario controls in the intended learning/development environment. Real payments require a provider, verified events and a different lifecycle; never accept a client's claim that a payment succeeded.

## Practice checklist

- Empty cart, service in cart, own listing, missing listing, sold-out item, requested quantity above stock.
- Two accounts racing for the numbered matcha set (stock 1): at most one checkout wins.
- Double click, concurrent same-key submit, retry after a lost response: one order/payment.
- Changed shipping/payment/cart with the same key: conflict. UI uses a fresh key for edited details; keys currently survive retries only while this page remains open, not refresh.
- Failure midway: verify stock/cart/orders/lines are unchanged after rollback.
- Banned user or wrong user's order/attempt: reject.
- Snapshot price/title/address remain unchanged after listing edits.
- Preview approved/declined/verification/cancel/timeout-retry; live missing endpoint is honestly reported.

## Catalogue assets

Built-in image generation produced four editorial product photos: oatmeal linen throw, amber cedar candle, moss ceramic matcha set, olive canvas daypack. Prompt for each: premium editorial ecommerce photograph of that item, warm plaster backdrop, soft natural side light, tactile realistic detail, centered square composition, no text/logos/people/watermarks. Files: `backend/photos/listings/ai-{linen-throw,amber-candle,matcha-set,canvas-backpack}.png`; size/edition variants have copied representative images under distinct file paths to respect the existing unique photo-path constraint.

The final marked section in `db/seed.sql` adds eight listings and their photos without touching existing rows when run alone. Full `seed.sql` still truncates/reseeds its original tables; schema.sql remains destructive. For this preparation, apply only the marked catalogue expansion in a transaction. Existing cart/order/user data must be preserved.
# Active hosted-checkout frontend contract (2026-11-16)

The UI order is Delivery → Review → Payment. In connected mode, review's
Continue to payment submits `{ shippingAddress, deliveryMethod, expectedItems }`
to `POST /api/orders/checkout` with `Idempotency-Key` and the session cookie.
The expected response is `{ orderId, checkoutUrl }`, pointing to the local mock
provider on port 4243. The browser does not supply an approved payment outcome.
The learner still implements pending-order persistence, provider session creation,
stock reservation correctness, signed webhook verification and order status reads.
The earlier direct simulated-payment flow above is historical, not this contract.
