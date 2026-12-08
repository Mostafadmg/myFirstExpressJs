import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { app } from "../index.js";
import { pool } from "../db.js";

const PASSWORD = "marketspace123";
let server;
let baseUrl;

// Tiny cookie-keeping client: one instance = one logged-in browser.
function makeClient() {
  let cookie = "";
  async function call(method, path, body) {
    const headers = {};
    if (cookie) headers.cookie = cookie;
    let payload;
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) {
      headers["content-type"] = "application/json";
      payload = JSON.stringify(body);
    }
    const res = await fetch(`${baseUrl}/api${path}`, { method, headers, body: payload });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }
  return {
    get: (p) => call("GET", p),
    post: (p, b) => call("POST", p, b),
    patch: (p, b) => call("PATCH", p, b),
    del: (p) => call("DELETE", p),
    async login(email) {
      const r = await call("POST", "/auth/login", { email, password: PASSWORD });
      return r;
    },
  };
}

// Every user/listing these tests touch is created here and removed in after(),
// so running `npm test` never changes your real dev data.
const stamp = Date.now();
const created = { userIds: [], listingIds: [] };
let admin; // seeded admin (read-only use + deleting OUR listing)
let seller, sellerId, listingId, listing2Id;
let buyer, buyerId, other, otherId;

async function newUser(label) {
  const client = makeClient();
  const email = `t-${stamp}-${label}@test.invalid`;
  const r = await client.post("/auth/register", {
    name: `Test ${label} ${stamp}`,
    email,
    password: PASSWORD,
  });
  assert.equal(r.status, 201, `register ${label}`);
  created.userIds.push(r.body.user.id);
  return { client, id: r.body.user.id, email };
}

async function newListing(client, title) {
  const r = await client.post("/listings", {
    title,
    description: "A throwaway listing created by the test suite.",
    priceInCents: 1500,
    category: (await pool.query("SELECT slug FROM categories LIMIT 1")).rows[0].slug,
    type: "product",
    stock: 3,
  });
  assert.equal(r.status, 201);
  created.listingIds.push(r.body.id);
  return r.body.id;
}

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  admin = makeClient();
  const adminRow = (await pool.query("SELECT email FROM users WHERE role = 'admin' ORDER BY id LIMIT 1")).rows[0];
  assert.equal((await admin.login(adminRow.email)).status, 200);

  ({ client: seller, id: sellerId } = await newUser("seller"));
  ({ client: buyer, id: buyerId } = await newUser("buyer"));
  ({ client: other, id: otherId } = await newUser("other"));
  listingId = await newListing(seller, "Test listing one");
  listing2Id = await newListing(seller, "Test listing two");
});

after(async () => {
  const ids = created.userIds;
  const files = (
    await pool.query("SELECT avatar_path, cover_photo_path FROM users WHERE id = ANY($1)", [ids])
  ).rows;
  const { unlink } = await import("node:fs/promises");
  for (const row of files)
    for (const f of [row.avatar_path, row.cover_photo_path])
      if (f) await unlink(`photos/${f}`).catch(() => {});

  await pool.query("DELETE FROM comments WHERE user_id = ANY($1)", [ids]);
  await pool.query("DELETE FROM reviews WHERE user_id = ANY($1)", [ids]);
  await pool.query("DELETE FROM listings WHERE id = ANY($1)", [created.listingIds]);
  await pool.query("DELETE FROM users WHERE id = ANY($1)", [ids]); // favorites/follows cascade
  await pool.query("DELETE FROM user_sessions WHERE sess::text LIKE '%\"userId\"%' AND expire < NOW()");
  await new Promise((r) => server.close(r));
  await pool.end();
});

// ---------- Block 1: admin ----------

test("admin routes require login, then admin role", async () => {
  assert.equal((await makeClient().get("/admin/stats")).status, 401);
  assert.equal((await buyer.get("/admin/stats")).status, 403);
  assert.equal((await buyer.get("/admin/listings")).status, 403);
});

test("admin stats matches the database", async () => {
  const r = await admin.get("/admin/stats");
  assert.equal(r.status, 200);
  const users = (await pool.query("SELECT COUNT(*)::int n FROM users")).rows[0].n;
  const listings = (await pool.query("SELECT COUNT(*)::int n FROM listings")).rows[0].n;
  assert.equal(r.body.totalUsers, users);
  assert.equal(r.body.totalListings, listings);
  assert.equal(typeof r.body.bannedUsers, "number");
  // Only real sales count: paid, shipped, completed (not pending/cancelled/refunded).
  const sales = (
    await pool.query(`
      SELECT COUNT(*)::int AS n, COALESCE(SUM(total_cents), 0)::int AS cents
      FROM orders WHERE status IN ('paid', 'shipped', 'completed')
    `)
  ).rows[0];
  assert.equal(r.body.totalOrders, sales.n);
  assert.equal(r.body.revenueCents, sales.cents);
});

test("admin can list and remove listings; the old /listings/check route is gone", async () => {
  const list = await admin.get("/admin/listings?page=1&limit=5");
  assert.equal(list.status, 200);
  assert.ok(list.body.listings.length >= 1 && list.body.listings.length <= 5);
  assert.ok(list.body.listings[0].sellerName);
  assert.ok(list.body.totalPages >= 1);
  assert.equal((await admin.get("/admin/listings?page=0")).status, 400);

  const victim = await newListing(seller, "Doomed listing");
  assert.equal((await buyer.del(`/admin/listings/${victim}`)).status, 403);
  assert.equal((await admin.del(`/admin/listings/${victim}`)).status, 200);
  assert.equal((await admin.del(`/admin/listings/${victim}`)).status, 404);
  assert.equal((await admin.get("/listings/check")).status, 400); // now parsed as /listings/:id
});

test("ban blocks login AND kills a live session on the next request", async () => {
  const victim = await newUser("victim");
  assert.equal((await victim.client.get("/favorites")).status, 200);

  const ban = await admin.patch(`/admin/users/${victim.id}/ban`, { isBanned: true });
  assert.equal(ban.status, 200);
  assert.equal(ban.body.isBanned, true);

  const live = await victim.client.get("/favorites");
  assert.equal(live.status, 403);
  assert.match(live.body.message, /banned/i);
  assert.equal((await victim.client.get("/favorites")).status, 401); // session destroyed

  assert.equal((await makeClient().login(victim.email)).status, 403);
  // wrong password on a banned account must NOT reveal the ban
  const wrong = await makeClient().post("/auth/login", { email: victim.email, password: "nope-nope" });
  assert.equal(wrong.status, 401);

  assert.equal((await admin.patch(`/admin/users/${victim.id}/ban`, { isBanned: false })).status, 200);
  assert.equal((await makeClient().login(victim.email)).status, 200);
  assert.equal((await admin.patch(`/admin/users/${victim.id}/ban`, { isBanned: "yes" })).status, 400);
});

test("admin cannot ban or re-role themselves; demoted admin loses access instantly", async () => {
  const me = (await admin.get("/auth/me")).body.id;
  assert.equal((await admin.patch(`/admin/users/${me}/ban`, { isBanned: true })).status, 400);
  assert.equal((await admin.patch(`/admin/users/${me}/role`, { role: "buyer" })).status, 400);

  const temp = await newUser("temp-admin");
  assert.equal((await admin.patch(`/admin/users/${temp.id}/role`, { role: "admin" })).status, 200);
  assert.equal((await temp.client.get("/admin/stats")).status, 200);
  assert.equal((await admin.patch(`/admin/users/${temp.id}/role`, { role: "buyer" })).status, 200);
  assert.equal((await temp.client.get("/admin/stats")).status, 403);
});

// ---------- Block 2: comments & reviews ----------

test("comments: create, validate, delete rules", async () => {
  assert.equal((await makeClient().post(`/listings/${listingId}/comments`, { text: "hi" })).status, 401);

  assert.equal((await buyer.post(`/listings/${listingId}/comments`, { text: "   " })).status, 400);
  assert.equal((await buyer.post("/listings/99999999/comments", { text: "hi" })).status, 404);

  const made = await buyer.post(`/listings/${listingId}/comments`, { text: "  Lovely work!  " });
  assert.equal(made.status, 201);
  assert.equal(made.body.text, "Lovely work!");
  assert.match(made.body.authorName, /^Test buyer/);

  const listed = await buyer.get(`/listings/${listingId}/comments`);
  assert.ok(listed.body.some((c) => c.id === made.body.id && c.userId === buyerId));

  assert.equal((await other.del(`/comments/${made.body.id}`)).status, 403);
  assert.equal((await buyer.del(`/comments/${made.body.id}`)).status, 200);
  assert.equal((await buyer.del(`/comments/${made.body.id}`)).status, 404);
  assert.equal((await buyer.del("/comments/abc")).status, 400);

  const again = await buyer.post(`/listings/${listingId}/comments`, { text: "second" });
  assert.equal((await admin.del(`/comments/${again.body.id}`)).status, 200); // admin moderation
});

test("reviews: validation, one per user, no self-review, delete rules", async () => {
  const url = `/listings/${listingId}/reviews`;
  assert.equal((await buyer.post(url, { rating: 6 })).status, 400);
  assert.equal((await buyer.post(url, { rating: 3.5 })).status, 400);
  assert.equal((await buyer.post(url, { rating: "5" })).status, 400);

  const ok = await buyer.post(url, { rating: 5, comment: "" });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.comment, null);
  assert.equal(ok.body.userId, buyerId);

  assert.equal((await buyer.post(url, { rating: 4, comment: "again" })).status, 409);

  // two simultaneous reviews from the same user: exactly one wins
  const results = await Promise.all([other.post(url, { rating: 4 }), other.post(url, { rating: 2 })]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);

  assert.equal((await seller.post(url, { rating: 5 })).status, 403); // own listing
  assert.equal((await seller.del(`/reviews/${ok.body.id}`)).status, 403);

  const reviews = await buyer.get(url);
  assert.ok(reviews.body.some((r) => r.id === ok.body.id && r.rating === 5));

  assert.equal((await buyer.del(`/reviews/${ok.body.id}`)).status, 200);
  assert.equal((await buyer.del(`/reviews/${ok.body.id}`)).status, 404);
});

// ---------- Block 2: favorites ----------

test("favorites: add (idempotent), list card shape, remove, auth", async () => {
  assert.equal((await makeClient().get("/favorites")).status, 401);

  assert.equal((await buyer.post("/favorites", { listingId: String(listingId) })).status, 400);
  assert.equal((await buyer.post("/favorites", { listingId: 99999999 })).status, 404);
  assert.equal((await buyer.post("/favorites", { listingId })).status, 201);
  assert.equal((await buyer.post("/favorites", { listingId })).status, 200);
  assert.equal((await buyer.post("/favorites", { listingId: listing2Id })).status, 201);

  const list = await buyer.get("/favorites");
  assert.equal(list.body.length, 2);
  assert.deepEqual(Object.keys(list.body[0]).sort(), [
    "averageRating", "category", "id", "photoUrl", "priceInCents", "stock", "title", "type",
  ]);
  assert.equal(list.body[0].id, listing2Id); // newest first
  assert.equal(list.body[0].priceInCents, 1500);

  assert.equal((await other.get("/favorites")).body.length, 0); // private per user

  assert.equal((await buyer.del(`/favorites/${listingId}`)).status, 200);
  assert.equal((await buyer.del(`/favorites/${listingId}`)).status, 200);
  assert.equal((await buyer.del("/favorites/abc")).status, 400);
  assert.equal((await buyer.get("/favorites")).body.length, 1);
});

// ---------- Block 2: follows ----------

test("follows: follow, idempotent, lists, no self-follow, unfollow", async () => {
  assert.equal((await makeClient().post(`/users/${sellerId}/follow`)).status, 401);
  assert.equal((await buyer.post(`/users/${buyerId}/follow`)).status, 400);
  assert.equal((await buyer.post("/users/99999999/follow")).status, 404);
  assert.equal((await buyer.post(`/users/${sellerId}/follow`)).status, 201);
  assert.equal((await buyer.post(`/users/${sellerId}/follow`)).status, 200);

  const followers = await makeClient().get(`/users/${sellerId}/followers`);
  assert.equal(followers.status, 200);
  assert.deepEqual(followers.body.map((u) => u.id), [buyerId]);
  assert.ok("avatarUrl" in followers.body[0]);

  const following = await makeClient().get(`/users/${buyerId}/following`);
  assert.deepEqual(following.body.map((u) => u.id), [sellerId]);

  assert.equal((await makeClient().get("/users/99999999/followers")).status, 404);
  assert.equal((await buyer.del(`/users/${sellerId}/follow`)).status, 200);
  assert.equal((await makeClient().get(`/users/${sellerId}/followers`)).body.length, 0);
});

// ---------- Block 2: profile ----------

test("profile edit: self only, partial update, clear, duplicate name 409", async () => {
  assert.equal((await makeClient().patch(`/users/${buyerId}`, { bio: "x" })).status, 401);
  assert.equal((await buyer.patch(`/users/${sellerId}`, { bio: "hacked" })).status, 403);
  assert.equal((await buyer.patch(`/users/${buyerId}`, {})).status, 400);
  assert.equal((await buyer.patch(`/users/${buyerId}`, { name: "A" })).status, 400);

  const before = (await makeClient().get(`/users/${buyerId}`)).body;
  const edit = await buyer.patch(`/users/${buyerId}`, { bio: "  New bio  ", location: "Lisbon" });
  assert.equal(edit.status, 200);
  assert.equal(edit.body.bio, "New bio");
  assert.equal(edit.body.location, "Lisbon");
  assert.equal(edit.body.name, before.name); // untouched
  assert.equal(edit.body.role, "buyer"); // role can never be changed here
  assert.equal("email" in edit.body, false);

  const cleared = await buyer.patch(`/users/${buyerId}`, { bio: null });
  assert.equal(cleared.body.bio, null);
  assert.equal(cleared.body.location, "Lisbon");

  const takenName = (await makeClient().get(`/users/${sellerId}`)).body.name;
  assert.equal((await buyer.patch(`/users/${buyerId}`, { name: takenName })).status, 409);
  assert.equal((await buyer.patch(`/users/${buyerId}`, { name: "New Name Ok" })).body.name, "New Name Ok");
});

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

function form(field, buffer, type, name) {
  const f = new FormData();
  f.append(field, new Blob([buffer], { type }), name);
  return f;
}

// Photo URLs are relative ("/photos/...") when PUBLIC_API_ORIGIN is empty
// (dev, behind the Vite proxy), or absolute when it is set. Point both at
// the test server.
const local = (url) =>
  url.startsWith("/") ? `${baseUrl}${url}` : url.replace(/^https?:\/\/[^/]+/, baseUrl);

test("avatar + cover upload: self only, real image only, old upload replaced", async () => {
  assert.equal((await buyer.post(`/users/${sellerId}/avatar`, form("avatar", PNG, "image/png", "a.png"))).status, 403);

  const first = await buyer.post(`/users/${buyerId}/avatar`, form("avatar", PNG, "image/png", "a.png"));
  assert.equal(first.status, 200);
  assert.match(first.body.avatarUrl, /\/photos\/profiles\/avatars\/[0-9a-f-]{36}\.png$/);
  assert.equal((await fetch(local(first.body.avatarUrl))).status, 200);

  const second = await buyer.post(`/users/${buyerId}/avatar`, form("avatar", PNG, "image/png", "b.png"));
  assert.equal((await fetch(local(first.body.avatarUrl))).status, 404); // replaced upload cleaned up
  assert.notEqual(first.body.avatarUrl, second.body.avatarUrl);

  const fake = await buyer.post(`/users/${buyerId}/avatar`, form("avatar", Buffer.from("<?php echo 1;"), "image/png", "x.png"));
  assert.equal(fake.status, 400);
  const wrongType = await buyer.post(`/users/${buyerId}/avatar`, form("avatar", Buffer.from("hello"), "text/plain", "x.txt"));
  assert.equal(wrongType.status, 400);
  assert.equal((await buyer.post(`/users/${buyerId}/avatar`, new FormData())).status, 400);

  const cover = await buyer.post(`/users/${buyerId}/cover-photo`, form("coverPhoto", PNG, "image/png", "c.png"));
  assert.equal(cover.status, 200);
  assert.match(cover.body.coverPhotoUrl, /profiles\/covers\//);

  const profile = (await makeClient().get(`/users/${buyerId}`)).body;
  assert.equal(profile.avatarUrl, second.body.avatarUrl);
  assert.equal(profile.coverPhotoUrl, cover.body.coverPhotoUrl);
});
