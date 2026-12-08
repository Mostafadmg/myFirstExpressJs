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
  return {
    get: (p) => call("GET", p),
    post: (p, b) => call("POST", p, b),
    patch: (p, b) => call("PATCH", p, b),
    del: (p) => call("DELETE", p),
  };
}

const stamp = Date.now();
const created = { userIds: [], listingIds: [] };
let seller, buyer, other;
let sellerId, buyerId, otherId;
let listingA, listingB; // priced 1500 and 2500 cents

async function newUser(label) {
  const client = makeClient();
  const r = await client.post("/auth/register", {
    name: `Cart ${label} ${stamp}`,
    email: `c-${stamp}-${label}@test.invalid`,
    password: PASSWORD,
  });
  assert.equal(r.status, 201, `register ${label}`);
  created.userIds.push(r.body.user.id);
  return { client, id: r.body.user.id };
}

async function newListing(client, title, priceInCents) {
  const r = await client.post("/listings", {
    title,
    description: "A throwaway listing created by the cart tests.",
    priceInCents,
    category: (await pool.query("SELECT slug FROM categories LIMIT 1")).rows[0].slug,
    type: "product",
    stock: 5,
  });
  assert.equal(r.status, 201);
  created.listingIds.push(r.body.id);
  return r.body.id;
}

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  ({ client: seller, id: sellerId } = await newUser("seller"));
  ({ client: buyer, id: buyerId } = await newUser("buyer"));
  ({ client: other, id: otherId } = await newUser("other"));
  listingA = await newListing(seller, "Cart test A", 1500);
  listingB = await newListing(seller, "Cart test B", 2500);
});

after(async () => {
  const ids = created.userIds;
  await pool.query("DELETE FROM cart_items WHERE user_id = ANY($1)", [ids]);
  await pool.query("DELETE FROM listings WHERE id = ANY($1)", [created.listingIds]);
  await pool.query("DELETE FROM users WHERE id = ANY($1)", [ids]);
  await pool.query("DELETE FROM user_sessions WHERE sess::text LIKE '%\"userId\"%' AND expire < NOW()");
  await new Promise((r) => server.close(r));
  await pool.end();
});

test("every cart route requires login", async () => {
  const anon = makeClient();
  assert.equal((await anon.get("/cart")).status, 401);
  assert.equal((await anon.post("/cart/items", { listingId: listingA })).status, 401);
  assert.equal((await anon.patch(`/cart/items/${listingA}`, { quantity: 2 })).status, 401);
  assert.equal((await anon.del(`/cart/items/${listingA}`)).status, 401);
  assert.equal((await anon.del("/cart")).status, 401);
});

test("empty cart returns total 0 and no items", async () => {
  const r = await buyer.get("/cart");
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { total: 0, items: [] });
});

test("add: validation, 404, own listing 403", async () => {
  assert.equal((await buyer.post("/cart/items", {})).status, 400); // listingId missing
  assert.equal((await buyer.post("/cart/items", { listingId: String(listingA) })).status, 400);
  assert.equal((await buyer.post("/cart/items", { listingId: listingA, quantity: 0 })).status, 400);
  assert.equal((await buyer.post("/cart/items", { listingId: listingA, quantity: 100 })).status, 400);
  assert.equal((await buyer.post("/cart/items", { listingId: listingA, quantity: 1.5 })).status, 400);
  assert.equal((await buyer.post("/cart/items", { listingId: 99999999 })).status, 404);
  assert.equal((await seller.post("/cart/items", { listingId: listingA })).status, 403);
  assert.deepEqual((await buyer.get("/cart")).body.items, []); // nothing slipped in
});

test("add: defaults to 1, adding again merges quantities, GET shows total in cents", async () => {
  const first = await buyer.post("/cart/items", { listingId: listingA });
  assert.equal(first.status, 201);
  assert.deepEqual(first.body, { listingId: listingA, quantity: 1 });

  const merged = await buyer.post("/cart/items", { listingId: listingA, quantity: 2 });
  assert.equal(merged.body.quantity, 3);

  assert.equal((await buyer.post("/cart/items", { listingId: listingB, quantity: 2 })).status, 201);

  const cart = await buyer.get("/cart");
  assert.equal(cart.body.items.length, 2);
  assert.equal(cart.body.total, 3 * 1500 + 2 * 2500);
  const a = cart.body.items.find((i) => i.listingId === listingA);
  assert.deepEqual(Object.keys(a).sort(), ["listingId", "price", "quantity", "stock", "title"]);
  assert.equal(a.quantity, 3);
  assert.equal(a.price, 1500);
});

test("add: the 99-per-item cap is a friendly 400 and changes nothing", async () => {
  await buyer.patch(`/cart/items/${listingA}`, { quantity: 98 });
  const over = await buyer.post("/cart/items", { listingId: listingA, quantity: 5 });
  assert.equal(over.status, 400);
  assert.match(over.body.message, /at most 99/);
  const row = (await buyer.get("/cart")).body.items.find((i) => i.listingId === listingA);
  assert.equal(row.quantity, 98); // failed upsert must not have partially applied
});

test("patch: sets an exact quantity, validates, 404 when not in cart", async () => {
  const set = await buyer.patch(`/cart/items/${listingA}`, { quantity: 4 });
  assert.equal(set.status, 200);
  assert.deepEqual(set.body, { listingId: listingA, quantity: 4 });

  assert.equal((await buyer.patch(`/cart/items/${listingA}`, { quantity: 0 })).status, 400);
  assert.equal((await buyer.patch(`/cart/items/${listingA}`, { quantity: 100 })).status, 400);
  assert.equal((await buyer.patch(`/cart/items/${listingA}`, { quantity: "3" })).status, 400);
  assert.equal((await buyer.patch(`/cart/items/${listingA}`, {})).status, 400);
  assert.equal((await buyer.patch("/cart/items/abc", { quantity: 2 })).status, 400);
  assert.equal((await other.patch(`/cart/items/${listingA}`, { quantity: 2 })).status, 404); // not in THEIR cart
});

test("carts are private: one user never sees or changes another's", async () => {
  // 3, not 7: the test listings have stock 5, and adding more than the stock is a 409.
  await other.post("/cart/items", { listingId: listingB, quantity: 3 });

  const mine = (await buyer.get("/cart")).body.items.find((i) => i.listingId === listingB);
  assert.equal(mine.quantity, 2); // untouched by other's add
  const theirs = (await other.get("/cart")).body.items;
  assert.equal(theirs.length, 1);
  assert.equal(theirs[0].quantity, 3);

  await other.del(`/cart/items/${listingB}`);
  const stillMine = (await buyer.get("/cart")).body.items.find((i) => i.listingId === listingB);
  assert.equal(stillMine.quantity, 2); // other's delete only hit other's row
});

test("delete item: removes it, and is idempotent", async () => {
  assert.equal((await buyer.del(`/cart/items/${listingB}`)).status, 200);
  assert.equal((await buyer.del(`/cart/items/${listingB}`)).status, 200); // already gone: still success
  assert.equal((await buyer.del("/cart/items/abc")).status, 400);
  const ids = (await buyer.get("/cart")).body.items.map((i) => i.listingId);
  assert.deepEqual(ids, [listingA]);
});

test("clear cart: empties only my cart", async () => {
  await buyer.post("/cart/items", { listingId: listingB, quantity: 1 });
  await other.post("/cart/items", { listingId: listingA, quantity: 2 });

  const cleared = await buyer.del("/cart");
  assert.equal(cleared.status, 200);
  assert.deepEqual(cleared.body, { total: 0, items: [] });
  assert.deepEqual((await buyer.get("/cart")).body, { total: 0, items: [] });
  assert.equal((await buyer.del("/cart")).status, 200); // clearing an empty cart is fine

  const theirs = (await other.get("/cart")).body.items;
  assert.equal(theirs.length, 1); // other's cart survived
});

test("cart rows disappear when the listing is deleted (ON DELETE CASCADE)", async () => {
  const temp = await newListing(seller, "Cart cascade listing", 900);
  await buyer.post("/cart/items", { listingId: temp });
  assert.equal((await buyer.get("/cart")).body.items.length, 1);

  await pool.query("DELETE FROM listings WHERE id = $1", [temp]);
  assert.deepEqual((await buyer.get("/cart")).body.items, []);
});
