import { pool } from "../db.js";

// Authentication gate. Runs on every protected route.
//
// It does NOT trust the session alone: a session cookie can outlive the
// account's state (banned, deleted, role changed). So each request re-reads
// the user row. That one small indexed lookup is what makes a ban take
// effect on the very next request instead of waiting for the cookie to expire.
export async function requireAuth(req, res, next) {
  const userId = req.session.userId;

  if (!userId) {
    return res.status(401).json({ message: "You must be logged in" });
  }

  const result = await pool.query(
    `--sql
      SELECT
        id,
        role,
        is_banned AS "isBanned"
      FROM
        users
      WHERE
        id = $1
    `,
    [userId],
  );

  const user = result.rows[0];

  // The account no longer exists (deleted) -> the session is stale.
  if (!user) {
    return req.session.destroy(() => {
      res.clearCookie("connect.sid");
      return res.status(401).json({ message: "You must be logged in" });
    });
  }

  // Banned while logged in -> kill the session so the cookie is useless.
  if (user.isBanned) {
    return req.session.destroy(() => {
      res.clearCookie("connect.sid");
      return res.status(403).json({ message: "This account has been banned." });
    });
  }

  // Later middleware/handlers can use this instead of querying again.
  req.currentUser = { id: user.id, role: user.role };

  return next();
}
