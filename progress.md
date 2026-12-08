# Marketspace project progress

Last updated: 2026-12-08 (rate limiting, helmet, CSRF, npm audit done; next = password reset, then switch to the pharmacy app)

## Current learning checkpoint

### Resume here - 2026-12-08 (npm audit done; next = password reset)

- **DECISION (2026-12-08, learner, replaces the 2026-11-26 plan):** finish only the security section in Marketspace (password reset is the last item), then push, write a short README, and START THE PHARMACY APP. Testing depth, migrations, Docker/deploy/CI, caching, queues and observability move to the pharmacy app "from day one" instead of being learned twice. Bookings skipped (repeats locking). Rule: no new project until the pharmacy app is deployed and live.
- **npm audit (taught + done):** what it is (installed packages vs the GitHub advisory database, like a car recall check); direct vs transitive dependencies (`npm ls <pkg>` shows the path); severity label vs real exposure (critical cross-spawn only runs at argon2 install; high body-parser sits in front of every request); semantic versioning MAJOR.MINOR.PATCH; `npm audit fix` (safe, within range) vs `--force` (major jumps, can break: plan it, read the guide, test).
  - Backend: `npm audit fix` (learner ran it) -> cross-spawn 7.1.2, body-parser 2.4.0, multer 2.5.0, qs 6.17.1 -> **0 vulnerabilities**, 27/27 tests pass.
  - Frontend (Claude, at request): planned major upgrade `react-router-dom` 6.26 -> **7.18.7** (open-redirect / ReDoS advisories). App only uses BrowserRouter/Routes/Route/Link/NavLink/Navigate/useNavigate/useParams/useSearchParams, all unchanged in v7. `npm audit fix` also patched source-map-js and ws. Build passes; browser-checked home, product page, reset page `?token=`, orders. **Still open (dev-only):** esbuild/vite advisory needs Vite 5 -> 8 (major) — do it as a planned task in the pharmacy app or before any Marketspace deploy.
- **Pushed to GitHub 2026-12-08** (first push since `9bf794f`): admin revenue stats, 2026-12-06 bug and test fixes, rate limiting, helmet, CSRF guard, npm audit fixes, React Router 7. The "commit + push" items in the older resume blocks below are done.
- **Next after password reset:** README for Marketspace, final push, then the pharmacy app.
- **Gotcha:** `npm install` in a shell with `NODE_ENV=production` OMITS and REMOVES devDependencies (it deleted Vite once). In the Desktop Commander shell always set `$env:NODE_ENV="development"` before npm commands.

### Resume here - 2026-12-08 (CSRF done; next = password reset)

- **CSRF (learner-written line by line):** `backend/middleware/csrfGuard.js`: GET/HEAD/OPTIONS pass; `req.get("Origin")` in `FRONTEND_ORIGINS` passes; no Origin passes (not a browser: curl/tests, can't be CSRF); anything else (incl. `Origin: null`) -> 403 "Request blocked: it did not come from Marketspace.". Mounted in `index.js` after webhooks, apiLimiter and `cors`, before `express.json()`. Optional `console.warn` log line for blocked requests not added yet.
- **Verified:** forged POST/DELETE from `https://cute-cats.example` and `Origin: null` -> 403; GET from evil origin -> 200 (harmless); POST/DELETE with `Origin: http://localhost:5175` and from the real browser via Vite -> 201/200; no-Origin -> 201; 27/27 tests pass.
- **Taught:** CSRF name; attacker never sees the cookie, the victim's browser attaches it automatically; `requireAuth` checks WHO, csrfGuard checks WHERE FROM; CORS hides replies but doesn't stop simple requests (HTML forms skip preflight) and the server code runs anyway; `sameSite` strict/lax/none and Lax's gaps (state-changing GETs, same-site subdomains, old browsers); Origin / Sec-Fetch-Site set by the browser; defence in depth; vague replies to outsiders, details in server logs.
- **Unanswered check questions:** why requireAuth wasn't enough; why no-Origin requests pass.
- **Next: password reset.** Frontend contract already exists: `POST /api/auth/forgot-password { email }`, `POST /api/auth/reset-password { token, newPassword }`; `ResetPasswordPage` reads `?token=` from the URL.

### Resume here - 2026-12-08 (later): security headers done; next = CSRF

- **Security headers (learner-written by hand first, then helmet):**
  - Learner wrote `middleware/securityHeaders.js` line by line to understand each header: removed `X-Powered-By`; `X-Content-Type-Options: nosniff`; `X-Frame-Options: DENY`; `Referrer-Policy: no-referrer`; `Strict-Transport-Security: max-age=31536000; includeSubDomains`; `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`. Mounted FIRST in `index.js` so every response (429s, webhook replies, errors) gets them.
  - Then replaced it with `helmet` 8.3 (`npm install helmet` in backend), configured with the stricter API rules: `helmet({ contentSecurityPolicy: { useDefaults: false, directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }, frameguard: { action: "deny" } })`, first middleware in `index.js`. Hand-written file and its import deleted (Claude, at request). Also deleted the unused duplicate `middleware/rateLimiters.js`.
  - Verified: API sends 12 headers (CSP `default-src 'none';frame-ancestors 'none'`, COOP/CORP same-origin, HSTS, nosniff, X-Frame-Options DENY, no-referrer, X-XSS-Protection 0, and minor legacy ones); `X-Powered-By` gone; photos and pages still load through the Vite proxy; 27/27 tests pass.
- **Taught:** what a response header is; MIME sniffing (and why it matters for photo uploads); clickjacking; Referer leaks (e.g. `?session_id=` after Stripe); HTTP vs HTTPS (what an attacker on Wi-Fi sees; read/change/fake) and HSTS (ignored on http://localhost, active after deploy); XSS and CSP as a guest list; why an API can use `default-src 'none'`; `X-` prefix history (don't memorise names, look them up on MDN); helmet is just middleware calling `res.setHeader`; default vs named exports; factory `helmet()` vs plain middleware; helmet's defaults are for page-serving apps, so configure stricter for a JSON API.
- **Visual explainer:** "Security Headers Lab" artifact https://claude.ai/artifact/MUWF1qcgZHxmk13UTcc73e (real response labelled header by header, header families, attack simulations with the header on/off, hand-written vs helmet, every helmet 8.3 option, config builder, quiz).
- **Known limit:** these headers only cover what Express sends. The React pages are served by Vite (dev) and later by a web server/static host, which needs its own headers (deployment section).
- **Next:** CSRF -> password reset -> `npm audit` (4 vulnerabilities). Then commit + push (nothing pushed since 9bf794f; ask Mo first).

### Resume here - 2026-12-08: rate limiting done; next = security headers (helmet)

- **Rate limiting built (learner-written, step by step), `backend/middleware/rateLimiter.js` with `express-rate-limit` v8:**
  - `apiLimiter`: per **IP**, 100 / 1 min, on all `/api` via `app.use("/api", apiLimiter)` in `index.js`, placed AFTER `app.use("/api/webhooks", ...)` so Stripe webhooks are never limited.
  - `loginLimiter`: per IP, 5 / 15 min, `skipSuccessfulRequests: true` (only failed logins count). On `POST /api/auth/login`.
  - `registerLimiter`: per IP, 5 / hour. On `POST /api/auth/register`.
  - `checkoutLimiter`: per **user**, 10 / 15 min, `keyGenerator: (req) => \`user-${req.currentUser.id}\``. On `POST /api/orders/checkout`, placed AFTER `requireAuth` (logged-out junk never counts, and `req.currentUser` exists for the key).
  - All use `standardHeaders: "draft-8"`, `legacyHeaders: false`, JSON `message`.
- **Verified 2026-12-08:** 105 requests from one IP -> 100x 200 then 429 with `Retry-After: 60` and `RateLimit: "100-in-1min"; r=99`; a webhook POST while limited reached the signature check (400), not 429. Earlier: 5 failed logins -> 429. `npm test` 27/27 still pass (each test file is its own process with a fresh memory store; fragile once tests grow, handle in the testing section with `skip` in test env or a store reset).
- **Taught:** what rate limiting is; fixed window / sliding window / token bucket / leaky bucket; memory store vs Redis (restart wipes counts; several servers need a shared store); 429 + `RateLimit` / `Retry-After` headers; middleware order matters (limiter after `requireAuth`, api limiter after webhooks); `keyGenerator` picks whose counter a request goes on; IP keys are unfair behind NAT/CGNAT and dodged by switching IP, user keys are dodged by making accounts, so use **layers** (IP + user); production layers (anycast/DNS, edge DDoS, WAF, load balancer, API gateway, app limiter, business rules). Visual explainer: "Rate Limiting Layers" artifact. Also networking: private IPs, DHCP, NAT, CGNAT, IPv6, how ISPs map IP+time to an account.
- **Slips this session:** used `apiLimiter` in `index.js` without importing it (`ReferenceError: apiLimiter is not defined`, server crashed until fixed); limiter first placed before `requireAuth`.
- **Environment gotcha (again):** the Desktop Commander shell has `NODE_ENV=production`. Start the backend with `$env:NODE_ENV="development"` first, otherwise the session cookie is `secure` and login "works" but no cookie is set over http (all logged-in routes 401).
- **Tidy-ups still open:** ~~delete the unused duplicate `middleware/rateLimiters.js`~~ (done later 2026-12-08); commit and push (nothing pushed since 9bf794f: admin stats, bug fixes, test fixes, rate limiting).
- **Deferred to later sections:** Redis store for limiters (caching/scaling section); automated tests for the limiters (testing section).
- **Next (security section, in order):** security headers with `helmet` -> CSRF -> password reset -> `npm audit` (4 known vulnerabilities in dependencies).

### Resume here - 2026-12-06: orders block done; next section = security and auth hardening

- **2026-12-06 done (Claude-written at the learner's request, "no need to practise"):**
  - `/api/admin/stats` now returns real `totalOrders` and `revenueCents` (scalar subqueries; only `paid`, `shipped`, `completed` count; `COALESCE(SUM(...), 0)::int`). Dashboard shows 26 orders / $13,153.90, matching the DB. Social test updated to compare with the DB instead of expecting 0.
  - Fixed 3 failing tests: cart add for a missing listing returned 409 (now 404 "Listing not found.", real bug in `cartController.js`); cart privacy test added 7 of a stock-5 listing (now 3); avatar test's `local()` helper now handles relative photo URLs (PUBLIC_API_ORIGIN is empty in dev). **27/27 tests pass.**
  - Stripe webhook returned 400 because the CLI's signing secret had changed since 2026-12-02; re-synced `STRIPE_WEBHOOK_SECRET` from `stripe listen --print-secret --api-key <key>`. If webhooks ever show `[400]`, re-sync this first.
  - `.env` had a UTF-8 BOM (from a PowerShell write on 2026-12-02) that could hide `PORT`; rewritten without BOM.
  - Login page lists the admin seed (`idris@marketspace.test`); the "Log in as admin" button is DEV-only. Start Vite with `NODE_ENV=development` (the Desktop Commander shell sets production, which hides DEV-only UI).
- **Known bugs fixed 2026-12-06 (Claude-written at the learner's request; he understood each in plain English first):**
  - Login email now lowercased + trimmed in `validateLogin` (was 401 for `LINA@...`).
  - Register: `23505` on `users_name_key` → 409 "display name taken"; on `users_email_key` → 409 (covers the check-then-insert race).
  - Login timing leak: always runs `argon2.verify`, against a startup `DUMMY_PASSWORD_HASH` when the email doesn't exist (measured ~31 ms both ways).
  - Search: `utils/likePattern.js` `containsPattern()` escapes `\ % _` for ILIKE (search for `%` used to match everything); used in `searchController` and `listingsController`.
  - DB rule `listings_product_needs_stock CHECK (type = 'service' OR stock IS NOT NULL)` (live DB + schema.sql); `errorHandlers.js` maps that 23514 to 400.
  - Admin revenue uses `formatCurrency` ($13,153.90); removed `console.log(session)`.
  - Still open (product decision, not a bug fix): any logged-in buyer can create listings — decide later whether listing promotes a buyer to seller or only sellers may list.
  - 27/27 tests pass.
- **Next section (learning):** rate limiting on login, then security headers, CSRF, password reset. Order/payment automated tests move to the later "testing depth" section.

### Previous checkpoint - 2026-12-02: payments done

- **Payments are complete for this project.** Verified end to end on 2026-12-02: real test payment -> webhook -> Paid (order 37); Cancel & refund -> Stripe refund succeeded, order `refunded`, stock back; simulated "DB failed after refund" -> `charge.refunded` webhook repaired it; duplicate webhook -> no change.
- **Stripe CLI (fixed):** run the listener with the backend's own key so the account always matches (no browser login needed):
  `stripe listen --api-key <STRIPE_SECRET_KEY from backend/.env> --events checkout.session.completed,checkout.session.expired,charge.refunded --forward-to localhost:5000/api/webhooks/stripe`
  Its signing secret is already in `STRIPE_WEBHOOK_SECRET`. Test checkouts in Chrome/Edge: the Claude app's built-in browser cannot load localhost after Stripe redirects.
- **Running locally:** `npm run dev` fails for the frontend because of the `&` in the folder name (`Learning & Practice`); run `node node_modules/vite/bin/vite.js` in `frontend/` instead, or rename the folder.
- **Built 2026-12-02:**
  - DB: `'refunded'` added to the `orders.status` CHECK (live DB via `BEGIN; DROP CONSTRAINT orders_status_check; ADD CONSTRAINT ...; COMMIT;` and in `schema.sql`).
  - `POST /api/orders/:orderId/cancel` -> `cancelOrder` in `controllers/getOrders.js` (learner-written, step by step): ownership 404; `pending` -> read the session, `complete` -> 409, `open` -> `expireCheckoutSession`, then `cancelPendingOrder`; `paid` and < 7 days (from `created_at`) -> `refundOrder`; `paid` older -> 409 "within 7 days"; anything else -> 409 "already <status>".
  - `services/expireCheckoutSession.js` (learner), `services/refundOrder.js` (learner: session -> `payment_intent` -> `stripe.refunds.create` with idempotency key `refund-order-<id>`), `services/markOrderRefunded.js` (database half split out by Claude: lock if still `paid`, stock back, `refunded`, one transaction; no-op otherwise).
  - Webhook `charge.refunded` (Claude): finds the checkout session by `payment_intent` to get `metadata.orderId`, calls `markOrderRefunded` when fully refunded.
  - Checkout (Claude, at request): basket now emptied AFTER the Stripe session is created and saved; if Stripe fails, `cancelPendingOrder` undoes the reservation and the reply is 502 "Payment is unavailable… basket unchanged".
  - Frontend (Claude): "Cancel & refund" with confirm step on paid orders < 7 days (`canRefund` in `utils/constants.js`), `refunded` badge, both cancel buttons call `/cancel` and show server errors.
- **Taught 2026-12-02:** CHECK constraints and their auto names; why drop + re-add in one transaction (no gap, all-or-nothing, Postgres DDL is transactional); `NOT VALID` + `VALIDATE` for big tables; Checkout Session vs PaymentIntent; refunds and idempotency keys; SQL single vs double quotes; why the age check lives in JS not the ownership query (404 vs 409); every controller path must send exactly one response; never trust the client.
- **Slips this session:** `ordres`, `paytment_intent`, `lisintg_id`, `"pending"` in double quotes (and wrong status), `session.paymentIntentId` (camelCase vs Stripe snake_case), `const session = order.sessionId` (an id string, not the session), missing `await`, `order.id` not selected, `ROLLBACK` in `finally` instead of `release()`, empty `catch`, 400 instead of 404, fake "cancelled" reply before the refund existed.
- **Next:** wire `totalOrders`/`revenueCents` into `/api/admin/stats` (paid only, exclude refunded); tests for checkout, webhook (signed payloads), order list/detail/pay/cancel/refund, ownership 404s; small tidy (remove `console.log(session)` in `createCheckoutSessions.js`, rename `getOrders.js` -> `ordersController.js`, move `validateWith`). Then security hardening.

- **Decision (2026-11-26, learner):** finish Marketspace fully (remaining ~37%, mostly new skills: security, testing, migrations/advanced SQL, architecture, caching, queues, Docker/deploy/CI, observability), THEN restart the pharmacy app from scratch as deliberate repetition (TypeScript, learner writes the code, tests/security/Docker/deploy from day one, AI features, fictional data only). Bookings may be kept short since they mostly repeat locking.

### Previous checkpoint - 2026-11-26 (historical)

- (Resolved 2026-12-02) The Stripe CLI was logged into the sandbox account while the backend key belongs to the main test account; fixed by running `stripe listen --api-key`.
- **Built 2026-11-26 (learner-written with review unless noted):**
  - Webhook moved to `routes/webhooks.js` + `controllers/webhookController.js`, mounted before `cors`/`express.json()`. Claude rewrote the controller at the learner's request: signature failure -> 400, handling failure -> 500 (Stripe retries); `checkout.session.completed` -> `markOrderPaid` (only `WHERE status = 'pending'`, so duplicates are harmless); `checkout.session.expired` -> `cancelPendingOrder`.
  - `services/markOrderPaid.js`, `services/clearCart.js` (learner). `services/cancelPendingOrder.js` (Claude, at request): one order, `FOR UPDATE` without `SKIP LOCKED`, returns false if not pending, restores stock in `listing_id` order, sets `cancelled`, one transaction.
  - **Design change (learner's decision):** the basket is emptied INSIDE the checkout transaction (`DELETE FROM cart_items` before COMMIT in `orderController.js`), not on payment. The webhook no longer clears the cart (it would delete items added after checkout). Trade-off accepted: an abandoned order loses the basket; "Click to pay" works for 31 minutes. Possible later: put items back in the basket on expiry.
  - `GET /api/orders` (`getOrders`, newest first, returns `{ orders }`, runs `releaseExpiredReservations` first as a safety net) and `GET /api/orders/:orderId` (`getOrderItems`: ownership check `id = $1 AND user_id = $2` -> 404 first, then items `LEFT JOIN listing_photos ... AND sort_order = 0`, `photoUrl()` mapping, returns `{ ...order, items }`). Both in `controllers/getOrders.js`. `shipping_address` is JSON text, parsed by `parseAddress` before sending.
  - `services/getCheckoutSession.js` (`stripe.checkout.sessions.retrieve` -> `{ status, url }`) and `POST /api/orders/:orderId/pay` (`payForOrder`): open -> `{ checkoutUrl }`; complete -> 409 "Payment received, confirming"; expired or no session -> cancels the order, 410.
  - Frontend (Claude): `payForOrder` in `ordersApi.js`; "Click to pay" on pending orders in `OrderHistoryPage` and `OrderDetailPage` (reloads after an error); grid-aligned order rows (`.order-row`); detail page shows item photos and a delivery-address card; spacing fixes in `index.css`.
- **Taught 2026-11-26:** why a pending order exists before payment (stock reservation, frozen prices, `orderId` for the webhook); webhook delivery (seconds, retries, at-least-once, no ordering guarantee); HMAC signatures (header is the hash; you recompute and compare; no unhashing; the secret never travels); what a CLI is and why `stripe listen` is needed for localhost; JOIN vs LEFT JOIN (optional right side); IDOR and why 404 not 403; `ORDER BY ... DESC`; `req.params` vs `req.param`; route path joining (`/api/orders` + `/orders`); destructuring in `map` (`({ filePath, ...item })`); why checks go before further loads.
- **Unanswered check questions:** why `localhost` can't be a Dashboard webhook URL; what goes wrong if stock is restored but the order is not marked cancelled.
- **Slips seen this session:** `req.param`, `crated_At`, `"createdAs"`, `quntity`, `listing_photo` (singular), `listings_id`, `,,`, missing `.js` in an import, renaming `sql` to `orderSQL` but still calling `pool.query(sql)`, sending a bare array instead of `{ orders }`, wrong route path `"/orders"`, ON clause joining `listing_photos.id` instead of `listing_photos.listing_id`, moving a 404 check below the next query.

### Previous checkpoint - 2026-11-25 (historical): webhook route drafted

- **Folder moved:** the project now lives at `C:\Users\Owner\OneDrive\Desktop\Projects\Learning & Practice\express.js\` (it used to be on the Desktop root). Older notes with the old path are history.
- **Webhook draft (learner-written, in `backend/index.js`):** `app.post("/api/webhooks/stripe", express.raw({ type: "application/json" }), handler)` sits before `cors` and `express.json()` (correct), verifies with `stripe.webhooks.constructEvent(req.body, header, process.env.STRIPE_WEBHOOK_SECRET)` (correct), but has bugs the learner is fixing one at a time: (1) `import { stripe } from "stripe.js"` must be `"./stripe.js"` (server will not start until fixed); (2) unused `const signature` while the header is typed twice; (3) `res.json(event)` should be a plain 200 such as `{ received: true }`; (4) `if (event.type) ... else throw` can never run, remove it; (5) the catch returns 400 for every failure, but signature failure = 400 and a failed DB update must be 500 so Stripe retries, and `err.message` should be logged; (6) the route does not touch the database yet. Later: move it into `routes/webhooks.js` + a controller.
- **Taught so far (2026-11-25):** a webhook proves itself with HMAC-SHA256(secret, exact body bytes) in the `stripe-signature` header; the raw body must be untouched, so the route comes before `express.json()`. The learner has NOT answered the check questions (what `req.body` is if the route sits below `express.json()`: a parsed object, so `constructEvent` fails; why a copied old signature cannot be reused on a fake body: it only matches the old bytes). I gave the answer and moved on because he said he understood.
- **Open question for him:** is `STRIPE_WEBHOOK_SECRET` in `.env` from the Stripe CLI (`stripe listen` prints a `whsec_...`) or from the Dashboard? They differ, and a wrong one makes every signature fail. The Stripe CLI is not installed yet (`winget install Stripe.StripeCli`, reopen the terminal, `stripe login`, `stripe listen --forward-to localhost:5000/api/webhooks/stripe`, then use that printed secret).
- **Next steps after the three quick fixes (import, signature variable, reply 200):** restart the server and confirm it starts; install the CLI and send a test event; handle `checkout.session.completed` (read `metadata.orderId`, set the order `paid` only `WHERE status = 'pending'`, clear that user's cart, in one transaction; make duplicates harmless) and `checkout.session.expired` (cancel and restore stock, reuse the logic in `releaseExpiredReservations`); then order list/detail/cancel, the `/orders/:id` page, `/admin/stats`, and webhook/checkout tests. Orders 31 (abandoned) and 32 (paid) are still `pending` until this works.
- **Strategy decision (2026-11-22):** the learner asked whether to switch to the pharmacy app (his own project, with AI features). Advice given: finish Marketspace's order flow first (webhook, order endpoints, tests), optionally add one small AI feature to Marketspace to learn the API pattern, then start the pharmacy app reusing auth/transactions/tests. Pharmacy app must use fictional data only; no real patient data to AI APIs until data protection (GDPR, processing agreement, de-identification) is sorted. He said he knows he is jumping around.
- **How he answers:** he often types "next" or "I understood" without answering check questions. First nudge with a lighter question; if he still skips, give the answer briefly and move to a hands-on step (he learns by writing and running code).
### Earlier checkpoint notes (historical; superseded by resume point above)

- **Resume here (2026-11-16):** learner wrote `backend/controllers/orderController.js` checkout draft: reads buyer's database basket joined to listings, rejects empty basket/insufficient stock, calculates subtotal from database prices, validates delivery method with `Object.hasOwn`, and calculates server-owned delivery fees/total. JOIN column typo is fixed. This draft is not a completed endpoint: no successful response, order persistence, transaction/locking, idempotency or provider call yet. Do not mount it as a working checkout until completed.
- **Immediate next lesson:** `backend/middleware/checkoutValidation.js` exists with only the Zod import. Teach shipping-address/body schema and validation middleware one meaningful step at a time, then connect it behind `requireAuth` on the future checkout route. Follow with pending-order schema/snapshots, transaction and stock concurrency/reservations, persisted idempotency, provider session creation, signed webhook verification and idempotent paid transitions. Learner writes this backend code.

- **Checkout ordering updated:** Delivery → Review → Payment. Preview chooses a browser-only scenario after review. Connected mode submits reviewed details to `POST /api/orders/checkout`, expects `{ orderId, checkoutUrl }`, and opens the local provider on port 4243. No payment outcome is sent by the browser in connected mode; no Marketspace checkout/webhook backend has been implemented. Pending-order persistence and verified webhook handling remain learner work.

- **Local provider requested 2026-11-16:** `mock-payments/` is a separate, account-free Node HTTP service on 127.0.0.1:4243, with Stripe-style session create/retrieve/expire APIs, hosted checkout, custom brand/product/amount/message, approve/decline/insufficient-funds/verification/delayed success/failure/lost-response/expiry scenarios, persistent idempotency/state and signed webhook delivery with retries/replay/duplicates. It is a documented subset, not Stripe. Uses deliberately fake local credentials; real Stripe credentials must not be used. See `mock-payments/README.md`.
- **Integration stays learner-written:** no Marketspace checkout or webhook receiver added, no stock/order database changes made for the provider. React connected mode is ready for the hosted redirect response. Next path: finish cart stock guards, then pending order/reservation design, session creation, raw-body signed webhook receiver, idempotent payment transitions and order-status reads. Do not mark orders paid based on browser approval or return URL. No long transaction held across external calls/customer interaction.
- Local provider verification: 12 tests cover create/replay, validation, payment states, raw-body HMAC verification, retries and duplicate events, restart persistence, delayed payment events, form encoding, live HTTP webhook delivery and lost-response recovery. Browser-tested branding, decline, verification approval/cancel, gateway timeout recovery and 390px layout. Provider dashboard is running separately; webhook 404 remains expected until the learner implements the receiver. Public fake keys in provider docs are not credentials from any real provider.

- **2026-11-16 preparation explicitly requested by learner:** expanded live catalogue from 14 to 22 listings with eight products/size editions and four AI-generated product photos (edition images are representative copies under distinct paths). Stock examples include normal stock, two remaining, one remaining (numbered matcha set), and sold-out large candle. Added a marked additive section to `db/seed.sql`; applied only that section in a transaction, twice to check repeatability. Preserved 28 users, 30 orders, 60 order lines and the existing cart row. Full seed/schema remain destructive; do not run them merely to add these products.
- **Checkout frontend is now a learning target, not an implemented order API:** `/checkout` has delivery/address/contact validation, delivery fee choices, payment scenario selection, review, consent, processing/errors, stock warnings, verification approval/cancel and receipt. Preview simulation is clearly labelled, page-memory-only and never changes real stock/cart/orders. Optional sample basket uses live product reads without adding cart rows. Live mode sends the session cookie and `Idempotency-Key` plus the documented payload; missing endpoint is reported honestly, never replaced with fake success.
- **Resume backend learning at checkout transaction.** Read `backend/CHECKOUT_CONTRACT.md` and `frontend/src/api/ordersApi.js`. Start with approved payment + standard delivery; progressively add persisted idempotency, payment attempts, fake verification/lost-response scenarios, and order list/detail/cancel. No checkout controller/routes or payment/idempotency schema were implemented during frontend preparation. Existing `orders.shipping_address` is TEXT and delivery/payment fields need deliberate schema design in later steps.
- Verification for preparation: frontend production build passes; seven checkout simulator tests pass (`node --test src/utils/checkout.test.js` in frontend); 27 backend tests pass with NODE_ENV=development. Browser-tested decline, verification cancel/approval, response-lost retry, mobile overflow and live endpoint request with UUID header (cart mocked only for the live-missing-route check, no order created). More backend verification remains part of the learner's implementation.

- Authentication lifecycle taught: cookie vs session vs user ID, PostgreSQL restoration, React refresh and `/auth/me`, logout, expiration concepts, callbacks, and session regeneration.
- Login and signup regenerate sessions before assigning userId and sending successful responses (inspected in source).
- `requireAuth`, listing ownership for PATCH/DELETE/photo uploads, and `requireAdmin` are implemented. The learner reports the frontend owner-only Edit link works.
- Admin users API built step by step by the learner: `GET /api/admin/users` is mounted at `/api/admin` behind `requireAuth` then `requireAdmin` (tested: logged out 401, buyer 403, admin 200). `getAllUsers` selects safe columns only (never `password_hash`), paginates with `LIMIT $1 OFFSET $2` after `ORDER BY id`, runs a separate `COUNT(*)::int` query, and responds `{ users, totalPages }`. The Manage users page now lists real users; 20 extra sample users were added via `backend/db/seed-more-users.sql` (29 total, 3 pages at the frontend page size of 12).
- Frontend flow traced and understood: Next click, `page` state in `usePagination`, `useEffect([page])`, `fetch` to `/api/admin/users?page=&limit=`, `req.query` (strings), then `res.json` back into `setUsers`. Learner can also explain `req.query` vs `req.body`.
- Dev-only "Log in as admin" button (idris@marketspace.test) added to `LoginPage.jsx`, guarded by `import.meta.env.DEV`.
- Done: `validateAdminPagination` (Zod; `page` default 1, `limit` default 12, max 100) is wired after `requireAdmin`, and `getAllUsers` reads `req.validatedQuery`. `validateRoleChange` (Zod enum buyer/seller/admin on `req.body`, saved as `req.validatedRole`) is wired on `PATCH /api/admin/users/:id/role` with chain `requireAuth, requireAdmin, validateId, validateRoleChange, updateUserRole`.
- Done (2026-11-11): `updateUserRole` finished (404 when no row, `res.json(row)`), plus a server-side guard: an admin cannot change their own role (400 "You cannot update your own role."). Learner hit the lockout for real by demoting `idris` and restored it with SQL. Manage users page shows server error messages in an `ErrorMessage` banner (`errorMsg` state, `try/catch`, cleared at the start of each action).
- Done (2026-11-11): `is_banned BOOLEAN NOT NULL DEFAULT FALSE` added to `users` in the live DB (`ALTER TABLE`) and in `db/schema.sql`; `seed.sql` resets bans after the users upsert. `getAllUsers` returns `is_banned AS "isBanned"`. `PATCH /api/admin/users/:id/ban` with body `{ isBanned: true|false }` (one route bans and unbans), chain `requireAuth, requireAdmin, validateId, validateIsBanned, setUserBan`; `validateIsBanned` uses `z.boolean()`; an admin cannot ban themselves (400). Console-tested: 200 and returns `isBanned`.
- Done (2026-11-11): frontend `setUserBan(userId, isBanned)` in `adminApi.js` and one Ban/Unban toggle button in `ManageUsersPage.jsx` (badge Active/Banned); failures show in the error banner.
- Done (2026-11-11, written by Claude at the learner's request so he could move on to orders): **Block 1 — admin finished.** `requireAuth` now re-reads the user row on every request (stale/deleted user → 401, banned → session destroyed + 403 "This account has been banned."), and sets `req.currentUser`; `requireAdmin` is now synchronous and reads `req.currentUser` (a demoted admin loses access on the next request). `login` returns 403 for banned accounts only AFTER the password is verified (no ban leak), `/auth/me` ends a banned session. `routes/admin.js` applies `requireAuth, requireAdmin` once with `router.use`. New: `GET /api/admin/stats` (one query of scalar COUNT subqueries; `totalOrders`/`revenueCents` return 0 until the orders table exists), `GET /api/admin/listings` (paginated moderation list) and `DELETE /api/admin/listings/:id` (reuses `deleteListing`, photo files cleaned up). Removed `/api/listings/check`. Fixed a trailing-comma SQL bug in `updateUserRole`'s `RETURNING` (now returns `isBanned`); removed debug `console.log`s.
- Done (2026-11-11): **Block 2 — social features.** `POST /api/listings/:id/comments` + `DELETE /api/comments/:id` (author or admin); `POST /api/listings/:id/reviews` (rating 1-5 integer, optional comment, one per user via the UNIQUE constraint → 409, sellers cannot review their own listing) + `DELETE /api/reviews/:id` (author or admin); favorites `GET/POST /api/favorites`, `DELETE /api/favorites/:listingId` (idempotent, `ON CONFLICT DO NOTHING`); follows `POST/DELETE /api/users/:id/follow`, `GET /api/users/:id/followers|following`; profile `PATCH /api/users/:id` (self only; name/bio/location; `null` clears; duplicate name → 409; role/email can never be changed here); `POST /api/users/:id/avatar` and `/cover-photo` (self only, multer to `photos/profiles/{avatars,covers}`, magic-byte check, old uploaded file removed, seeded demo images never deleted). New tables `favorites` and `follows` (composite primary keys, `ON DELETE CASCADE`, `CHECK (follower_id <> following_id)`) in `db/schema.sql` and `db/migrations/001_favorites_and_follows.sql`. `GET comments` now also returns `userId`.
- **Learner must run once:** `db/migrations/001_favorites_and_follows.sql` in pgAdmin on the live database (the new `seed.sql` truncates `favorites`, so run the migration BEFORE re-seeding). Unban any user banned while testing (e.g. `lina@marketspace.test`).
- Tests: `backend/test/social.test.js` (11 integration tests: auth/role gates, stats, moderation, ban blocks login and kills live sessions, comments, reviews incl. a concurrent double-submit, favorites, follows, profile edit, avatar/cover upload). They create and remove their own throwaway users/listings, so `npm test` does not change dev data. `npm test` runs with `--test-concurrency=1`. A backup of the source before these changes is in `_backup_before_block12/`.
- Done (2026-11-14, learner-written with Claude's review): **Block 3 part 1 - cart.** Table `cart_items` (composite PK `(user_id, listing_id)`, both FKs `ON DELETE CASCADE`, `CHECK (quantity BETWEEN 1 AND 99)`, index on `listing_id`; no price stored, it is read from `listings` and later frozen into `order_items`) in `db/schema.sql` and `db/migrations/002_cart_items.sql` (already run on the live DB). Routes: `GET /api/cart` (join to `listings`, `{ total, items }`, prices in cents), `POST /api/cart/items` (Zod `validateAddToCart`, upsert `ON CONFLICT (user_id, listing_id) DO UPDATE SET quantity = cart_items.quantity + EXCLUDED.quantity RETURNING`), `PATCH /api/cart/items/:listingId` (sets an exact quantity; `validateListingIdParam` then `validateCartQuantityUpdate`; 404 when the row is not in the user's cart), `DELETE /api/cart/items/:listingId` (idempotent). Frontend (Claude-written): `CartContext` + `useCart`, basket count badge in the navbar, `- n in cart +` stepper on product pages, CartPage no longer flashes the spinner on updates, `Number(id)` fix (URL params are strings). Taught: JOIN/ON and table-prefixed columns, composite primary key, B-tree index intuition, `reduce`, `RETURNING` vs `rowCount`, absolute vs relative updates, idempotency, `validateWith` as a middleware factory (closure), why URL params are strings.
- Done (2026-11-14): `POST /api/cart/items` hardened: 404 when the listing does not exist, 403 when it is the buyer's own listing, and the 99 cap (stored + added > 99) is caught as Postgres error `23514` (CHECK violation) and returned as 400 "You can have at most 99 of one item in your cart." (`try/catch` handles only that code and rethrows anything else). Learner chose to skip the "products only" rule (the frontend only shows the button for products). `PATCH /items/:listingId` now also uses `validateListingIdParam`. Taught: HTTP status codes (2xx/4xx/5xx, 401 vs 403, 400 vs 404), shape of a `pg` DatabaseError (`code`, `constraint`, `detail`...), when to use try/catch vs letting Express 5 forward the error, failed queries throw (no `rows`).
- Done (2026-11-14, Claude-written at the learner's request): `DELETE /api/cart` (`clearCart`, `WHERE user_id = $1`, returns `{ total: 0, items: [] }`) and `backend/test/cart.test.js` (10 integration tests: auth, validation, 404/403, quantity merge, 99 cap, PATCH, per-user isolation, idempotent delete, clear cart, cascade on listing delete). The tests caught a real bug: `addToCart` selected `user_id` from `listings` but the column is `seller_id`, so the own-listing 403 check crashed with a 500; fixed. `npm test`: 27/27 pass (run with `NODE_ENV=development`; the Desktop Commander shell sets `NODE_ENV=production`, which breaks secure cookies over http).
- **Cart is finished.** Optional leftovers: move `validateWith` into its own file; reject services in `addToCart`.
- Done (2026-11-16): **Block 3 part 2 started - orders data model.** Learner designed orders (id, user_id, status CHECK pending/paid/shipped/completed/cancelled default pending, total_cents, shipping_address, created_at) and order_items (order_id ON DELETE CASCADE, listing_id with no ON DELETE so a bought listing cannot be deleted, frozen title and unit_price_cents, quantity > 0, index on order_id). Taught: one row per order plus one row per line, ON DELETE (CASCADE fires only when the parent is deleted), column-level CHECK ... IN (...), foreign key = pointer to the primary key, freezing price/title/address at purchase time.
- Done (2026-11-16): **DB setup is now exactly two files.** `backend/db/schema.sql` drops and rebuilds every table from scratch; `backend/db/seed.sql` fills everything (users incl. the 20 extra ones, listings, photos, comments, reviews, and 30 sample orders with 60 order lines spread across all 28 accounts, none buying their own listing, totals = sum of lines). The `migrations/` folder, `seed-more-users.sql` and `test.sql` were deleted, so earlier notes mentioning them are history. To update the live DB: run schema.sql then seed.sql in pgAdmin (it wipes dev data). The full rebuild was tested in a rolled-back transaction.
- **Next:** checkout (POST /api/orders/checkout, one transaction), then order list/detail/cancel.
- Small remaining UX nit: the `ErrorMessage` banner heading says "Couldn't load this" even for action failures.
- Teaching: one meaningful step at a time, guide learner-written code, skip repetitive skeleton drills, and implement actual frontend contracts. Do not introduce unrelated tools or migrations to a different stack. Keep every explanation in short chunks, one small step at a time, with a diagram where it helps; the learner finds large blocks of text hard to follow.

## Remaining backend learning path

1. ~~Real admin APIs~~ — done.
2. ~~Comments/reviews writes, favorites and follows, profile edits/uploads~~ — done.
3. **DONE (2026-12-06) - orders/payments.** Cart (tests), orders data model, checkout transaction with locks and reservations, Stripe Checkout, webhooks (paid, expired, refunded), order list/detail, pay link, cancel + refund, Stripe-failure handling, admin revenue stats. Leftovers below are optional tidy-ups:
   1. ~~Stripe CLI on the backend's account, webhook proven end to end~~ — done 2026-12-02.
   2. ~~`POST /api/orders/:orderId/cancel` (pending: expire session + cancel; paid < 7 days: refund)~~ — done 2026-12-02.
   3. ~~Stripe failing after COMMIT in checkout (cancel + stock back, basket kept)~~ and ~~`charge.refunded` safety net~~ — done 2026-12-02. Still open: idempotency key on session creation.
   4. Scheduled cleanup job for expired reservations (instead of running it on checkout/list).
   5. ~~Wire `totalOrders`/`revenueCents` into `/api/admin/stats`~~ — done 2026-12-06.
   6. Tests: checkout, webhook (signed test payloads), order list/detail/pay/cancel, ownership 404s — moved to section 5 (testing depth).
   7. Tidy: remove dead preview JSX in `CheckoutPage.jsx`, move `validateWith` to its own file, reject services in `addToCart`, rename `getOrders.js` -> `ordersController.js`.
   8. Optional: put items back in the basket when an order expires; a payment-success page that shows "Confirming…".
4. Service availability/bookings: conflict prevention and locking; messaging/notifications as further resources.
5. **IN PROGRESS:** security and auth hardening — ~~known login bugs~~ (done 2026-12-06), ~~rate limiting~~ (done 2026-12-08), ~~security headers~~ (helmet, done 2026-12-08), ~~CSRF~~ (done 2026-12-08), ~~`npm audit`~~ (done 2026-12-08), password reset (NEXT, last Marketspace topic); then (moved to the pharmacy app per the 2026-12-08 decision) integration tests for identity, authorization and the order/payment flow; debugging practice.
6. Migrations, advanced SQL/indexes/EXPLAIN, architecture/refactoring, performance/caching, queues, deployment/CI, observability, and deeper Node internals as the app needs them.

This is a learning sequence, not a claim that earlier curriculum phases are fully mastered. Existing verification below is historical and was not rerun for this documentation update.

## Overall progress estimate: about 70%

Rough estimate against the full roadmap. Up from 66% (2026-12-06) after login bug fixes, layered rate limiting, security headers, CSRF and npm audit. Security section: only password reset left (~1%). Per the 2026-12-08 decision, the rest of the roadmap is learned in the pharmacy app, so Marketspace's own finish line is password reset + push + README. Still ahead (in the pharmacy app): TypeScript, broader testing, migrations tooling, advanced SQL and indexes, caching, queues, Docker, deployment, observability and AI features. It is not a test-coverage or code-completion metric.

## Public marketplace foundation — complete

### Backend and data

- Express 5 server with ES modules, `node --watch`, environment configuration, CORS, JSON parsing, and static photo serving.
- PostgreSQL pool and six sample tables: users, categories, listings, listing photos, comments, and reviews.
- Listings API: create, list with search/category/price/sort/pagination, detail, update, delete, and photo upload.
- Listing POST/PATCH and query validation with Zod; numeric ID checks; consistent JSON 400/404 responses; JSON not-found and central unexpected-error handlers.
- Photo upload restrictions, UUID filenames, image-signature checks, listing-existence checks, database transaction, and cleanup on failure. Listing deletion removes associated local photo files after its database transaction.
- Detail/list/search responses include photo URLs, seller information where needed, and real review averages.
- Public APIs: categories, user profile read, global search, and health check.
- CORS and public photo origin are configurable through environment variables; `nodemon` removed.
- Six read-only/API integration tests run with Node's built-in test runner.

### Frontend and UI

- Reworked Marketspace visual design with an editorial-style homepage, custom generated hero art, refreshed listing cards, responsive navigation and layout, polished forms, accessible focus states, reduced-motion support, favicon, and page metadata.
- Listing browse/detail and profile reads use the Express API. Global search has its own results page for listings and people.
- Verified the frontend production build, public API behavior, and mobile viewport layout.

## Verification

- `backend`: `npm test` — 17 tests pass (6 original + 11 in `social.test.js`); these are integration tests and require the configured local PostgreSQL database and seeded sample data.
- `frontend`: `npm run build` — passes.
- Live checks: health, listing filters/detail, global search, user profile, validation errors, and JSON 404.
- Responsive check at 390px viewport: no horizontal overflow; browser console reported zero errors.

## Authentication and sessions — in progress

### Implemented

- User records have unique email and password-hash columns; seeded passwords are Argon2 hashes.
- Login and signup request validation use Zod. Signup trims the name, normalizes email to lowercase, and requires a password of at least eight characters.
- Login verifies Argon2 password hashes and stores the user ID in `req.session`.
- Signup rejects an existing email with HTTP 409, hashes the password, creates a buyer account, and stores its ID in the session.
- `express-session` uses `connect-pg-simple` with the PostgreSQL `user_sessions` table and an HttpOnly, SameSite=Lax cookie.
- CORS allows the configured frontend origin with credentials; the frontend shared API helper includes cookies on requests.
- `/api/auth/me` restores the current user from the session. `/api/auth/logout` destroys the stored session and clears the browser cookie.
- Frontend auth context uses the session-backed `/me` endpoint. API modules use the shared request helper for consistent cookie handling.
- Login page demo credentials now match the seeded backend accounts (`marketspace123`).

### Remaining

- Verify successful signup, duplicate-email response, login, refresh persistence, logout, and session expiry against the running app and PostgreSQL.
- Add automated tests for authentication and sessions.
- Finish wiring role-based authorization into real admin APIs and test allowed/rejected requests. Listing mutation authentication/ownership and session-derived seller identity are already implemented.
- Verify regeneration behavior; review remaining CSRF and production HTTPS/proxy configuration. Regeneration code is already present in login/signup.

## Features intentionally after authentication

These UI flows exist, but several still call the frontend placeholder/demo service or require further backend routes and authorization. Do not describe them as fully backed by Express yet:

- Cart, checkout, and orders.
- Service booking and booking management.
- Notifications/messages.
- Password reset and other account-only flows beyond implemented signup/login/session endpoints.

Implement them resource by resource after identity and authorization are real. The public comments and reviews GET endpoints are implemented.

## Later production engineering lessons

- Database migrations, rate limiting/security headers, structured request logging, performance/index review, image processing/background jobs, Docker, deployment, monitoring, and broader automated coverage.
