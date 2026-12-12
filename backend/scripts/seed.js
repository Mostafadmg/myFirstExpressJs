// Loads db/seed.sql (demo users, listings, orders...) into the database named in .env.
// Development only: it empties the main tables first. Run after `npm run migrate up`.
// Run with: npm run db:seed
import { readFile } from "node:fs/promises";
import { pool } from "../db.js";

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to seed: NODE_ENV is production. Demo data must never go into a real database.");
  process.exit(1);
}

const sql = await readFile(new URL("../db/seed.sql", import.meta.url), "utf8");
const client = await pool.connect();

try {
  await client.query("BEGIN");
  await client.query(sql);
  await client.query("COMMIT");
  console.log(`Seeded database "${process.env.DB_NAME}" with demo data.`);
} catch (err) {
  await client.query("ROLLBACK");
  console.error(`Seeding failed, nothing was changed: ${err.message}`);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
