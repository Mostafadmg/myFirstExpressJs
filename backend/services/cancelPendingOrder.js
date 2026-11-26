import { pool } from "../db.js";

// Cancels ONE pending order and puts its reserved stock back.
// Returns true if it cancelled, false if the order wasn't pending
// (already paid or already cancelled), so duplicate events are harmless.
export async function cancelPendingOrder(orderId) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Lock this order row, only if it's still pending.
    // No SKIP LOCKED: if the "paid" webhook holds the lock, wait for it.
    const result = await client.query(
      `--sql
        SELECT
          id
        FROM
          orders
        WHERE
          id = $1
          AND status = 'pending'
        FOR UPDATE
      `,
      [orderId],
    );

    if (result.rows.length === 0) {
      await client.query("ROLLBACK");
      return false;
    }

    // Which listings, and how many of each, did this order reserve?
    // ORDER BY listing_id = same lock order as checkout, so no deadlocks.
    const itemsResult = await client.query(
      `--sql
        SELECT
          listing_id,
          quantity
        FROM
          order_items
        WHERE
          order_id = $1
        ORDER BY
          listing_id
      `,
      [orderId],
    );

    // Give the stock back
    for (const item of itemsResult.rows) {
      await client.query(
        `--sql
          UPDATE listings
          SET
            stock = stock + $1
          WHERE
            id = $2
        `,
        [item.quantity, item.listing_id],
      );
    }

    // Mark the order cancelled
    await client.query(
      `--sql
        UPDATE orders
        SET
          status = 'cancelled'
        WHERE
          id = $1
      `,
      [orderId],
    );

    await client.query("COMMIT");
    return true;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
