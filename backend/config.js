export const PORT = Number(process.env.PORT || 5000);
export const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || "http://localhost:5173";
export const PUBLIC_API_ORIGIN = (
  process.env.PUBLIC_API_ORIGIN || `http://localhost:${PORT}`
).replace(/\/+$/, "");

export function photoUrl(filePath) {
  return `${PUBLIC_API_ORIGIN}/photos/${filePath}`;
}

const sessionSecret = process.env.SESSION_SECRET;

if (!sessionSecret) {
  throw new Error("SESSION_SECRET environment variable is required.");
}

export const SESSION_SECRET = sessionSecret;
