import express from "express";
import {
  getAllUsers,
  updateUserRole,
  setUserBan,
  getPlatformStats,
  getAllListingsForModeration,
} from "../controllers/adminController.js";
import { deleteListing } from "../controllers/listingsController.js";
import {
  validateAdminPagination,
  validateRoleChange,
  validateIsBanned,
} from "../middleware/adminValidations.js";
import { validateId } from "../middleware/listingValidations.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireAdmin } from "../middleware/requireAdmin.js";

const router = express.Router();

// Every route in this file needs BOTH checks, so apply them once.
router.use(requireAuth, requireAdmin);

router.get("/stats", getPlatformStats);

router.get("/users", validateAdminPagination, getAllUsers);
router.patch("/users/:id/role", validateId, validateRoleChange, updateUserRole);
router.patch("/users/:id/ban", validateId, validateIsBanned, setUserBan);

router.get("/listings", validateAdminPagination, getAllListingsForModeration);
// Admin removal reuses deleteListing: the ownership check lives in the
// requireListingOwner middleware, which this route simply does not use.
router.delete("/listings/:id", validateId, deleteListing);

export default router;
