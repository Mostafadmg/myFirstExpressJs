import { pool } from "../db.js";

const deliveryFees = {
  standard: 0,
  express: 795,
  collection: 0,
};

export async function checkout(req, res) {
  const { shippingAddress, deliveryMethod, expectedItems } = req.body;
  const userId = req.session.userId;

  const result = await pool.query(
    `--sql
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
    `,
    [userId],
  );

  const orderItems = result.rows;

  if (orderItems.length === 0) {
    return res.status(400).json({ message: "Your basket is empty." });
  }

  for (const item of orderItems) {
    if (item.quantity > item.stock) {
      return res.status(409).json({
        message: `Only ${item.stock} available for ${item.title}. Please update your basket`,
      });
    }
  }

  const subTotalInCents = orderItems.reduce((total, item) => {
    return total + item.price * item.quantity;
  }, 0);

  if (!Object.hasOwn(deliveryFees, deliveryMethod)) {
    return res.status(400).json({ message: "Invalid delivery method" });
  }

  const shippingInCents = deliveryFees[deliveryMethod];
  const totalInCents = subTotalInCents + shippingInCents;
}
