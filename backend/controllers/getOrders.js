import { pool } from "../db.js";
import { photoUrl } from "../config.js";
import { getCheckoutSession } from "../services/getCheckoutSession.js";
import { cancelPendingOrder } from "../services/cancelPendingOrder.js";
import { releaseExpiredReservations } from "../services/releaseExpiredReservations.js";
import { expireCheckoutSession } from "../services/expireCheckoutSession.js";
import { refundOrder } from "../services/refundOrder.js";

// shipping_address is stored as JSON text (TEXT column), so turn it back
// into an object before sending it. Older rows may hold plain text.
function parseAddress(text) {
  try {
    return JSON.parse(text);
  } catch {
    return { line1: text };
  }
}

export async function getOrders(req, res) {
  const userId = req.currentUser.id;

  const orderSQL = `
--sql
    SELECT
      id,
      status,
      total_cents AS "totalInCents",
      created_At AS "createdAt",
      shipping_address AS "shippingAddress",
      reservation_expires_at AS "reservationExpiresAt"
    FROM
      orders
    WHERE
      user_id = $1
    ORDER BY
      created_at DESC
  `;

  try {
    // Safety net: cancel any pending order whose 35-minute hold has passed,
    // in case Stripe's "expired" webhook was missed, so the list is accurate.
    await releaseExpiredReservations();

    const result = await pool.query(orderSQL, [userId]);
    const orders = result.rows.map((row) => ({
      ...row,
      shippingAddress: parseAddress(row.shippingAddress),
    }));
    return res.json({ orders });
  } catch (err) {
    console.error("getOrders failed:", err.message);
    return res.status(500).json({ message: "Could not load orders." });
  }
}

export async function getOrderItems(req, res) {
  const userId = req.currentUser.id;
  const orderId = Number(req.params.orderId);

  const orderSQL = `
--sql
    SELECT
      id,
      status,
      total_cents AS "totalInCents",
      created_At AS "createdAt",
      shipping_address AS "shippingAddress",
      reservation_expires_at AS "reservationExpiresAt"
    FROM
      orders
    WHERE
      id = $1
      AND user_id = $2
  `;

  const itemsSQL = `--sql
    SELECT
      order_items.listing_id AS "listingId",
      title,
      quantity,
      unit_price_cents AS "price",
      listing_photos.file_path AS "filePath"
    FROM
      order_items
      LEFT JOIN listing_photos ON listing_photos.listing_id = order_items.listing_id
      AND listing_photos.sort_order = 0
    WHERE
      order_items.order_id = $1
  `;

  if (!Number.isInteger(orderId) || orderId < 1) {
    return res.status(404).json({ message: "Order not found" });
  }

  try {
    const orderResults = await pool.query(orderSQL, [orderId, userId]);

    if (orderResults.rows.length === 0) {
      return res.status(404).json({ message: "Order not found" });
    }

    const row = orderResults.rows[0];
    const order = { ...row, shippingAddress: parseAddress(row.shippingAddress) };

    const itemResults = await pool.query(itemsSQL, [orderId]);

    const items = itemResults.rows.map(({ filePath, ...item }) => ({
      ...item,
      photoUrl: filePath ? photoUrl(filePath) : null,
    }));

    return res.json({ ...order, items });
  } catch (err) {
    console.error("getOrderItems failed:", err.message);
    return res.status(500).json({ message: "Could not load this order." });
  }
}

export async function payForOrder(req, res) {
  const userId = req.currentUser.id;
  const orderId = Number(req.params.orderId);

  if (!Number.isInteger(orderId) || orderId < 1) {
    return res.status(404).json({ message: "Order not found" });
  }

  const sql = `--sql
    SELECT
      status,
      stripe_checkout_session_id AS "sessionId"
    FROM
      orders
    WHERE
      id = $1
      AND user_id = $2
  `;

  try {
    const result = await pool.query(sql, [orderId, userId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Order not found" });
    }

    const order = result.rows[0];

    if (order.status !== "pending") {
      return res.status(409).json({ message: `This order is already ${order.status}.` });
    }

    // Pending but no Stripe session (Stripe failed after the order was saved):
    // it can never be paid, so cancel it and give the stock back.
    if (!order.sessionId) {
      await cancelPendingOrder(orderId);
      return res
        .status(410)
        .json({ message: "This order could not be paid and has been cancelled." });
    }

    const session = await getCheckoutSession(order.sessionId);

    if (session.status === "open") {
      return res.json({ checkoutUrl: session.url });
    }

    if (session.status === "complete") {
      return res
        .status(409)
        .json({ message: "Payment received, confirming your order." });
    }

    // Stripe says expired: don't wait for the webhook, cancel now.
    await cancelPendingOrder(orderId);
    return res
      .status(410)
      .json({ message: "This payment link expired, so the order has been cancelled." });
  } catch (err) {
    console.error("payForOrder failed:", err.message);
    return res.status(500).json({ message: "Could not start payment." });
  }
}

export async function cancelOrder(req, res) {
  const userId = req.currentUser.id;
  const orderId = Number(req.params.orderId);

  if (!Number.isInteger(orderId) || orderId < 1) {
    return res.status(404).json({ message: "Order not found" });
  }

  const sql = `--sql
    SELECT
      status,
      stripe_checkout_session_id AS "sessionId",
      created_at AS "createdAt"
    FROM
      orders
    WHERE
      id = $1
      AND user_id = $2
  `;

  try {
    const result = await pool.query(sql, [orderId, userId]);

    if (result.rowCount === 0) {
      return res.status(404).json({ message: "Order not found" });
    }

    const order = result.rows[0];
    const ageInDays = (Date.now() - new Date(order.createdAt)) / (1000 * 60 * 60 * 24);

    if (order.status === "pending") {
      if (order.sessionId) {
        const session = await getCheckoutSession(order.sessionId);

        if (session.status === "complete") {
          return res
            .status(409)
            .json({ message: "Payment received, confirming your order." });
        }

        if (session.status === "open") {
          await expireCheckoutSession(order.sessionId);
        }
      }

      await cancelPendingOrder(orderId);
      return res.json({ message: "Order cancelled.", status: "cancelled" });
    }

    if (order.status === "paid" && ageInDays < 7) {
      await refundOrder(orderId, order.sessionId);

      return res.json({ message: "Order cancelled and refunded.", status: "refunded" });
    }

    if (order.status === "paid") {
      return res
        .status(409)
        .json({ message: "Orders can only be cancelled within 7 days." });
    }

    return res.status(409).json({ message: `This order is already ${order.status}.` });
  } catch (err) {
    console.error("cancelOrder failed:", err.message);
    return res.status(500).json({ message: "Could not cancel this order." });
  }
}
