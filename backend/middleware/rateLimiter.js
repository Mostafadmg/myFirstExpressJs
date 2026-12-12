import { rateLimit } from "express-rate-limit";

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: { message: "Too many login attempts…" },
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
});

export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: { message: "Too many accounts created from here. Please try again later." },
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

// Each request can send a real email: protects people's inboxes from being
// flooded and our email quota (Resend free plan: 100/day) from being burned.
export const forgotPasswordLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: { message: "Too many password reset requests. Please try again later." },
  standardHeaders: "draft-8",
  legacyHeaders: false,
});

export const checkoutLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: {
    message: "Too many checkout attempts. Please wait a few minutes and try again.",
  },
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => `user-${req.currentUser.id}`,
});

export const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  limit: 100,
  message: { message: "Too many requests. Please slow down and try again in a minute." },
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
