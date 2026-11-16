import { pool } from "../db.js";

// POST /api/listings/:id/comments   body: { text }
export async function createComment(req, res) {
  const result = await pool.query(
    `--sql
      INSERT INTO
        comments (listing_id, user_id, body)
      VALUES
        ($1, $2, $3)
      RETURNING
        id,
        listing_id,
        user_id AS "userId",
        body AS text,
        created_at AS "createdAt"
    `,
    [req.params.id, req.currentUser.id, req.body.text],
  );

  const author = await pool.query("SELECT name FROM users WHERE id = $1", [req.currentUser.id]);

  return res.status(201).json({ ...result.rows[0], authorName: author.rows[0].name });
}

// DELETE /api/comments/:id   (author or admin)
export async function deleteComment(req, res) {
  const found = await pool.query("SELECT user_id FROM comments WHERE id = $1", [req.params.id]);

  if (!found.rows[0]) {
    return res.status(404).json({ message: "Comment not found." });
  }

  const isAuthor = found.rows[0].user_id === req.currentUser.id;
  const isAdmin = req.currentUser.role === "admin";

  if (!isAuthor && !isAdmin) {
    return res.status(403).json({ message: "You can only delete your own comments." });
  }

  await pool.query("DELETE FROM comments WHERE id = $1", [req.params.id]);
  return res.json({ id: Number(req.params.id) });
}
