import test from "node:test";
import assert from "node:assert/strict";
import {
  checkoutTotals,
  stockProblems,
  createCheckoutSimulator,
} from "./checkout.js";

const items = [
  { listingId: 15, title: "Demo throw", price: 6800, quantity: 2, stock: 2 },
];
const payload = (paymentMethodStub = "approved") => ({
  shippingAddress: { fullName: "Demo Buyer", line1: "12 Example Road" },
  deliveryMethod: "express",
  paymentMethodStub,
  expectedItems: [{ listingId: 15, quantity: 2, unitPriceCents: 6800 }],
});

test("integer totals include the selected delivery fee", () => {
  assert.deepEqual(checkoutTotals(items, "express"), {
    subtotalInCents: 13600,
    shippingInCents: 795,
    totalInCents: 14395,
  });
  assert.equal(checkoutTotals(items, "collection").totalInCents, 13600);
});
test("stock checks reject services, sold out and over-stock quantities", () => {
  assert.equal(stockProblems(items).length, 0);
  assert.equal(
    stockProblems([
      { stock: null, quantity: 1 },
      { stock: 0, quantity: 1 },
      { stock: 1, quantity: 2 },
    ]).length,
    3,
  );
});
test("same-key replay returns one receipt and rejects different details", async () => {
  const simulator = createCheckoutSimulator();
  const first = await simulator.submit(payload(), "key-one", items);
  const replay = await simulator.submit(payload(), "key-one", items);
  assert.deepEqual(first, replay);
  assert.equal(first.totalInCents, 14395);
  assert.equal(items[0].stock, 2);
  await assert.rejects(
    simulator.submit(
      { ...payload(), deliveryMethod: "standard" },
      "key-one",
      items,
    ),
    /different details/,
  );
});
test("decline creates no successful receipt; another method can succeed", async () => {
  const simulator = createCheckoutSimulator();
  await assert.rejects(
    simulator.submit(payload("declined"), "declined-key", items),
    /declined/,
  );
  assert.equal(
    (await simulator.submit(payload(), "approved-key", items)).status,
    "paid",
  );
});
test("lost response retry recovers the saved receipt", async () => {
  const simulator = createCheckoutSimulator();
  await assert.rejects(
    simulator.submit(payload("timeout"), "timeout-key", items),
    /response was lost/,
  );
  const recovered = await simulator.submit(
    payload("timeout"),
    "timeout-key",
    items,
  );
  assert.equal(recovered.status, "paid");
  assert.deepEqual(
    await simulator.submit(payload("timeout"), "timeout-key", items),
    recovered,
  );
});
test("verification waits for approval and confirmation is replayable", async () => {
  const simulator = createCheckoutSimulator();
  assert.deepEqual(
    await simulator.submit(payload("verification"), "verify-key", items),
    { status: "requires_action", attemptId: "verify-key" },
  );
  const receipt = await simulator.confirm("verify-key");
  assert.equal(receipt.status, "paid");
  assert.deepEqual(await simulator.confirm("verify-key"), receipt);
  await assert.rejects(simulator.confirm("unknown"), /expired/);
});
test("invalid stock or empty baskets never produce a receipt", async () => {
  const simulator = createCheckoutSimulator();
  await assert.rejects(simulator.submit(payload(), "empty", []), /empty/);
  await assert.rejects(
    simulator.submit(payload(), "no-stock", [{ ...items[0], stock: 1 }]),
    /unavailable/,
  );
});
