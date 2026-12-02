import { stripe } from "../stripe.js";

export async function expireCheckoutSession(sessionId) {
  await stripe.checkout.sessions.expire(sessionId);
}
