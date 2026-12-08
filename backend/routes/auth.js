import express from "express";

import {
  getCurrentUser,
  login,
  logout,
  register,
} from "../controllers/authController.js";
import { validateLogin, validateSignUp } from "../middleware/authValidations.js";
import { loginLimiter, registerLimiter } from "../middleware/rateLimiter.js";

const router = express.Router();

router.post("/login", loginLimiter, validateLogin, login);
router.get("/me", getCurrentUser);
router.post("/logout", logout);
router.post("/register", registerLimiter, validateSignUp, register);

export default router;
