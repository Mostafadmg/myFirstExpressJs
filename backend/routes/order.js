import express from "express";

import { requireAuth } from "../middleware/requireAuth.js";

import { validateCheckout } from "../middleware/checkoutValidation.js";
import { checkout } from "../controllers/orderController.js";

const router = express.Router();

router.post("/checkout", requireAuth, validateCheckout, checkout);

export default router;
