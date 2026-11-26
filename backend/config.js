export const PORT = Number(process.env.PORT || 5000);
export const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || "http://localhost:5175";

// Chrome may open the Vite app as localhost OR 127.0.0.1 — those are
// different Origins to the browser, so CORS must allow both in local dev.
const defaultFrontendOrigins = [
  FRONTEND_ORIGIN,
  "http://localhost:5175",
  "http://127.0.0.1:5175",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

export const FRONTEND_ORIGINS = [
  ...new Set(
    (process.env.FRONTEND_ORIGINS || defaultFrontendOrigins.join(","))
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  ),
];

// Empty PUBLIC_API_ORIGIN → relative "/photos/..." so the Vite proxy
// (same origin as the React app) serves images. Set a full origin in
// production when the API/CDN is on a different host.
const rawPublicOrigin = process.env.PUBLIC_API_ORIGIN;
export const PUBLIC_API_ORIGIN = (
  rawPublicOrigin === undefined ? `http://localhost:${PORT}` : rawPublicOrigin
).replace(/\/+$/, "");

export function photoUrl(filePath) {
  const relative = `/photos/${filePath}`.replace(/\/{2,}/g, "/");
  return PUBLIC_API_ORIGIN ? `${PUBLIC_API_ORIGIN}${relative}` : relative;
}

const sessionSecret = process.env.SESSION_SECRET;

if (!sessionSecret) {
  throw new Error("SESSION_SECRET environment variable is required.");
}

export const SESSION_SECRET = sessionSecret;
