import express from "express";

import { requireAuth } from "../middleware/requireAuth.js";

import { validateCheckout } from "../middleware/checkoutValidation.js";
import { checkout } from "../controllers/orderController.js";
import {
  getOrders,
  getOrderItems,
  payForOrder,
  cancelOrder,
} from "../controllers/getOrders.js";
const router = express.Router();

import { checkoutLimiter } from "../middleware/rateLimiter.js";

router.post("/checkout", requireAuth, checkoutLimiter, validateCheckout, checkout);
router.get("/", requireAuth, getOrders);
router.get("/:orderId", requireAuth, getOrderItems);
router.post("/:orderId/pay", requireAuth, payForOrder);
router.post("/:orderId/cancel", requireAuth, cancelOrder);
export default router;
