import { pool } from "../db.js";

// DATABASE half of a refund: puts the stock back and sets the order 'refunded',
// in one transaction. Only changes an order that is still 'paid', so calling it
// twice (button + charge.refunded webhook) is harmless: the second call does nothing.
// Returns true if it changed the order, false if there was nothing to do.
export async function markOrderRefunded(orderId) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Lock the order, only if it is still 'paid'
    const result = await client.query(
      `--sql
        SELECT
          id
        FROM
          orders
        WHERE
          id = $1
          AND status = 'paid'
        FOR UPDATE
      `,
      [orderId],
    );

    if (result.rows.length === 0) {
      await client.query("ROLLBACK");
      return false;
    }

    // What did this order buy?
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

    // Put it back on the shelf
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

    await client.query(
      `--sql
        UPDATE orders
        SET
          status = 'refunded'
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
