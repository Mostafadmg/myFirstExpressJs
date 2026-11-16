import { pool } from "../db.js";

export async function getCartItems(req, res) {
  const userId = req.currentUser.id;

  const sql = `--sql
    SELECT
      cart_items.listing_id AS "listingId",
      cart_items.quantity AS "quantity",
      listings.price AS "price",
      listings.title AS "title",
      listings.stock AS "stock"
    FROM
      cart_items
      JOIN listings ON cart_items.listing_id = listings.id
    WHERE
      cart_items.user_id = $1
  `;

  const result = await pool.query(sql, [userId]);

  const items = result.rows;

  const total = items.reduce((accumulator, currentVal) => {
    return accumulator + currentVal.quantity * currentVal.price;
  }, 0);

  return res.json({ total, items });
}

export async function addToCart(req, res) {
  const { quantity, listingId } = req.body;
  const userId = req.currentUser.id;

  const listingIdResult = await pool.query(
    `--sql
      SELECT
        id,
        seller_id,
        type,
        stock
      FROM
        listings
      WHERE
        id = $1
    `,
    [listingId],
  );

  if (listingIdResult.rows.length === 0) {
    return res.status(409).json({ message: "listing does not exist" });
  }

  const listing = listingIdResult.rows[0];

  if (listing.stock < quantity) {
    return res.status(409).json({
      message: `Only ${listing.stock} available.`,
    });
  }

  if (listing.seller_id === userId) {
    return res
      .status(403)
      .json({ message: "You cannot add your own listing to your cart." });
  }

  const sql = `--sql
    INSERT INTO
      cart_items (user_id, listing_id, quantity)
    VALUES
      ($1, $2, $3)
    ON CONFLICT (user_id, listing_id) DO UPDATE
    SET
      quantity = cart_items.quantity + EXCLUDED.quantity
    RETURNING
      listing_id AS "listingId",
      quantity
  `;

  try {
    const result = await pool.query(sql, [userId, listingId, quantity]);
    return res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === "23514") {
      return res
        .status(400)
        .json({ message: "You can have at most 99 of one item in your cart." });
    }
    throw err;
  }
}

export async function updateCartItem(req, res) {
  const userId = req.currentUser.id;
  const quantity = req.body.quantity;
  const listingId = Number(req.params.listingId);

  const result = await pool.query(
    `--sql
      UPDATE cart_items
      SET
        quantity = $1
      WHERE
        user_id = $2
        AND listing_id = $3
      RETURNING
        listing_id AS "listingId",
        quantity
    `,
    [quantity, userId, listingId],
  );

  if (result.rows.length === 0) {
    return res.status(404).json({ message: "item could not be found to update" });
  }

  return res.json(result.rows[0]);
}

export async function deleteItemFromCart(req, res) {
  const userId = req.currentUser.id;
  const listingId = Number(req.params.listingId);

  await pool.query(
    `--sql
      DELETE FROM cart_items
      WHERE
        user_id = $1
        AND listing_id = $2
    `,
    [userId, listingId],
  );

  // Idempotent: deleting something already gone is not an error.
  return res.json({ listingId });
}

export async function clearCart(req, res) {
  const userId = req.currentUser.id;

  // WHERE user_id = $1 is what keeps this to MY cart only.
  await pool.query(
    `--sql
      DELETE FROM cart_items
      WHERE
        user_id = $1
    `,
    [userId],
  );

  return res.json({ total: 0, items: [] });
}
