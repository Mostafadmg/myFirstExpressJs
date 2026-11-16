import express from "express";

import { requireAuth } from "../middleware/requireAuth.js";
import {
  getCartItems,
  addToCart,
  updateCartItem,
  deleteItemFromCart,
  clearCart,
} from "../controllers/cartController.js";
import {
  validateAddToCart,
  validateCartQuantityUpdate,
} from "../middleware/cartValidation.js";

import { validateListingIdParam } from "../middleware/socialValidations.js";

const router = express.Router();

router.get("/", requireAuth, getCartItems);
router.delete("/", requireAuth, clearCart);
router.post("/items", requireAuth, validateAddToCart, addToCart);
router.patch(
  "/items/:listingId",
  requireAuth,
  validateListingIdParam,
  validateCartQuantityUpdate,
  updateCartItem,
);
router.delete(
  "/items/:listingId",
  requireAuth,
  validateListingIdParam,
  deleteItemFromCart,
);
export default router;
