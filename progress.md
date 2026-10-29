# Marketspace project progress

Last updated: 2026-10-29

## Current learning checkpoint

- Authentication lifecycle taught: cookie vs session vs user ID, PostgreSQL restoration, React refresh and `/auth/me`, logout, expiration concepts, callbacks, and session regeneration.
- Login and signup regenerate sessions before assigning userId and sending successful responses (inspected in source).
- `requireAuth`, listing ownership for PATCH/DELETE/photo uploads, and `requireAdmin` are implemented. The learner reports the frontend owner-only Edit link works.
- In progress: real admin users API, not practice routes. `adminController.js` has an empty `getAllUsers`; `routes/admin.js` has incomplete `router.get("users", requireAuth)`. Complete the protected `/users` route and mount `/api/admin`, then implement safe field selection and pagination to match the existing UI.
- Temporary `/api/listings/check` still exists; remove during admin integration. Admin user/listing pages exist but their backend features are not complete.
- The source schema lacks `is_banned`; adding it was proposed, not confirmed in the live DB. Check before applying and keep schema source aligned. Ban enforcement is not implemented.
- Teaching: one meaningful step at a time, guide learner-written code, skip repetitive skeleton drills, and implement actual frontend contracts. Do not introduce unrelated tools or migrations to a different stack.

## Remaining backend learning path

1. Real admin APIs: paginated user listing, role changes, bans with server enforcement, listing moderation, and statistics where supported by real data.
2. Authenticated comments/reviews, favorites and follows, profile edits/uploads; follow existing API contracts and define resource-specific permissions.
3. Cart and orders/checkout: relational modelling, transactions, stock concurrency, and idempotency.
4. Service availability/bookings: conflict prevention and locking; messaging/notifications as further resources.
5. Password reset, session/security hardening (including CSRF and rate limiting), integration tests for identity and authorization, and debugging practice.
6. Migrations, advanced SQL/indexes/EXPLAIN, architecture/refactoring, performance/caching, queues, deployment/CI, observability, and deeper Node internals as the app needs them.

This is a learning sequence, not a claim that earlier curriculum phases are fully mastered. Existing verification below is historical and was not rerun for this documentation update.

## Overall progress estimate: about 55%

This is a rough estimate against the roadmap in this document: the public marketplace foundation is complete, authentication and sessions are substantially implemented, and authenticated marketplace features plus production engineering remain. It is not a test-coverage or code-completion metric.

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

- `backend`: `npm test` — 6 tests pass; these are integration tests and require the configured local PostgreSQL database and seeded sample data.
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

- Cart, checkout, favorites, and orders.
- Service booking and booking management.
- Create/edit/delete comments and reviews.
- Follow/unfollow and notifications/messages.
- Password reset and other account-only flows beyond implemented signup/login/session endpoints.
- Admin operations and listing ownership restrictions.

Implement them resource by resource after identity and authorization are real. The public comments and reviews GET endpoints are implemented.

## Later production engineering lessons

- Database migrations, rate limiting/security headers, structured request logging, performance/index review, image processing/background jobs, Docker, deployment, monitoring, and broader automated coverage.
