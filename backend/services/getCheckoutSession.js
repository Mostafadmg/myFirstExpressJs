import { stripe } from "../stripe.js";

export async function getCheckoutSession(sessionId) {
  const session = await stripe.checkout.sessions.retrieve(sessionId);

  return {
    status: session.status,
    url: session.url,
  };
}
