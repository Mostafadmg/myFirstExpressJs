import { pool } from "../db.js";

// POST /api/listings/:id/reviews   body: { rating, comment }
export async function createReview(req, res) {
  const listingResult = await pool.query("SELECT seller_id FROM listings WHERE id = $1", [
    req.params.id,
  ]);

  // Sellers cannot inflate their own rating.
  if (listingResult.rows[0].seller_id === req.currentUser.id) {
    return res.status(403).json({ message: "You cannot review your own listing." });
  }

  try {
    const result = await pool.query(
      `--sql
        INSERT INTO
          reviews (listing_id, user_id, rating, body)
        VALUES
          ($1, $2, $3, $4)
        RETURNING
          id,
          user_id AS "userId",
          rating,
          body AS comment
      `,
      [req.params.id, req.currentUser.id, req.body.rating, req.body.comment],
    );

    const author = await pool.query("SELECT name FROM users WHERE id = $1", [
      req.currentUser.id,
    ]);

    return res.status(201).json({ ...result.rows[0], authorName: author.rows[0].name });
  } catch (error) {
    // 23505 = unique_violation on UNIQUE (listing_id, user_id).
    // The database is the source of truth: two simultaneous requests cannot
    // both pass a "has this user reviewed?" check, but only one can INSERT.
    if (error.code === "23505") {
      return res.status(409).json({ message: "You have already reviewed this listing." });
    }
    throw error;
  }
}

// DELETE /api/reviews/:id   (author or admin)
export async function deleteReview(req, res) {
  const found = await pool.query("SELECT user_id FROM reviews WHERE id = $1", [req.params.id]);

  if (!found.rows[0]) {
    return res.status(404).json({ message: "Review not found." });
  }

  const isAuthor = found.rows[0].user_id === req.currentUser.id;
  const isAdmin = req.currentUser.role === "admin";

  if (!isAuthor && !isAdmin) {
    return res.status(403).json({ message: "You can only delete your own reviews." });
  }

  await pool.query("DELETE FROM reviews WHERE id = $1", [req.params.id]);
  return res.json({ id: Number(req.params.id) });
}
