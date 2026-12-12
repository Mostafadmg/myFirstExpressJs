import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { app } from "../index.js";
import { pool } from "../db.js";

const PASSWORD = "marketspace123";
let server;
let baseUrl;

function makeClient() {
  let cookie = "";
  async function call(method, path, body) {
    const headers = {};
    if (cookie) headers.cookie = cookie;
    let payload;
    if (body !== undefined) {
      headers["content-type"] = "application/json";
      payload = JSON.stringify(body);
    }
    const res = await fetch(`${baseUrl}/api${path}`, { method, headers, body: payload });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }
  return { get: (p) => call("GET", p), post: (p, b) => call("POST", p, b) };
}

const stamp = Date.now();
const created = { userIds: [], listingIds: [] };
let seller, buyer, other, sellerId;
let service, product;

async function newUser(label) {
  const client = makeClient();
  const r = await client.post("/auth/register", {
    name: `Booking ${label} ${stamp}`,
    email: `b-${stamp}-${label}@test.invalid`,
    password: PASSWORD,
  });
  assert.equal(r.status, 201, `register ${label}`);
  created.userIds.push(r.body.user.id);
  return { client, id: r.body.user.id };
}

async function newListing(client, type) {
  const category = (await pool.query("SELECT slug FROM categories LIMIT 1")).rows[0].slug;
  const r = await client.post("/listings", {
    title: `Booking test ${type} ${stamp}`,
    description: "A throwaway listing created by the booking tests.",
    priceInCents: 3000,
    category,
    type,
    ...(type === "product" ? { stock: 3 } : {}),
  });
  assert.equal(r.status, 201, `create ${type}: ${JSON.stringify(r.body)}`);
  created.listingIds.push(r.body.id);
  return r.body.id;
}

// A calendar date (YYYY-MM-DD) some days from today.
function dayFromNow(days) {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

async function slotsFor(listingId, date) {
  const r = await makeClient().get(`/listings/${listingId}/availability?date=${date}`);
  assert.equal(r.status, 200);
  return r.body.slots;
}

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  ({ client: seller, id: sellerId } = await newUser("seller"));
  ({ client: buyer } = await newUser("buyer"));
  ({ client: other } = await newUser("other"));
  service = await newListing(seller, "service");
  product = await newListing(seller, "product");
});

after(async () => {
  await pool.query("DELETE FROM bookings WHERE listing_id = ANY($1)", [created.listingIds]);
  await pool.query("DELETE FROM listings WHERE id = ANY($1)", [created.listingIds]);
  await pool.query("DELETE FROM user_sessions WHERE sess->>'userId' = ANY($1)", [
    created.userIds.map(String),
  ]);
  await pool.query("DELETE FROM users WHERE id = ANY($1)", [created.userIds]);
  await new Promise((r) => server.close(r));
  await pool.end();
});

test("availability: 8 one-hour slots, services only, validated date", async () => {
  const slots = await slotsFor(service, dayFromNow(3));
  assert.equal(slots.length, 8);
  for (const s of slots) {
    assert.equal(new Date(s.end) - new Date(s.start), 60 * 60 * 1000);
    assert.equal(s.isAvailable, true);
  }

  const anon = makeClient();
  assert.equal((await anon.get(`/listings/${product}/availability?date=${dayFromNow(3)}`)).status, 400);
  assert.equal((await anon.get(`/listings/999999999/availability?date=${dayFromNow(3)}`)).status, 404);
  assert.equal((await anon.get(`/listings/${service}/availability?date=tomorrow`)).status, 400);
  assert.equal((await anon.get(`/listings/${service}/availability`)).status, 400);
});

test("booking rules: login, not your own, real slots only, future only, 60-day window", async () => {
  const [slot] = await slotsFor(service, dayFromNow(4));
  const body = { listingId: service, start: slot.start, end: slot.end };

  assert.equal((await makeClient().post("/bookings", body)).status, 401);
  assert.equal((await seller.post("/bookings", body)).status, 403);
  assert.equal((await buyer.post("/bookings", { listingId: service })).status, 400);
  assert.equal((await buyer.post("/bookings", { ...body, listingId: product })).status, 400);

  const halfPast = new Date(new Date(slot.start).getTime() + 30 * 60 * 1000).toISOString();
  const halfPastEnd = new Date(new Date(slot.end).getTime() + 30 * 60 * 1000).toISOString();
  assert.equal((await buyer.post("/bookings", { ...body, start: halfPast, end: halfPastEnd })).status, 400);
  assert.equal((await buyer.post("/bookings", { ...body, end: halfPastEnd })).status, 400);

  const [pastSlot] = await slotsFor(service, dayFromNow(-2));
  assert.equal(pastSlot.isAvailable, false);
  assert.equal(
    (await buyer.post("/bookings", { listingId: service, start: pastSlot.start, end: pastSlot.end })).status,
    400,
  );

  const [farSlot] = await slotsFor(service, dayFromNow(90));
  assert.equal(farSlot.isAvailable, false);
  assert.equal(
    (await buyer.post("/bookings", { listingId: service, start: farSlot.start, end: farSlot.end })).status,
    400,
  );
});

test("book a slot, it disappears from availability, a second booking gets 409", async () => {
  const date = dayFromNow(5);
  const slot = (await slotsFor(service, date))[2];
  const body = { listingId: service, start: slot.start, end: slot.end };

  const first = await buyer.post("/bookings", body);
  assert.equal(first.status, 201);
  assert.equal(first.body.status, "confirmed");
  assert.equal(first.body.start, slot.start);

  const after = (await slotsFor(service, date)).find((s) => s.start === slot.start);
  assert.equal(after.isAvailable, false);

  const second = await other.post("/bookings", body);
  assert.equal(second.status, 409);
});

test("two people booking the same slot at the same moment: exactly one wins", async () => {
  const slot = (await slotsFor(service, dayFromNow(6)))[4];
  const body = { listingId: service, start: slot.start, end: slot.end };

  const results = await Promise.all([buyer.post("/bookings", body), other.post("/bookings", body)]);
  const statuses = results.map((r) => r.status).sort();
  assert.deepEqual(statuses, [201, 409]);

  const count = await pool.query(
    "SELECT COUNT(*)::int AS n FROM bookings WHERE listing_id = $1 AND starts_at = $2 AND status = 'confirmed'",
    [service, slot.start],
  );
  assert.equal(count.rows[0].n, 1);
});

test("my bookings, cancel rules, and a cancelled slot can be booked again", async () => {
  const date = dayFromNow(7);
  const slot = (await slotsFor(service, date))[5];
  const booked = await buyer.post("/bookings", { listingId: service, start: slot.start, end: slot.end });
  assert.equal(booked.status, 201);
  const id = booked.body.id;

  const mine = await buyer.get("/bookings/mine");
  assert.equal(mine.status, 200);
  const row = mine.body.find((b) => b.id === id);
  assert.equal(row.status, "confirmed");
  assert.match(row.listingTitle, /Booking test service/);
  assert.ok(!(await other.get("/bookings/mine")).body.some((b) => b.id === id));

  assert.equal((await other.post(`/bookings/${id}/cancel`)).status, 404);
  assert.equal((await makeClient().post(`/bookings/${id}/cancel`)).status, 401);
  assert.equal((await buyer.post("/bookings/abc/cancel")).status, 400);

  const cancelled = await buyer.post(`/bookings/${id}/cancel`);
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.status, "cancelled");
  assert.equal((await buyer.post(`/bookings/${id}/cancel`)).status, 409);

  const freeAgain = (await slotsFor(service, date)).find((s) => s.start === slot.start);
  assert.equal(freeAgain.isAvailable, true);
  assert.equal(
    (await other.post("/bookings", { listingId: service, start: slot.start, end: slot.end })).status,
    201,
  );
});

test("a confirmed booking whose time has passed is reported as completed", async () => {
  const { rows } = await pool.query(
    `INSERT INTO bookings (listing_id, user_id, starts_at, ends_at)
     SELECT $1, id, NOW() - INTERVAL '3 hours', NOW() - INTERVAL '2 hours' FROM users WHERE id = $2
     RETURNING id`,
    [service, created.userIds[1]],
  );
  const mine = await buyer.get("/bookings/mine");
  assert.equal(mine.body.find((b) => b.id === rows[0].id).status, "completed");
  assert.equal((await buyer.post(`/bookings/${rows[0].id}/cancel`)).status, 409);
  assert.ok(sellerId);
});
