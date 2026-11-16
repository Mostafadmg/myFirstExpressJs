const app = document.getElementById("app");
const DEMO_KEY = "sk_test_mock_marketspace";
const money = (cents, currency = "usd") =>
  new Intl.NumberFormat("en", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(cents / 100);
const scenarios = {
  approved: "Approved · test card ending 4242",
  declined: "Card declined · ending 0002",
  insufficient_funds: "Insufficient funds · ending 9995",
  verification: "Verification required · ending 3155",
  async_success: "Delayed payment · succeeds after 3 seconds",
  async_failure: "Delayed payment · fails after 3 seconds",
  lost_response: "Approved, but lose the browser response",
  expired: "Expire the checkout without payment",
};
function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  if (className) element.className = className;
  return element;
}
function showError(error) {
  const target = document.getElementById("global-error");
  target.textContent = error.message;
  target.hidden = false;
}
async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
    signal: AbortSignal.timeout(6000),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error?.message || "Request failed.");
  return body;
}
function fillScenarios(select) {
  for (const [value, title] of Object.entries(scenarios)) {
    const option = node("option", title);
    option.value = value;
    select.append(option);
  }
}

async function dashboard() {
  app.innerHTML = `
    <p class="eyebrow">Your own payment sandbox</p><h1>Learn the real journey.<br>Keep the money imaginary.</h1>
    <p class="muted">Create a provider session, open its hosted checkout, then watch signed events reach your backend. This demo does not create a Marketspace order.</p>
    <p id="global-error" class="error" role="alert" hidden></p>
    <div class="layout"><section class="card"><h2>Create a test checkout</h2>
      <form id="create-form">
        <label for="api-key">Local mock API key (not a Stripe key)</label><input id="api-key" type="password" autocomplete="off" value="sk_test_mock_marketspace" required>
        <div class="fields"><div><label for="order-id">Your order reference</label><input id="order-id" value="practice-order-1" required maxlength="100"></div><div><label for="currency">Currency</label><select id="currency"><option value="usd">USD</option><option value="gbp">GBP</option><option value="eur">EUR</option></select></div>
        <div class="wide"><label for="product">Product name</label><input id="product" value="Practice headphones" required maxlength="160"></div>
        <div><label for="price">Price per item</label><input id="price" type="number" min="0.01" max="100000" step="0.01" value="49.99" required></div><div><label for="quantity">Quantity</label><input id="quantity" type="number" min="1" max="99" value="1" required></div>
        <div><label for="shop-name">Checkout brand name</label><input id="shop-name" value="Marketspace" required maxlength="80"></div><div><label for="brand-color">Button colour</label><input id="brand-color" class="brand-color" type="color" value="#4b3b85"></div>
        <div class="wide"><label for="custom-message">Custom checkout message</label><input id="custom-message" value="Made by independent makers. This is a practice payment." maxlength="400"></div>
        <div class="wide"><label for="scenario">Initial payment scenario</label><select id="scenario"></select></div>
        <div><label for="event-delay">Webhook delay (seconds)</label><input id="event-delay" type="number" min="0" max="60" value="0" required></div><div><label for="expiry">Session lifetime (minutes)</label><input id="expiry" type="number" min="1" max="1440" value="60" required></div></div>
        <label class="check"><input id="duplicate" type="checkbox">Deliver each event twice (practise deduplication)</label>
        <div class="actions"><button type="submit">Create hosted checkout</button><button id="refresh" type="button" class="secondary">Refresh activity</button></div>
      </form><div id="created" aria-live="polite"></div>
    </section><section><div class="card"><h2>Provider → your backend</h2><code id="receiver"></code><p class="small muted">A 404 is expected until you build the receiving route. Failed deliveries retry automatically, then remain available for manual replay.</p><p class="notice small">Default demo key: <code>sk_test_mock_marketspace</code><br>Signing secret: <code>whsec_mock_marketspace</code><br>These are public local simulator values, not actual credentials.</p></div><div class="card"><h2>The architecture you will implement</h2><ol><li>Your backend validates the cart and records a pending order.</li><li>It calls this provider's session API.</li><li>The customer visits the hosted payment page.</li><li>The provider sends a signed webhook.</li><li>Your backend verifies the event, checks payment status and updates the order once.</li></ol><p class="small muted">The Marketspace checkout and webhook integration are deliberately left for your lessons.</p></div></section></div>
    <section class="card"><h2>Sessions</h2><div id="sessions" class="table-wrap"></div></section>
    <section class="card"><h2>Events & delivery attempts</h2><p class="small muted">Replay keeps the event ID and JSON payload; each delivery gets a fresh signature timestamp. Event order is not guaranteed.</p><div id="events" class="table-wrap"></div></section>`;
  fillScenarios(document.getElementById("scenario"));
  const auth = () => ({
    Authorization: `Bearer ${document.getElementById("api-key").value}`,
  });
  async function refresh() {
    try {
      const state = await request("/__admin/state", { headers: auth() });
      document.getElementById("receiver").textContent = state.webhookUrl;
      const sessions = document.getElementById("sessions");
      sessions.replaceChildren();
      if (!state.sessions.length)
        sessions.append(
          node("p", "No sessions yet. Create one above.", "muted"),
        );
      for (const session of state.sessions.slice(0, 30)) {
        const row = node("div", null, "line");
        const heading = node("div", null, "row");
        heading.append(
          node(
            "strong",
            `${money(session.amount_total, session.currency)} · ${session.status} / ${session.payment_status}`,
          ),
        );
        const link = node("a", "Open checkout", "button secondary");
        link.href = session.url;
        heading.append(link);
        row.append(
          heading,
          node("code", session.id),
          node(
            "p",
            `Order reference: ${session.client_reference_id || "none"}`,
            "small",
          ),
        );
        if (session.status === "open") {
          const expire = node("button", "Expire session", "secondary");
          expire.onclick = async () => {
            try {
              await request(`/v1/checkout/sessions/${session.id}/expire`, {
                method: "POST",
                headers: auth(),
                body: "{}",
              });
              await refresh();
            } catch (error) {
              showError(error);
            }
          };
          row.append(expire);
        }
        sessions.append(row);
      }
      const events = document.getElementById("events");
      events.replaceChildren();
      if (!state.events.length)
        events.append(
          node(
            "p",
            "No events yet. Complete, decline or expire a checkout to generate some.",
            "muted",
          ),
        );
      for (const event of state.events.slice(0, 30)) {
        const row = node("div", null, "line");
        row.append(node("strong", event.type), node("code", event.id));
        const deliveries = state.deliveries.filter(
          (delivery) => delivery.eventId === event.id,
        );
        for (const delivery of deliveries) {
          const last = delivery.attempts.at(-1);
          row.append(
            node(
              "p",
              `${delivery.status} · ${delivery.attempts.length} attempt(s) · ${last ? last.error || `HTTP ${last.status}` : "queued"}`,
              "small",
            ),
          );
        }
        const detail = node("details");
        detail.append(
          node("summary", "Inspect event payload"),
          node("pre", JSON.stringify(event, null, 2)),
        );
        row.append(detail);
        const actions = node("div", null, "actions");
        for (const [copies, label] of [
          [1, "Replay event"],
          [2, "Send duplicate pair"],
        ]) {
          const replay = node("button", label, "secondary");
          replay.onclick = async () => {
            try {
              await request(`/__admin/events/${event.id}/retry`, {
                method: "POST",
                headers: auth(),
                body: JSON.stringify({ copies }),
              });
              await refresh();
            } catch (error) {
              showError(error);
            }
          };
          actions.append(replay);
        }
        row.append(actions);
        events.append(row);
      }
    } catch (error) {
      showError(error);
    }
  }
  document.getElementById("refresh").onclick = refresh;
  document.getElementById("create-form").onsubmit = async (event) => {
    event.preventDefault();
    const button = event.submitter;
    button.disabled = true;
    document.getElementById("global-error").hidden = true;
    const value = (name) => document.getElementById(name).value;
    try {
      const orderId = value("order-id");
      const session = await request("/v1/checkout/sessions", {
        method: "POST",
        headers: { ...auth(), "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({
          mode: "payment",
          client_reference_id: orderId,
          metadata: { order_id: orderId },
          line_items: [
            {
              price_data: {
                currency: value("currency"),
                unit_amount: Math.round(Number(value("price")) * 100),
                product_data: { name: value("product") },
              },
              quantity: Number(value("quantity")),
            },
          ],
          success_url: `${location.origin}/return?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${location.origin}/return?cancelled=1`,
          expires_at:
            Math.floor(Date.now() / 1000) + Number(value("expiry")) * 60,
          branding_settings: {
            display_name: value("shop-name"),
            button_color: value("brand-color"),
          },
          custom_text: { submit: { message: value("custom-message") } },
          _mock: {
            scenario: value("scenario"),
            webhook_delay_ms: Number(value("event-delay")) * 1000,
            duplicate_webhook: document.getElementById("duplicate").checked,
          },
        }),
      });
      const area = document.getElementById("created");
      area.replaceChildren();
      const notice = node(
        "p",
        "Session created. This is not a database order in Marketspace.",
        "success",
      );
      const link = node("a", "Open hosted test checkout →", "button");
      link.href = session.url;
      area.append(notice, link);
      await refresh();
    } catch (error) {
      showError(error);
    } finally {
      button.disabled = false;
    }
  };
  await refresh();
}

async function hosted(sessionId) {
  const view = await request(`/__checkout/${encodeURIComponent(sessionId)}`);
  let current = view.session;
  app.innerHTML = `<div class="layout"><section class="card"><p class="eyebrow">Hosted test checkout</p><h1 id="shop-name"></h1><p id="amount" class="money"></p><div id="lines"></div><p id="custom-message" class="muted"></p><p class="small muted">No real card details are needed. The methods below are simulation choices, not actual cards or bank connections.</p><details><summary>Session details</summary><code id="session-id"></code><p id="order-ref"></p></details></section><section class="card"><h2>Choose a test outcome</h2><p id="session-status" role="status"></p><form id="pay-form"><label for="payment-scenario">Test payment method</label><select id="payment-scenario"></select><div class="actions"><button id="pay" type="submit"></button><button id="recover" type="button" class="secondary">Recover / refresh status</button></div></form><p id="global-error" class="error" role="alert" hidden></p><section id="challenge" class="notice hidden"><h2>Simulated bank verification</h2><p>No bank is contacted. Choose whether to approve this test payment.</p><div class="actions"><button id="verify" type="button">Approve verification</button><button id="cancel-verify" type="button" class="secondary">Cancel verification</button></div></section><p id="result" role="status"></p><div class="actions"><a id="return" class="button hidden">Return to store</a><a id="cancel" class="button secondary">Cancel and return</a></div><p class="small muted">Returning to a success page is not proof of payment. Your backend must verify the provider event and payment status.</p></section></div>`;
  document.getElementById("shop-name").textContent = view.branding.display_name;
  document.getElementById("amount").textContent = money(
    current.amount_total,
    current.currency,
  );
  document.getElementById("custom-message").textContent = view.message;
  document.getElementById("session-id").textContent = current.id;
  document.getElementById("order-ref").textContent =
    `Order reference: ${current.client_reference_id || "none"}`;
  for (const item of view.lines) {
    const row = node("div", null, "row line");
    row.append(
      node("span", `${item.description} × ${item.quantity}`),
      node("strong", money(item.amount_total, item.currency)),
    );
    document.getElementById("lines").append(row);
  }
  if (current.total_details.amount_shipping) {
    const row = node("div", null, "row line");
    row.append(
      node("span", "Delivery"),
      node(
        "strong",
        money(current.total_details.amount_shipping, current.currency),
      ),
    );
    document.getElementById("lines").append(row);
  }
  const select = document.getElementById("payment-scenario");
  fillScenarios(select);
  select.value = view.scenario;
  const payButton = document.getElementById("pay");
  payButton.style.backgroundColor = view.branding.button_color;
  payButton.textContent = `Pay ${money(current.amount_total, current.currency)} (test)`;
  document.getElementById("cancel").href = current.cancel_url;
  const returnLink = document.getElementById("return");
  returnLink.href = current.success_url.replaceAll(
    "{CHECKOUT_SESSION_ID}",
    current.id,
  );
  function update() {
    const cancelLink = document.getElementById("cancel");
    cancelLink.classList.toggle("hidden", current.status === "complete");
    cancelLink.textContent = current.status === "expired" ? "Back to store" : "Cancel and return";
    document.getElementById("session-status").textContent =
      `${current.status} · payment ${current.payment_status}`;
    payButton.disabled = current.status !== "open" || view.verification;
    select.disabled = payButton.disabled;
    document
      .getElementById("challenge")
      .classList.toggle("hidden", !view.verification);
    returnLink.classList.toggle("hidden", current.status !== "complete");
    const result = document.getElementById("result");
    result.className = current.payment_status === "paid" ? "success" : "notice";
    result.textContent =
      current.payment_status === "paid"
        ? "Test payment recorded by the provider. A signed webhook has been queued; your store may still be waiting to process it."
        : current.status === "complete" &&
            view.paymentIntentStatus === "requires_payment_method"
          ? "The delayed payment failed. It remains unpaid; do not fulfil. Return to your store to create a new attempt."
          : current.status === "complete"
            ? "Checkout completed, but payment is still unpaid. Wait for the eventual payment event; do not fulfil yet."
            : current.status === "expired"
              ? "This checkout has expired. Return to your store to start another attempt."
              : "Your session is unpaid. No real money can move here.";
  }
  async function recover() {
    const latest = await request(`/__checkout/${current.id}`);
    current = latest.session;
    view.verification = latest.verification;
    view.paymentIntentStatus = latest.paymentIntentStatus;
    document.getElementById("global-error").hidden = true;
    update();
  }
  async function pay(action = "pay") {
    payButton.disabled = true;
    for (const id of ["verify", "cancel-verify"])
      document.getElementById(id).disabled = true;
    document.getElementById("global-error").hidden = true;
    try {
      const result = await request(`/__checkout/${current.id}/pay`, {
        method: "POST",
        body: JSON.stringify({
          clientToken: view.clientToken,
          scenario: select.value,
          action,
        }),
      });
      if (result.requires_action) view.verification = true;
      await recover();
    } catch (error) {
      showError(
        error instanceof TypeError || error.name === "TimeoutError"
          ? new Error(
              "The response was lost. Payment may already have succeeded. Press Recover / refresh status instead of starting a new order.",
            )
          : error,
      );
    } finally {
      for (const id of ["verify", "cancel-verify"])
        document.getElementById(id).disabled = false;
      update();
    }
  }
  document.getElementById("pay-form").onsubmit = (event) => {
    event.preventDefault();
    pay();
  };
  document.getElementById("verify").onclick = () => pay("verify");
  document.getElementById("cancel-verify").onclick = () =>
    pay("cancel_verification");
  document.getElementById("recover").onclick = () => recover().catch(showError);
  update();
  const timer = setInterval(() => {
    if (
      current.status === "complete" &&
      view.paymentIntentStatus === "processing"
    )
      recover().catch(showError);
  }, 1500);
  window.addEventListener("pagehide", () => clearInterval(timer), {
    once: true,
  });
}

async function returned() {
  const params = new URLSearchParams(location.search);
  app.innerHTML = `<section class="card"><p class="eyebrow">Demo store return page</p><h1>You are back.</h1><p id="return-status"></p><p class="notice">This page is not your order confirmation. Your Marketspace backend must verify the webhook and retrieve payment status before marking an order paid.</p><div class="actions"><a class="button" href="/">Open provider dashboard</a><a class="button secondary" href="http://localhost:5173/checkout">Back to Marketspace</a></div><p id="global-error" class="error" role="alert" hidden></p></section>`;
  const status = document.getElementById("return-status");
  if (params.get("cancelled")) {
    status.textContent =
      "The customer returned without confirming payment. The provider session remains open until paid or expired.";
    return;
  }
  const sessionId = params.get("session_id");
  if (!sessionId) {
    status.textContent = "No session was supplied.";
    return;
  }
  const { session } = await request(
    `/__checkout/${encodeURIComponent(sessionId)}`,
  );
  status.textContent = `Provider session ${session.id}: ${session.status}, payment ${session.payment_status}.`;
}

const match = location.pathname.match(/^\/checkout\/([^/]+)$/);
(match
  ? hosted(match[1])
  : location.pathname === "/return"
    ? returned()
    : dashboard()
).catch((error) => {
  app.replaceChildren(
    node("h1", "Could not open the simulator"),
    node("p", error.message, "error"),
  );
});
