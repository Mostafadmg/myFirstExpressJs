import { stripe } from "../stripe.js";
import { markOrderPaid } from "../services/markOrderPaid.js";
import { cancelPendingOrder } from "../services/cancelPendingOrder.js";
import { markOrderRefunded } from "../services/markOrderRefunded.js";

export async function handleStripeWebhook(req, res) {
  // 1. Prove the request really came from Stripe.
  //    Failure here = bad/forged request -> 400 (Stripe should NOT retry).
  let event;
  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      req.headers["stripe-signature"],
      process.env.STRIPE_WEBHOOK_SECRET,
    );
  } catch (err) {
    console.error("webhook signature failed:", err.message);
    return res.status(400).json({ message: "Invalid signature." });
  }

  // 2. Act on the event.
  //    Failure here = our problem (e.g. database down) -> 500 so Stripe retries.
  try {
    switch (event.type) {
      case "checkout.session.completed": {
        // Basket was already emptied at checkout, so only mark the order paid.
        // (markOrderPaid only changes 'pending' orders, so duplicates are harmless.)
        await markOrderPaid(event.data.object.metadata.orderId);
        break;
      }

      case "checkout.session.expired": {
        // Customer never paid: cancel the order and give the stock back.
        // (cancelPendingOrder does nothing if it's already paid/cancelled.)
        await cancelPendingOrder(event.data.object.metadata.orderId);
        break;
      }

      case "charge.refunded": {
        // Money went back to the card. Make sure the database agrees
        // (safety net if markOrderRefunded failed after the Stripe refund).
        // A Charge has no orderId, so find the checkout session that created
        // this payment and read the orderId from its metadata.
        const charge = event.data.object;
        const sessions = await stripe.checkout.sessions.list({
          payment_intent: charge.payment_intent,
          limit: 1,
        });
        const orderId = sessions.data[0]?.metadata?.orderId;

        // Only a FULL refund cancels the order; ignore payments that aren't ours.
        if (orderId && charge.refunded) {
          await markOrderRefunded(orderId); // does nothing if already 'refunded'
        }
        break;
      }
    }

    return res.json({ received: true });
  } catch (err) {
    console.error(`webhook ${event.type} failed:`, err.message);
    return res.status(500).json({ message: "Webhook handling failed." });
  }
}
