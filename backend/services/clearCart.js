import { pool } from "../db.js";

export async function clearCart(userId) {
  const sql = `--sql
    DELETE FROM cart_items
    WHERE
      user_id = $1
  `;

  const result = await pool.query(sql, [userId]);

  return result.rowCount;
}
