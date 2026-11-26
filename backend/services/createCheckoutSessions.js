import { stripe } from "../stripe.js";
import { FRONTEND_ORIGIN } from "../config.js";

export async function createCheckoutSession({
  orderId,
  orderItems,
  shippingInCents,
  email,
}) {
  const lineItems = orderItems.map((item) => {
    return {
      price_data: {
        currency: "usd",
        product_data: {
          name: item.title,
        },
        unit_amount: item.price,
      },
      quantity: item.quantity,
    };
  });

  if (shippingInCents > 0) {
    lineItems.push({
      price_data: {
        currency: "usd",
        product_data: {
          name: "Delivery",
        },
        unit_amount: shippingInCents,
      },
      quantity: 1,
    });
  }
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: lineItems,
    expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
    metadata: {
      orderId: String(orderId),
    },
    customer_email: email,
    success_url: `${FRONTEND_ORIGIN}/orders/${orderId}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${FRONTEND_ORIGIN}/cart`,
  });

  console.log(session);

  return session;
}
