# Marketspace project progress

Last updated: 2026-11-17 (learner paused during expired-reservation stock restoration)

## Current learning checkpoint

### Resume here — 2026-11-17 pause

- Learner explicitly stopped after discussing `for...of` versus `.forEach()`/`.map()` for awaited transaction queries. Preserve their work; do not finish the service for them.
- Immediate next coding step: in `backend/services/releaseExpiredReservations.js`, inside the outer `for (const order of expiredOrders)` loop, add `for (const item of itemsToAddBack)` and await `client.query` to restore stock with `UPDATE listings SET stock = stock + $1 WHERE id = $2`, parameters `[item.quantity, item.listing_id]`. Then teach cancellation of that order within the same transaction, so a later cleanup cannot restore it twice. Service currently only selects orders/items; no restoration, cancellation or scheduling yet.
- Concepts covered: dedicated pooled client, BEGIN/COMMIT/ROLLBACK, catch versus finally/release, early-return rollback, SQL joins and result.rows arrays, pending order plus purchase snapshots, row locks versus stock reservations, `FOR UPDATE OF listings`, `SKIP LOCKED`, reservation deadlines, nested loops, awaiting queries. A committed reservation is undone via a new compensating transaction, not rollback of the completed checkout.
- Checkout draft is mounted at `POST /api/orders/checkout` behind requireAuth and completed Zod body validation. It includes transaction, ordered listing locks, order/item inserts, stock decrement and a 15-minute deadline, returning a temporary pending-order response. This is unfinished and NOT payment-ready: no provider URL/integration, persisted idempotency, safe expiry/payment coordination, lifecycle tests or cart reconciliation.
- Known on-disk mistakes to review with learner FIRST on return: schema column is misspelled `resevation_expires_at` (controller/service use `reservation_expires_at`); checkout item INSERT still has trailing commas after `unit_price_cents` and `$5`; cleanup SELECT still spells `quanity` and has a comma after `FROM order_items`. These were preserved as a learning checkpoint, not silently fixed. No destructive schema/seed commands run for this save.
- Before enabling cleanup with payments: ensure provider cannot still accept payment, coordinate order locking with webhook state transitions and restore each reservation exactly once. Review cross-order listing lock ordering/deadlock handling and protect against duplicate checkout requests. Never hold database transaction open during customer payment/provider calls.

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
3. **IN PROGRESS:** Cart is DONE (with tests). Now orders/checkout: `orders` + `order_items` tables (price snapshot, no cascade-delete on listing), checkout transaction, stock concurrency, and idempotency.
4. Service availability/bookings: conflict prevention and locking; messaging/notifications as further resources.
5. Password reset, session/security hardening (including CSRF and rate limiting), integration tests for identity and authorization, and debugging practice.
6. Migrations, advanced SQL/indexes/EXPLAIN, architecture/refactoring, performance/caching, queues, deployment/CI, observability, and deeper Node internals as the app needs them.

This is a learning sequence, not a claim that earlier curriculum phases are fully mastered. Existing verification below is historical and was not rerun for this documentation update.

## Overall progress estimate: about 52%

Rough estimate against the roadmap, up from 37% after finishing the admin area (ban enforcement, stats, moderation) and the social features (comments, reviews, favorites, follows, profile edits and uploads) with integration tests. Still ahead: orders/checkout with transactions, stock concurrency and idempotency, bookings and locking, advanced SQL and indexes, CSRF and rate limiting, password reset, broader testing for auth, migrations tooling, caching, queues, Docker, deployment, and observability. It is not a test-coverage or code-completion metric.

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
