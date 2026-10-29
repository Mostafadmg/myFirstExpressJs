import { pool } from "../db.js";

export async function requireListingOwner(req, res, next) {
  const listingId = req.params.id;

  const result = await pool.query("SELECT seller_id FROM listings WHERE id = $1", [
    listingId,
  ]);

  if (!result.rows[0]) {
    return res.status(404).json({ message: "Listing not found." });
  }

  if (result.rows[0].seller_id !== req.session.userId) {
    return res.status(403).json({ message: "You do not own this listing." });
  }

  next();
}
