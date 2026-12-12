import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createHash, randomBytes } from "node:crypto";
import { app } from "../index.js";
import { pool } from "../db.js";

// These tests never call /forgot-password for a real user (that would send a
// real email). Instead they put a token straight into the database, exactly
// as forgotPassword would, and test /reset-password end to end.

const OLD_PASSWORD = "marketspace123";
const NEW_PASSWORD = "a-brand-new-password-42";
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
const email = `reset-${stamp}@test.invalid`;
let userId;
let loggedIn; // a client that registered (so it has a live session)

async function makeToken(expiresSql = "NOW() + INTERVAL '30 minutes'") {
  const token = randomBytes(32).toString("hex");
  const hash = createHash("sha256").update(token).digest("hex");
  await pool.query(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, ${expiresSql})`,
    [userId, hash],
  );
  return token;
}

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  loggedIn = makeClient();
  const r = await loggedIn.post("/auth/register", {
    name: `Reset ${stamp}`,
    email,
    password: OLD_PASSWORD,
  });
  assert.equal(r.status, 201);
  userId = r.body.user.id;
});

after(async () => {
  await pool.query("DELETE FROM user_sessions WHERE sess->>'userId' = $1", [String(userId)]);
  await pool.query("DELETE FROM users WHERE id = $1", [userId]);
  await new Promise((r) => server.close(r));
  await pool.end();
});

test("forgot-password gives the same reply for an unknown email", async () => {
  const r = await makeClient().post("/auth/forgot-password", { email: `nobody-${stamp}@test.invalid` });
  assert.equal(r.status, 200);
  assert.match(r.body.message, /If an account exists/);
});

test("reset-password rejects bad input and unknown or expired tokens", async () => {
  const anon = makeClient();
  const token = await makeToken();

  assert.equal((await anon.post("/auth/reset-password", {})).status, 400);
  assert.equal((await anon.post("/auth/reset-password", { token, newPassword: "short" })).status, 400);
  assert.equal(
    (await anon.post("/auth/reset-password", { token, newPassword: "x".repeat(129) })).status,
    400,
  );
  assert.equal(
    (await anon.post("/auth/reset-password", { token: [token], newPassword: NEW_PASSWORD })).status,
    400,
  );
  assert.equal(
    (await anon.post("/auth/reset-password", { token: "not-a-real-token", newPassword: NEW_PASSWORD })).status,
    400,
  );

  const expired = await makeToken("NOW() - INTERVAL '1 minute'");
  assert.equal((await anon.post("/auth/reset-password", { token: expired, newPassword: NEW_PASSWORD })).status, 400);
});

test("a valid reset changes the password, logs out everywhere, and works only once", async () => {
  assert.equal((await loggedIn.get("/auth/me")).status, 200);

  const spare = await makeToken(); // an older unused link that should die too
  const token = await makeToken();
  const r = await makeClient().post("/auth/reset-password", { token, newPassword: NEW_PASSWORD });
  assert.equal(r.status, 200);

  // The session that existed before the reset no longer works.
  assert.equal((await loggedIn.get("/auth/me")).status, 401);

  // Old password fails, new password works.
  assert.equal((await makeClient().post("/auth/login", { email, password: OLD_PASSWORD })).status, 401);
  assert.equal((await makeClient().post("/auth/login", { email, password: NEW_PASSWORD })).status, 200);

  // The same link can't be used twice, and the spare link was deleted.
  assert.equal((await makeClient().post("/auth/reset-password", { token, newPassword: "another-one-123" })).status, 400);
  assert.equal((await makeClient().post("/auth/reset-password", { token: spare, newPassword: "another-one-123" })).status, 400);

  const row = await pool.query(
    "SELECT used_at FROM password_reset_tokens WHERE token_hash = $1",
    [createHash("sha256").update(token).digest("hex")],
  );
  assert.ok(row.rows[0].used_at, "used_at is set");
});
