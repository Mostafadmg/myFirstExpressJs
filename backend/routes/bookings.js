import express from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { validateId } from "../middleware/listingValidations.js";
import { validateCreateBooking } from "../middleware/bookingValidations.js";
import {
  createBooking,
  getMyBookings,
  cancelBooking,
} from "../controllers/bookingsController.js";

const router = express.Router();

router.post("/", requireAuth, validateCreateBooking, createBooking);
router.get("/mine", requireAuth, getMyBookings);
router.post("/:id/cancel", requireAuth, validateId, cancelBooking);

export default router;
