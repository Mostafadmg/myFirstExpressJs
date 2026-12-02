// Central place for fixed values so nothing is a "magic string" scattered
// across components. When your Express backend defines these same values
// (e.g. an enum column, a role check in middleware), keep them in sync.

export const ROLES = {
  BUYER: "buyer",
  SELLER: "seller",
  ADMIN: "admin",
};

export const ORDER_STATUS = {
  PENDING: "pending",
  PAID: "paid",
  SHIPPED: "shipped",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
  REFUNDED: "refunded",
};

// A paid order can be cancelled (and refunded) for this many days after it was placed.
export const REFUND_WINDOW_DAYS = 7;

export function canRefund(order) {
  if (order.status !== ORDER_STATUS.PAID) return false;
  const ageMs = Date.now() - new Date(order.createdAt).getTime();
  return ageMs < REFUND_WINDOW_DAYS * 24 * 60 * 60 * 1000;
}

export const BOOKING_STATUS = {
  PENDING: "pending",
  CONFIRMED: "confirmed",
  CANCELLED: "cancelled",
  COMPLETED: "completed",
};

export const LISTING_TYPE = {
  PRODUCT: "product", // physical item, has stock/inventory
  SERVICE: "service", // bookable, has availability slots instead of stock
};

export const DEFAULT_PAGE_SIZE = 12;
