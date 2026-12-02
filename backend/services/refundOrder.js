import { stripe } from "../stripe.js";
import { markOrderRefunded } from "./markOrderRefunded.js";

// Full refund of one paid order:
// 1. STRIPE half: find the payment behind the checkout session and refund it
//    (the idempotency key means a double click refunds only once).
// 2. DATABASE half: stock back + status 'refunded' (markOrderRefunded).
// If step 2 fails, Stripe's charge.refunded webhook runs step 2 again.
export async function refundOrder(orderId, sessionId) {
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  const paymentIntentId = session.payment_intent;

  await stripe.refunds.create(
    { payment_intent: paymentIntentId },
    { idempotencyKey: `refund-order-${orderId}` },
  );

  await markOrderRefunded(orderId);
}
