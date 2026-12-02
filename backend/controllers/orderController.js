import { pool } from "../db.js";
import { createCheckoutSession } from "../services/createCheckoutSessions.js";

import { releaseExpiredReservations } from "../services/releaseExpiredReservations.js";
import { cancelPendingOrder } from "../services/cancelPendingOrder.js";

const deliveryFees = {
  standard: 0,
  express: 795,
  collection: 0,
};

export async function checkout(req, res) {
  const { shippingAddress, deliveryMethod } = req.body;

  const userId = req.currentUser.id;
  const emailResults = await pool.query(
    `--sql
      SELECT
        email
      FROM
        users
      WHERE
        id = $1
    `,
    [userId],
  );

  const email = emailResults.rows[0].email;
  // everytime there is a request for transaction first cancel all orders that are expired and update stock!
  await releaseExpiredReservations();

  const client = await pool.connect();

  let orderId;
  let orderItems;
  let shippingInCents;

  try {
    // Start a transaction on our borrowed database connection.
    // Its changes will be saved with COMMIT or undone with ROLLBACK.

    await client.query("BEGIN");

    // Fetch every item in this buyer's basket, with its current listing details.
    // Use client.query() so this query belongs to the same transaction.

    const result = await client.query(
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
        ORDER BY
          listings.id
        FOR UPDATE OF
          listings
      `,
      [userId],
    );

    //list of all the orderItems in the basket for that userId
    orderItems = result.rows;

    // if bsaket is empty send a res back saying so
    if (orderItems.length === 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ message: "Your basket is empty." });
    }

    // go through each item in the order items, loop through them, if the quantity requested is more than what is in stock, send a response, telling them to adjust the quanity.
    for (const item of orderItems) {
      if (item.quantity > item.stock) {
        await client.query("ROLLBACK");
        return res.status(409).json({
          message: `Only ${item.stock} available for ${item.title}. Please update your basket`,
        });
      }
    }

    // then calculate the total amount of the items, by looping through them in cents.
    const subTotalInCents = orderItems.reduce((total, item) => {
      return total + item.price * item.quantity;
    }, 0);

    // then add the delivery cost to the total
    shippingInCents = deliveryFees[deliveryMethod];
    const totalInCents = subTotalInCents + shippingInCents;

    // here we create an order where we add user_id, give it status pending, and total amount, and the address and when this order expires for payment.
    const orderResult = await client.query(
      `--sql
        INSERT INTO
          orders (
            user_id,
            status,
            total_cents,
            shipping_address,
            reservation_expires_at
          )
        VALUES
          (
            $1,
            'pending',
            $2,
            $3,
            NOW() + INTERVAL '35 minutes'
          )
        RETURNING
          id
      `,
      [userId, totalInCents, JSON.stringify(shippingAddress)],
    );

    // then we get back the orderId and total
    orderId = orderResult.rows[0].id;

    // here after creating the order, we need to add this to order_item, so all cart_items need to be send to order item.  so we loop through all cart items, and insert into the order_item table and add the orderId we got from creating the order.
    for (const item of orderItems) {
      await client.query(
        `--sql
          INSERT INTO
            order_items (
              order_id,
              listing_id,
              title,
              quantity,
              unit_price_cents
            )
          VALUES
            ($1, $2, $3, $4, $5)
        `,
        [orderId, item.listingId, item.title, item.quantity, item.price],
      );

      // Reduce available stock to reserve these units for this pending order.
      // If this transaction fails, ROLLBACK undoes the stock reduction too.
      await client.query(
        `--sql
          UPDATE listings
          SET
            stock = stock - $1
          WHERE
            id = $2
        `,
        [item.quantity, item.listingId],
      );
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  // Ask Stripe for a payment page. The order and the stock reservation are
  // already committed, so if Stripe fails we must undo them ourselves.
  let session;
  try {
    session = await createCheckoutSession({
      orderId,
      orderItems,
      shippingInCents,
      email,
    });
  } catch (err) {
    console.error("Stripe checkout session failed:", err.message);
    await cancelPendingOrder(orderId); // stock back, order 'cancelled'
    return res
      .status(502)
      .json({ message: "Payment is unavailable right now. Your basket is unchanged, please try again." });
  }

  await pool.query(
    `--sql
      UPDATE orders
      SET
        stripe_checkout_session_id = $1
      WHERE
        id = $2
    `,
    [session.id, orderId],
  );

  // Stripe gave us a payment page, so the order is real: empty the basket.
  // (Done only now, so a Stripe failure above leaves the basket full.)
  await pool.query(
    `--sql
      DELETE FROM cart_items
      WHERE
        user_id = $1
    `,
    [userId],
  );

  return res.status(201).json({
    orderId,
    checkoutUrl: session.url,
  });
}
