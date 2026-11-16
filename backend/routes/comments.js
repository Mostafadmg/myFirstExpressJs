import express from "express";
import { deleteComment } from "../controllers/commentsController.js";
import { validateId } from "../middleware/listingValidations.js";
import { requireAuth } from "../middleware/requireAuth.js";

const router = express.Router();

router.delete("/:id", requireAuth, validateId, deleteComment);

export default router;
