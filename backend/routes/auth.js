import express from "express";

import {
  getCurrentUser,
  login,
  logout,
  register,
} from "../controllers/authController.js";
import { validateLogin, validateSignUp } from "../middleware/authValidations.js";

const router = express.Router();

router.post("/login", validateLogin, login);
router.get("/me", getCurrentUser);
router.post("/logout", logout);
router.post("/register", validateSignUp, register);

export default router;
