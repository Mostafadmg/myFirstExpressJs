import express from "express";

import {
  getCurrentUser,
  login,
  logout,
  register,
} from "../controllers/authController.js";
import { validateLogin, validateSignUp } from "../middleware/authValidations.js";
import {
  forgotPasswordLimiter,
  loginLimiter,
  registerLimiter,
} from "../middleware/rateLimiter.js";
import { forgotPassword, resetPassword } from "../controllers/passwordResetController.js";
const router = express.Router();

router.post("/login", loginLimiter, validateLogin, login);
router.get("/me", getCurrentUser);
router.post("/logout", logout);
router.post("/register", registerLimiter, validateSignUp, register);
router.post("/forgot-password", forgotPasswordLimiter, forgotPassword);
router.post("/reset-password", resetPassword);

export default router;
