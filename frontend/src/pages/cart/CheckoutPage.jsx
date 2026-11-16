import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { checkout } from "../../api/ordersApi.js";
import { getCart } from "../../api/cartApi.js";
import { getListings, getListingById } from "../../api/listingsApi.js";
import { useAuth } from "../../hooks/useAuth.js";
import { formatCurrency } from "../../utils/formatters.js";
import {
  DELIVERY_OPTIONS,
  PAYMENT_SCENARIOS,
  checkoutTotals,
  stockProblems,
  createCheckoutSimulator,
} from "../../utils/checkout.js";
import "./checkout.css";

const STAGES = ["Delivery", "Review", "Payment"];
const blankAddress = (email = "") => ({
  fullName: "",
  email,
  line1: "",
  line2: "",
  city: "",
  postalCode: "",
  country: "GB",
});

function AddressField({
  name,
  label,
  value,
  onChange,
  autoComplete,
  required = true,
  maxLength = 120,
}) {
  return (
    <div className="field">
      <label htmlFor={`checkout-${name}`}>{label}</label>
      <input
        id={`checkout-${name}`}
        value={value}
        onChange={(event) => onChange(name, event.target.value)}
        required={required}
        pattern={required ? ".*\\S.*" : undefined}
        maxLength={maxLength}
        autoComplete={autoComplete}
      />
    </div>
  );
}

export function CheckoutPage() {
  const { currentUser } = useAuth();
  const [mode, setMode] = useState("preview");
  const [stage, setStage] = useState(0);
  const [basket, setBasket] = useState(null);
  const [basketError, setBasketError] = useState("");
  const [sample, setSample] = useState(false);
  const [address, setAddress] = useState(blankAddress);
  const [delivery, setDelivery] = useState("standard");
  const [payment, setPayment] = useState("approved");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [challenge, setChallenge] = useState(null);
  const [attemptKey, setAttemptKey] = useState("");
  const [providerUrl, setProviderUrl] = useState("");
  const attempt = useRef(null);
  const submitting = useRef(false);
  const simulator = useRef(null);
  if (!simulator.current) simulator.current = createCheckoutSimulator();

  useEffect(() => {
    let active = true;
    setBasket(null);
    setBasketError("");
    getCart()
      .then((data) => {
        if (active) setBasket(data);
      })
      .catch((err) => {
        if (active) setBasketError(err.message);
      });
    return () => {
      active = false;
    };
  }, [currentUser?.id]);

  useEffect(() => {
    setAddress(blankAddress(currentUser?.email));
    setStage(0);
    setReceipt(null);
    setProviderUrl("");
    setChallenge(null);
    setSample(false);
    setAttemptKey("");
    attempt.current = null;
    simulator.current = createCheckoutSimulator();
  }, [currentUser?.id]);

  const items = basket?.items || [];
  const totals = checkoutTotals(items, delivery);
  const unavailable = stockProblems(items);
  const selectedDelivery = DELIVERY_OPTIONS.find((option) => option.id === delivery);

  function changeAddress(name, value) {
    setAddress((previous) => ({ ...previous, [name]: value }));
  }
  function editStep(next) {
    setStage(next);
    setError("");
    setConsent(false);
  }
  function changeMode(next) {
    setProviderUrl("");
    setMode(next);
    setError("");
    setReceipt(null);
    setChallenge(null);
    attempt.current = null;
    setAttemptKey("");
    setConsent(false);
    setStage(0);
    if (sample) {
      setSample(false);
      setBasket(null);
      setBasketError("");
      getCart()
        .then(setBasket)
        .catch((err) => setBasketError(err.message));
    }
  }

  async function sampleBasket() {
    setBusy(true);
    setBasketError("");
    try {
      const data = await getListings({ limit: 100, page: 1 });
      const candidates = data.listings
        .filter((item) => item.type === "product")
        .slice(0, 12);
      const details = await Promise.all(
        candidates.map((item) => getListingById(item.id)),
      );
      const products = details.filter(
        (item) => item.stock > 0 && String(item.sellerId) !== String(currentUser.id),
      );
      const lines = products.slice(0, 3).map((item) => ({
        listingId: item.id,
        title: item.title,
        price: item.priceInCents,
        quantity: 1,
        stock: item.stock,
      }));
      if (!lines.length)
        throw new Error(
          "No available sample products. Add a product from the catalogue instead.",
        );
      setBasket({ items: lines });
      setSample(true);
    } catch (err) {
      setBasketError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function finish(result) {
    if (mode === "live") {
      const url = new URL(result.checkoutUrl);
      if (
        url.protocol !== "http:" ||
        !["localhost", "127.0.0.1"].includes(url.hostname) ||
        url.port !== "4243" ||
        !url.pathname.startsWith("/checkout/") ||
        url.username || url.password
      ) throw new Error("The backend must return a local mock-provider checkoutUrl.");
      setProviderUrl(url.href);
      setStage(2);
      window.location.assign(url.href);
      return;
    }
    if (result.status === "requires_action") {
      setChallenge(result);
      return;
    }
    if (!result.id) throw new Error("The checkout API did not return an order ID.");
    setChallenge(null);
    setReceipt(result);
  }

  async function placeOrder(event) {
    event.preventDefault();
    if (submitting.current || !consent) return;
    if (!items.length || unavailable.length) {
      setError("Update unavailable items in your basket before continuing.");
      return;
    }
    const payload = {
      shippingAddress: Object.fromEntries(
        Object.entries(address).map(([key, value]) => [key, value.trim()]),
      ),
      deliveryMethod: delivery,
      ...(mode === "preview" ? { paymentMethodStub: payment } : {}),
      expectedItems: items.map((item) => ({
        listingId: item.listingId,
        quantity: item.quantity,
        unitPriceCents: item.price,
      })),
    };
    const fingerprint = JSON.stringify({ mode, payload });
    if (attempt.current?.fingerprint !== fingerprint)
      attempt.current = { fingerprint, key: crypto.randomUUID() };
    const key = attempt.current.key;
    setAttemptKey(key);
    setError("");
    setBusy(true);
    submitting.current = true;
    try {
      finish(
        mode === "preview"
          ? await simulator.current.submit(payload, key, items)
          : await checkout(payload, key),
      );
    } catch (err) {
      setError(
        err.status === 404 && /Route POST .*not found/i.test(err.message)
          ? "The live checkout endpoint is not implemented yet. Your basket is unchanged. Switch to Preview simulation to explore the flow."
          : err.message,
      );
    } finally {
      setBusy(false);
      submitting.current = false;
    }
  }

  async function verifyPayment() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      finish(await simulator.current.confirm(attemptKey));
    } catch (err) {
      setError(err.message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  if (receipt)
    return (
      <div className="page checkout-receipt">
        <div className="checkout-success-mark" aria-hidden="true">
          ✓
        </div>
        <p className="eyebrow">
          {mode === "preview"
            ? "Simulation complete · no real payment"
            : "Order received"}
        </p>
        <h1>
          {mode === "preview"
            ? "Your practice order is ready."
            : "Thank you for your order."}
        </h1>
        <p className="muted">
          {mode === "preview"
            ? "This receipt lives only in this page. Your real basket, stock and order history are unchanged."
            : "Your order was returned by the checkout API. No real payment provider is connected."}
        </p>
        <div className="card">
          <div className="checkout-summary-title">
            <h2>Order {receipt.id}</h2>
            <span className="badge completed">{receipt.status}</span>
          </div>
          <p>
            Payment reference:{" "}
            <strong>{receipt.paymentReference || "Not supplied"}</strong>
          </p>
          {(receipt.items || items).map((item) => (
            <div className="checkout-money-row" key={item.listingId}>
              <span>
                {item.title} × {item.quantity}
              </span>
              <strong>
                {formatCurrency((item.price ?? item.unitPriceCents) * item.quantity)}
              </strong>
            </div>
          ))}
          <hr />
          <div className="checkout-money-row">
            <span>Delivery</span>
            <span>
              {formatCurrency(receipt.shippingInCents ?? totals.shippingInCents)}
            </span>
          </div>
          <div className="checkout-money-row checkout-grand-total">
            <span>Total</span>
            <strong>{formatCurrency(receipt.totalInCents)}</strong>
          </div>
          <p>
            {address.fullName} · {address.line1}, {address.city}, {address.postalCode}
          </p>
          <p className="muted">
            {selectedDelivery.name} · {selectedDelivery.estimate}. Estimated, not a
            delivery promise.
          </p>
        </div>
        <div className="checkout-actions">
          <Link className="btn secondary" to="/">
            Keep browsing
          </Link>
          {mode === "live" && (
            <Link className="btn" to={`/orders/${receipt.id}`}>
              View order
            </Link>
          )}
          {mode === "preview" && (
            <button
              className="btn"
              onClick={() => {
                setReceipt(null);
                setStage(0);
                setConsent(false);
                setAttemptKey("");
                attempt.current = null;
              }}
            >
              Try another scenario
            </button>
          )}
        </div>
      </div>
    );

  return (
    <div className="page checkout-page">
      <Link className="back-link" to="/cart">
        image.png ← Back to basket
      </Link>
      <div className="checkout-heading">
        <div>
          <p className="eyebrow">A few thoughtful details</p>
          <h1>Make it yours.</h1>
          <p className="muted">Delivery, review, then continue to payment.</p>
        </div>
        <span className="checkout-test-tag">TEST PAYMENTS ONLY</span>
      </div>
      <div className="checkout-mode">
        <div>
          <strong>
            {mode === "preview" ? "Preview simulation" : "Your backend connection"}
          </strong>
          <p>
            {mode === "preview"
              ? "Explore the complete journey. No database orders, stock changes or charges."
              : "Sends real API requests to your Express app. Payments remain simulated."}
          </p>
        </div>
        <div>
          <label htmlFor="checkout-mode">Checkout mode</label>
          <select
            id="checkout-mode"
            value={mode}
            disabled={busy || !!challenge}
            onChange={(e) => changeMode(e.target.value)}
          >
            <option value="preview">Preview simulation</option>
            <option value="live">Connect my backend</option>
          </select>
        </div>
      </div>
      <ol className="checkout-steps" aria-label="Checkout progress">
        {STAGES.map((name, index) => (
          <li key={name} aria-current={stage === index ? "step" : undefined}>
            <button
              type="button"
              disabled={index > stage || busy || !!challenge || (mode === "live" && stage === 2)}
              onClick={() => editStep(index)}
            >
              <span>{index < stage ? "✓" : index + 1}</span>
              {name}
            </button>
          </li>
        ))}
      </ol>
      {basketError && (
        <div className="checkout-alert" role="alert">
          <strong>Could not load your basket</strong>
          <p>{basketError}</p>
        </div>
      )}
      {!basket && !basketError && <p role="status">Loading your basket…</p>}
      {(!basket || !items.length) && (
        <section className="card">
          <h2>Your basket starts here.</h2>
          <p>
            Add a product to continue, or explore with a sample basket in preview mode.
          </p>
          <div className="checkout-actions">
            <Link className="btn secondary" to="/">
              Browse the catalogue
            </Link>
            {mode === "preview" && (
              <button
                type="button"
                className="btn"
                onClick={sampleBasket}
                disabled={busy}
              >
                {busy ? "Loading…" : "Try a sample basket"}
              </button>
            )}
          </div>
        </section>
      )}
      {!!items.length && (
        <div className="checkout-layout">
          <section className="checkout-main">
            <form
              onSubmit={
                stage === 2 || (stage === 1 && mode === "live")
                  ? placeOrder
                  : (event) => {
                      event.preventDefault();
                      setError("");
                      if (stage === 0 || consent) setStage((previous) => previous + 1);
                    }
              }
            >
              <fieldset className="checkout-fieldset" disabled={busy || !!challenge}>
                {stage === 0 && (
                  <div className="card">
                    <p className="eyebrow">01 / Delivery</p>
                    <h2>Where should it go?</h2>
                    <p className="muted">
                      Use fictional details for this learning project. Details stay in
                      memory until you submit to your backend.
                    </p>
                    <div className="checkout-fields">
                      <AddressField
                        name="fullName"
                        label="Full name"
                        value={address.fullName}
                        onChange={changeAddress}
                        autoComplete="name"
                      />
                      <div className="field">
                        <label htmlFor="checkout-email">Email for your receipt</label>
                        <input
                          id="checkout-email"
                          type="email"
                          value={address.email}
                          required
                          maxLength={254}
                          autoComplete="email"
                          onChange={(e) => changeAddress("email", e.target.value)}
                        />
                      </div>
                    </div>
                    <AddressField
                      name="line1"
                      label="Address line 1"
                      value={address.line1}
                      onChange={changeAddress}
                      autoComplete="address-line1"
                    />
                    <AddressField
                      name="line2"
                      label="Address line 2 (optional)"
                      value={address.line2}
                      onChange={changeAddress}
                      required={false}
                      autoComplete="address-line2"
                    />
                    <div className="checkout-fields">
                      <AddressField
                        name="city"
                        label="City"
                        value={address.city}
                        onChange={changeAddress}
                        autoComplete="address-level2"
                      />
                      <AddressField
                        name="postalCode"
                        label="Postal / ZIP code"
                        value={address.postalCode}
                        onChange={changeAddress}
                        autoComplete="postal-code"
                        maxLength={16}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="checkout-country">Country</label>
                      <select
                        id="checkout-country"
                        value={address.country}
                        onChange={(e) => changeAddress("country", e.target.value)}
                        autoComplete="country"
                      >
                        <option value="GB">United Kingdom</option>
                        <option value="US">United States</option>
                        <option value="CA">Canada</option>
                      </select>
                    </div>
                    <fieldset className="checkout-options">
                      <legend>Delivery method</legend>
                      {DELIVERY_OPTIONS.map((option) => (
                        <label
                          key={option.id}
                          className={`checkout-option ${delivery === option.id ? "selected" : ""}`}
                        >
                          <input
                            type="radio"
                            name="deliveryMethod"
                            value={option.id}
                            checked={delivery === option.id}
                            onChange={() => setDelivery(option.id)}
                          />
                          <span>
                            <strong>{option.name}</strong>
                            <small>{option.estimate}</small>
                          </span>
                          <strong>
                            {option.fee ? formatCurrency(option.fee) : "Free"}
                          </strong>
                        </label>
                      ))}
                    </fieldset>
                  </div>
                )}
                {stage === 2 && mode === "preview" && (
                  <div className="card">
                    <p className="eyebrow">03 / Payment</p>
                    <h2>A safe place to practise.</h2>
                    <p className="muted">
                      Choose a fictional payment outcome. No card number, security code or
                      real money is collected.
                    </p>
                    <fieldset className="checkout-options">
                      <legend>Test payment method</legend>
                      {PAYMENT_SCENARIOS.map((option) => (
                        <label
                          key={option.id}
                          className={`checkout-option ${payment === option.id ? "selected" : ""}`}
                        >
                          <input
                            type="radio"
                            name="payment"
                            checked={payment === option.id}
                            onChange={() => setPayment(option.id)}
                          />
                          <span>
                            <strong>{option.name}</strong>
                            <small>{option.description}</small>
                          </span>
                        </label>
                      ))}
                    </fieldset>
                    <p className="checkout-small-note">
                      This preview runs only in your browser. Connected mode opens the
                      separate mock payment provider instead. No real charges are made.
                    </p>
                  </div>
                )}
                {stage === 2 && mode === "live" && (
                  <div className="card">
                    <p className="eyebrow">03 / Payment</p>
                    <h2>Continue on the mock payment page.</h2>
                    <p>Your backend returned a checkout link. Payment is not confirmed
                      here: your backend must verify the provider webhook.</p>
                    <a className="btn" href={providerUrl}>Open payment page</a>
                  </div>
                )}
                {stage === 1 && (
                  <div className="card">
                    <p className="eyebrow">02 / Review</p>
                    <h2>One last look.</h2>
                    <div className="checkout-review-section">
                      <div>
                        <h3>Deliver to</h3>
                        <p>
                          {address.fullName}
                          <br />
                          {address.line1}
                          {address.line2 && (
                            <>
                              <br />
                              {address.line2}
                            </>
                          )}
                          <br />
                          {address.city}, {address.postalCode}
                          <br />
                          {address.country}
                          <br />
                          {address.email}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn link"
                        onClick={() => editStep(0)}
                      >
                        Edit
                      </button>
                    </div>
                    <div className="checkout-review-section">
                      <div>
                        <h3>{selectedDelivery.name}</h3>
                        <p>{selectedDelivery.estimate}</p>
                      </div>
                      <strong>{formatCurrency(totals.shippingInCents)}</strong>
                    </div>
                    <div className="checkout-review-section">
                      <div>
                        <h3>Payment comes next</h3>
                        <p>{mode === "preview"
                          ? "Choose a simulated payment outcome after reviewing your order."
                          : "Continue to ask your backend to create a pending order and open the mock provider. Payment is confirmed by a verified webhook, not this page."}</p>
                      </div>
                    </div>
                    <label className="checkout-consent">
                      <input
                        type="checkbox"
                        checked={consent}
                        required
                        onChange={(e) => setConsent(e.target.checked)}
                      />
                      <span>
                        I have reviewed my items, delivery details and total. I understand
                        this is a test checkout with no real payment.
                      </span>
                    </label>
                  </div>
                )}
                {!(stage === 2 && mode === "live") && <div className="checkout-actions">
                  {stage > 0 && (
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => editStep(stage - 1)}
                    >
                      Back
                    </button>
                  )}
                  <button
                    type="submit"
                    className="btn"
                    disabled={
                      !items.length || !!unavailable.length || (stage > 0 && !consent)
                    }
                  >
                    {busy
                      ? "Processing…"
                      : stage < 2
                        ? `Continue to ${STAGES[stage + 1].toLowerCase()}`
                        : error && attemptKey
                          ? "Retry payment"
                          : `Pay in simulation · ${formatCurrency(totals.totalInCents)}`}
                  </button>
                </div>}
              </fieldset>
            </form>
            {busy && (
              <p role="status" className="checkout-processing">
                {challenge
                  ? "Confirming verification…"
                  : "Processing your request. Please keep this page open…"}
              </p>
            )}
            {error && (
              <div className="checkout-alert" role="alert">
                <strong>Payment could not be completed</strong>
                <p>{error}</p>
                {mode === "live" && (
                  <p>
                    Do not assume a timeout means failure. Retry unchanged details with
                    the same attempt key.
                  </p>
                )}
              </div>
            )}
            {challenge && (
              <section className="card checkout-bank" aria-labelledby="bank-heading">
                <p className="eyebrow">Simulated bank verification</p>
                <h2 id="bank-heading">Approve this test payment?</h2>
                <p>
                  {formatCurrency(totals.totalInCents)} to Marketspace. No bank or payment
                  provider is contacted.
                </p>
                <div className="checkout-actions">
                  <button
                    className="btn secondary"
                    disabled={busy}
                    onClick={() => {
                      setChallenge(null);
                      setError(
                        "Verification cancelled. No approved payment has been reported. Choose a payment method to continue.",
                      );
                      setStage(2);
                      attempt.current = null;
                      setAttemptKey("");
                    }}
                  >
                    Cancel verification
                  </button>
                  <button className="btn" disabled={busy} onClick={verifyPayment}>
                    Approve test payment
                  </button>
                </div>
              </section>
            )}
          </section>
          <aside className="card checkout-summary">
            <div className="checkout-summary-title">
              <h2>Your order</h2>
              <span>{items.reduce((sum, item) => sum + item.quantity, 0)} items</span>
            </div>
            {sample && (
              <p className="checkout-small-note">
                Sample preview basket · your real cart is unchanged
              </p>
            )}
            {items.map((item) => (
              <div className="checkout-summary-item" key={item.listingId}>
                <div>
                  <Link to={`/listings/${item.listingId}`}>
                    <strong>{item.title}</strong>
                  </Link>
                  <small>
                    Qty {item.quantity} · {formatCurrency(item.price)} each
                  </small>
                  <small
                    className={
                      item.stock < item.quantity || item.stock == null
                        ? "checkout-stock-warning"
                        : ""
                    }
                  >
                    {item.stock == null
                      ? "Service: use booking instead"
                      : item.stock === 0
                        ? "Out of stock"
                        : item.stock <= 2
                          ? `Only ${item.stock} left`
                          : "In stock"}
                  </small>
                </div>
                <strong>{formatCurrency(item.price * item.quantity)}</strong>
              </div>
            ))}
            <hr />
            <div className="checkout-money-row">
              <span>Items subtotal</span>
              <span>{formatCurrency(totals.subtotalInCents)}</span>
            </div>
            <div className="checkout-money-row">
              <span>Delivery</span>
              <span>
                {totals.shippingInCents ? formatCurrency(totals.shippingInCents) : "Free"}
              </span>
            </div>
            <div className="checkout-money-row checkout-grand-total">
              <span>Total (USD)</span>
              <strong>{formatCurrency(totals.totalInCents)}</strong>
            </div>
            <p className="checkout-small-note">
              No additional tax is calculated in this training store. Live prices, stock
              and totals must be checked by your backend.
            </p>
            {!!unavailable.length && (
              <p className="checkout-stock-warning" role="alert">
                Some items cannot be checked out.{" "}
                <Link to="/cart">Update your basket</Link>.
              </p>
            )}
            {attemptKey && (
              <details className="checkout-attempt">
                <summary>Payment attempt</summary>
                <code>{attemptKey}</code>
                <p>
                  Unchanged retries reuse this key. Edited details create a new attempt.
                </p>
              </details>
            )}
            <Link className="checkout-edit-cart" to="/cart">
              Edit basket
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}
