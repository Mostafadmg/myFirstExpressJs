import { stripe } from "./stripe.js";

const sessionId = process.argv[2];
if (!sessionId) {
  console.error("Usage: node --env-file=.env _checkSession.mjs cs_test_...");
  process.exit(1);
}

const session = await stripe.checkout.sessions.retrieve(sessionId);

console.log({
  status: session.status,
  payment_status: session.payment_status,
  orderId: session.metadata?.orderId,
  amount_total: session.amount_total,
  customer_email: session.customer_email,
});
