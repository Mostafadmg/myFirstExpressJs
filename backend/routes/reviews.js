import express from "express";
import { deleteReview } from "../controllers/reviewsController.js";
import { validateId } from "../middleware/listingValidations.js";
import { requireAuth } from "../middleware/requireAuth.js";

const router = express.Router();

router.delete("/:id", requireAuth, validateId, deleteReview);

export default router;
