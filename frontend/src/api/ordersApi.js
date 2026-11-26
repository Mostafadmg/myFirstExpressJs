import { request } from "./config.js";

// Live contract: backend/CHECKOUT_CONTRACT.md. No automatic demo fallback.
// POST /api/orders/checkout, Idempotency-Key header, body:
// { shippingAddress, deliveryMethod, expectedItems }
// Returns { orderId, checkoutUrl } for the local mock provider on port 4243.
// Backend must validate prices/stock, persist a pending order and safely handle
// stock reservations/idempotency before creating the provider session.
// Payment is confirmed by a verified webhook, never a browser redirect.
export async function checkout(payload, idempotencyKey) {
  return request("/orders/checkout", {
    method: "POST",
    body: payload,
    headers: { "Idempotency-Key": idempotencyKey },
  });
}

// Future server-side fake verification: same payment attempt, not a new order.
export async function confirmCheckout(attemptId, idempotencyKey) {
  return request(`/orders/checkout/${encodeURIComponent(attemptId)}/confirm`, {
    method: "POST",
    body: { approved: true },
    headers: { "Idempotency-Key": idempotencyKey },
  });
}

// Expects: GET /api/orders?page=&limit=
export async function getMyOrders(page = 1, limit = 10) {
  return request(`/orders?page=${page}&limit=${limit}`);
}

// Expects: GET /api/orders/:id
export async function getOrderById(orderId) {
  return request(`/orders/${orderId}`);
}

// Expects: POST /api/orders/:orderId/pay
// Returns { checkoutUrl } while the Stripe session is open;
// 409 if the order is not pending or payment is already complete; 410 if the session expired.
export async function payForOrder(orderId) {
  return request(`/orders/${orderId}/pay`, { method: "POST" });
}

// Expects: POST /api/orders/:id/cancel
export async function cancelOrder(orderId) {
  return request(`/orders/${orderId}/cancel`, { method: "POST" });
}
