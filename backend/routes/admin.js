import express from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireAdmin } from "../middleware/requireAdmin.js";
const router = express.Router();

router.get("users", requireAuth);

export default router;
