import express from "express";
import {
  getUser,
  updateProfile,
  uploadAvatar as saveAvatar,
  uploadCoverPhoto as saveCoverPhoto,
  followUser,
  unfollowUser,
  getFollowers,
  getFollowing,
} from "../controllers/usersController.js";
import { validateId } from "../middleware/listingValidations.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireSelf, validateProfileUpdate } from "../middleware/socialValidations.js";
import { uploadAvatar, uploadCover } from "../middleware/profileUpload.js";
import { validateUploadedImages } from "../middleware/validateUploadedImages.js";

const router = express.Router();

router.get("/:id", validateId, getUser);
router.patch("/:id", requireAuth, validateId, requireSelf, validateProfileUpdate, updateProfile);

// requireSelf runs BEFORE multer so a forbidden request never writes a file.
router.post(
  "/:id/avatar",
  requireAuth,
  validateId,
  requireSelf,
  uploadAvatar,
  validateUploadedImages,
  saveAvatar,
);
router.post(
  "/:id/cover-photo",
  requireAuth,
  validateId,
  requireSelf,
  uploadCover,
  validateUploadedImages,
  saveCoverPhoto,
);

router.post("/:id/follow", requireAuth, validateId, followUser);
router.delete("/:id/follow", requireAuth, validateId, unfollowUser);
router.get("/:id/followers", validateId, getFollowers);
router.get("/:id/following", validateId, getFollowing);

export default router;
