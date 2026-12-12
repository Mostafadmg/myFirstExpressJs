import { FRONTEND_ORIGINS } from "../config.js";

const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

export function csrfGuard(req, res, next) {
  // 1. Reading requests can't do damage.
  if (SAFE_METHODS.includes(req.method)) return next();

  // 2. The browser writes the sending site here; a page can't fake it.
  const origin = req.get("Origin");

  // 3. Sent from my own frontend.
  if (FRONTEND_ORIGINS.includes(origin)) return next();

  // 4. No Origin = not a browser (curl, tests), so it can't be CSRF.
  if (!origin) return next();

  // 5. A browser on another site sent this: forged request.
  // Details go to our logs only; the reply stays vague.
  console.warn(`CSRF blocked: ${req.method} ${req.originalUrl} from Origin ${origin}`);
  return res
    .status(403)
    .json({ message: "Request blocked: it did not come from Marketspace." });
}
