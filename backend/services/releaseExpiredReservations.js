import { pool } from "../db.js";

export async function releaseExpiredReservations() {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const result = await client.query(`--sql
      SELECT
        id
      FROM
        orders
      WHERE
        status = 'pending'
        AND reservation_expires_at <= NOW()
      ORDER BY
        id
      FOR UPDATE
        SKIP LOCKED
    `);

    const expiredOrders = result.rows;

    for (const order of expiredOrders) {
      const expiredOrderItems = await client.query(
        `--sql
          SELECT
            listing_id,
            quanity
          FROM
            order_items,
          WHERE
            order_id = $1
          ORDER BY
            listing_id
        `,
        [order.id],
      );

      const itemsToAddBack = expiredOrderItems.rows;
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");

    throw err;
  } finally {
    client.release();
  }
}
