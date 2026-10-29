import { pool } from "../db.js";

export async function requireAdmin(req, res, next) {
  const result = await pool.query("SELECT role FROM users WHERE id = $1", [
    req.session.userId,
  ]);

  const user = result.rows[0];

  if (!user) {
    return res.status(401).json({
      message: "You are not logged in ",
    });
  }

  if (user.role !== "admin") {
    return res.status(403).json({
      message: "Admin access required",
    });
  }

  next();
}
