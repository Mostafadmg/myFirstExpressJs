import { pool } from "../db.js";

export async function markOrderPaid(orderId) {
  const sql = `--sql
    UPDATE orders
    SET
      status = 'paid'
    WHERE
      id = $1
      AND status = 'pending'
    RETURNING
      id AS "orderId",
      status,
      user_id AS "userId"
  `;

  const result = await pool.query(sql, [orderId]);

  return result.rows[0];
}
