# Marketspace

A marketplace for products and bookable services, built as a learning project for professional backend engineering with **Express 5** and **PostgreSQL**. The React frontend was provided; the backend was written by hand, one concept at a time.

## What it does

- **Listings:** products and services with photos, categories, search, filters, sorting and pagination.
- **Accounts:** register, log in, log out, profiles, follows, favourites, comments and reviews.
- **Cart and checkout:** stock reserved at checkout, Stripe Checkout (test mode), a signed webhook marks orders paid, expired orders release their stock, cancel and refund.
- **Bookings:** hourly slots for services (Europe/London, DST-safe), with double booking prevented by the database itself.
- **Password reset:** single-use, expiring tokens (only a hash is stored), real email, and every session logged out on reset.
- **Admin:** site statistics, user roles and bans, listing moderation.

## Stack

| Layer | Choice |
|---|---|
| Server | Node.js 22, Express 5, ES modules |
| Database | PostgreSQL with raw SQL via `pg`; migrations via `node-pg-migrate` |
| Auth | `express-session` + `connect-pg-simple` (sessions stored in Postgres), `argon2` password hashing |
| Validation | Zod |
| Payments | Stripe Checkout + webhooks |
| Email | Nodemailer over SMTP (Resend) |
| Frontend | React + Vite (port 5175, proxies `/api` to the backend) |
| Tests | Node's built-in test runner (`node --test`) |

## Security

- Passwords hashed with argon2; sessions regenerated on login (prevents session fixation).
- Layered rate limits: general API limit plus stricter login, register, forgot-password and per-user checkout limits.
- Security headers via helmet, including a strict Content-Security-Policy for the API.
- CSRF guard: requests that change data must come from an allowed Origin.
- Parameterised SQL everywhere; ownership checks return 404, so other users' records are not revealed (IDOR-safe).
- Atomic SQL for races: stock reservation, single-use reset tokens, and a partial unique index that stops two people booking the same slot.
- Stripe webhooks verified by signature; secrets only in `.env` (never committed).

## Run it locally

Requirements: Node.js 22+, PostgreSQL 14+.

```bash
# 1. Backend
cd backend
npm install
cp .env.example .env            # then fill in your values
createdb marketspace            # or create an empty database in pgAdmin
npm run migrate up              # builds every table from db/migrations
npm run db:seed                 # demo data (development only)
npm run dev                     # http://localhost:5000

# 2. Frontend (second terminal)
cd frontend
npm install
npm run dev                     # http://localhost:5175
```

Demo accounts (after seeding): e.g. `nora@marketspace.test` or `idris@marketspace.test` (admin), password `marketspace123`.

For payments in development, run `stripe listen --forward-to localhost:5000/api/webhooks/stripe` and put the printed `whsec_...` value in `STRIPE_WEBHOOK_SECRET`.

## Database migrations

The structure of the database lives in numbered files in `backend/db/migrations/`. Each runs once, in order, inside a transaction, and is recorded in the `pgmigrations` table.

```bash
npm run migrate up      # apply every migration not yet applied
npm run migrate down    # undo the most recent one
```

To change the structure: add the next numbered file with an `-- Up Migration` and a `-- Down Migration` section, run `npm run migrate up`, and commit it with the code that uses it. Never edit a migration that has already been applied; write a new one instead.

## Tests

```bash
cd backend
npm test
```

36 integration tests run against the database in `.env`, covering the API, cart, social features, bookings (including two simultaneous bookings for the same slot) and password reset.

## Project layout

```
backend/
  index.js            app setup and middleware order
  routes/             URL → controller
  controllers/        request handling and SQL
  middleware/         auth, validation, rate limits, CSRF, errors
  services/           email
  db/migrations/      database structure, as numbered migrations
  db/seed.sql         demo data
  scripts/seed.js     loads the demo data (refuses when NODE_ENV=production)
  test/               integration tests
frontend/             React + Vite client
```
