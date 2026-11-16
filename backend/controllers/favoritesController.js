import { pool } from "../db.js";
import { photoUrl } from "../config.js";

// GET /api/favorites -> same card shape as GET /api/listings
export async function getFavorites(req, res) {
  const result = await pool.query(
    `--sql
      SELECT
        listings.id,
        listings.title,
        listings.price AS "priceInCents",
        listings.type,
        listings.stock,
        categories.name AS category,
        listing_photos.file_path,
        (
          SELECT
            AVG(rating)
          FROM
            reviews
          WHERE
            reviews.listing_id = listings.id
        ) AS "averageRating"
      FROM
        favorites
        JOIN listings ON listings.id = favorites.listing_id
        JOIN categories ON categories.id = listings.category_id
        LEFT JOIN listing_photos ON listing_photos.listing_id = listings.id
        AND listing_photos.sort_order = 0
      WHERE
        favorites.user_id = $1
      ORDER BY
        favorites.created_at DESC
    `,
    [req.currentUser.id],
  );

  return res.json(
    result.rows.map((row) => ({
      id: row.id,
      title: row.title,
      priceInCents: row.priceInCents,
      type: row.type,
      stock: row.stock,
      category: row.category,
      photoUrl: row.file_path ? photoUrl(row.file_path) : null,
      averageRating: row.averageRating === null ? null : Number(row.averageRating),
    })),
  );
}

// POST /api/favorites   body: { listingId }   (idempotent)
export async function addFavorite(req, res) {
  const { listingId } = req.body;

  const listing = await pool.query("SELECT id FROM listings WHERE id = $1", [listingId]);
  if (!listing.rows[0]) {
    return res.status(404).json({ message: "Listing not found." });
  }

  // ON CONFLICT DO NOTHING: saving twice is not an error, it is a no-op.
  const result = await pool.query(
    `--sql
      INSERT INTO
        favorites (user_id, listing_id)
      VALUES
        ($1, $2)
      ON CONFLICT DO NOTHING
    `,
    [req.currentUser.id, listingId],
  );

  return res.status(result.rowCount === 1 ? 201 : 200).json({ listingId });
}

// DELETE /api/favorites/:listingId   (idempotent)
export async function removeFavorite(req, res) {
  await pool.query("DELETE FROM favorites WHERE user_id = $1 AND listing_id = $2", [
    req.currentUser.id,
    req.params.listingId,
  ]);

  return res.json({ listingId: Number(req.params.listingId) });
}
