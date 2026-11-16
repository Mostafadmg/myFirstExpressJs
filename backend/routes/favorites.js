import express from "express";
import { getFavorites, addFavorite, removeFavorite } from "../controllers/favoritesController.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { validateFavorite, validateListingIdParam } from "../middleware/socialValidations.js";

const router = express.Router();

// Every favorites route is about the logged-in user, so protect them all.
router.use(requireAuth);

router.get("/", getFavorites);
router.post("/", validateFavorite, addFavorite);
router.delete("/:listingId", validateListingIdParam, removeFavorite);

export default router;
