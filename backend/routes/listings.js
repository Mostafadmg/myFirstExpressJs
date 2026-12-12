import express from "express";
import { requireAuth } from "../middleware/requireAuth.js";

import { upload } from "../middleware/multer.js";
import {
  createListing,
  getListings,
  getListingById,
  uploadListingPhotos,
  getCommentsForListing,
  getReviewsForListing,
  updateListing,
  deleteListing,
} from "../controllers/listingsController.js";
import { requireListingOwner } from "../middleware/requireListingOwner.js";
import {
  validateUpdateListing,
  validateListing,
  validatePage,
  validateId,
} from "../middleware/listingValidations.js";
import { ensureListingExists } from "../middleware/ensureListingExists.js";
import { validateUploadedImages } from "../middleware/validateUploadedImages.js";
import { createComment } from "../controllers/commentsController.js";
import { createReview } from "../controllers/reviewsController.js";
import { validateComment, validateReview } from "../middleware/socialValidations.js";
import { validateAvailabilityQuery } from "../middleware/bookingValidations.js";
import { getAvailability } from "../controllers/bookingsController.js";

const router = express.Router();
router.post("/", requireAuth, validateListing, createListing);
router.get("/", validatePage, getListings);
router.get("/:id", validateId, getListingById);
router.post(
  "/:id/photos",
  requireAuth,
  validateId,
  requireListingOwner,
  upload.array("photos", 5),
  validateUploadedImages,
  uploadListingPhotos,
);
router.get("/:id/comments", validateId, getCommentsForListing);
router.get("/:id/reviews", validateId, getReviewsForListing);
router.get("/:id/availability", validateId, validateAvailabilityQuery, getAvailability);
router.post(
  "/:id/comments",
  requireAuth,
  validateId,
  ensureListingExists,
  validateComment,
  createComment,
);
router.post(
  "/:id/reviews",
  requireAuth,
  validateId,
  ensureListingExists,
  validateReview,
  createReview,
);
router.patch(
  "/:id",
  requireAuth,

  validateId,
  requireListingOwner,

  validateUpdateListing,
  updateListing,
);
router.delete("/:id", requireAuth, validateId, requireListingOwner, deleteListing);

export default router;
