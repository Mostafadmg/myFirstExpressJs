// UI estimates + browser-only simulator. Never writes orders or real inventory.
export const DELIVERY_OPTIONS = [
  {
    id: "standard",
    name: "Standard delivery",
    estimate: "3–5 business days",
    fee: 0,
  },
  {
    id: "express",
    name: "Express delivery",
    estimate: "1–2 business days",
    fee: 795,
  },
  {
    id: "collection",
    name: "Collect from the maker",
    estimate: "Arrange collection after ordering",
    fee: 0,
  },
];
export const PAYMENT_SCENARIOS = [
  {
    id: "approved",
    name: "Approved",
    description: "Test card •••• 4242 · payment succeeds",
  },
  {
    id: "declined",
    name: "Declined",
    description: "Test card •••• 0002 · try another payment method",
  },
  {
    id: "verification",
    name: "Verification required",
    description: "Test card •••• 3155 · simulated bank approval",
  },
  {
    id: "timeout",
    name: "Response lost",
    description: "Payment succeeds, response is lost. Retry the same attempt.",
  },
];
export function checkoutTotals(items, deliveryId) {
  const subtotalInCents = items.reduce(
    (total, item) => total + item.price * item.quantity,
    0,
  );
  const shippingInCents =
    DELIVERY_OPTIONS.find((option) => option.id === deliveryId)?.fee ?? 0;
  return {
    subtotalInCents,
    shippingInCents,
    totalInCents: subtotalInCents + shippingInCents,
  };
}
export function stockProblems(items) {
  return items.filter(
    (item) => item.stock == null || item.stock < item.quantity,
  );
}
// One instance per checkout page. Real idempotency belongs in PostgreSQL.
export function createCheckoutSimulator() {
  const attempts = new Map();
  async function submit(payload, key, items) {
    await new Promise((resolve) => setTimeout(resolve, 750));
    const fingerprint = JSON.stringify(payload);
    const previous = attempts.get(key);
    if (previous && previous.fingerprint !== fingerprint)
      throw new Error(
        "Attempt key was reused with different details. Start a new attempt.",
      );
    if (previous) return previous.result;
    if (!items.length) throw new Error("Your basket is empty.");
    if (stockProblems(items).length)
      throw new Error(
        "Some items are unavailable. Update your basket before paying.",
      );
    if (payload.paymentMethodStub === "declined")
      throw new Error(
        "The test payment was declined. No order was created. Choose another test card.",
      );
    const receipt = {
      id: `DEMO-${key.slice(0, 8).toUpperCase()}`,
      status: "paid",
      createdAt: new Date().toISOString(),
      paymentReference: `SIM-${key.slice(-8).toUpperCase()}`,
      ...checkoutTotals(items, payload.deliveryMethod),
      shippingAddress: payload.shippingAddress,
      deliveryMethod: payload.deliveryMethod,
      items: items.map((item) => ({ ...item })),
    };
    const result =
      payload.paymentMethodStub === "verification"
        ? { status: "requires_action", attemptId: key }
        : receipt;
    attempts.set(key, { fingerprint, result, receipt });
    if (payload.paymentMethodStub === "timeout")
      throw new Error(
        "The simulated response was lost after payment. Press Retry payment without editing details: the same key recovers the existing receipt.",
      );
    return result;
  }
  async function confirm(key) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    const attempt = attempts.get(key);
    if (!attempt)
      throw new Error("This verification has expired. Start again.");
    attempt.result = attempt.receipt;
    return attempt.receipt;
  }
  return { submit, confirm };
}
