// One place that knows where the Express server lives. Change this when
// your backend runs on a different port, or point it at a deployed URL.
// Dev: same-origin "/api" (Vite proxies to Express on :5000).
// Avoids cross-origin fetch/CORS issues in Chrome.
export const API_BASE_URL = "/api";

// The React app can run before any Express server exists. While this is
// true, request() answers from src/api/placeholderApi.js (photos, carts,
// bookings, and the rest live in the browser). Set it to false once your
// own server is answering on API_BASE_URL.
export const USE_PLACEHOLDER_API = false;

// Seeded seller in placeholderApi.js. The app signs in as this account on
// load while the placeholder is on, so protected pages work without a
// manual login. The password is the one in that seed, not a real secret.
export const TEST_ACCOUNT = {
  email: "mostafa@marketspace.test",
  password: "marketspace123",
};

// Token storage is used only by the in-browser placeholder API. Real API
// authentication uses the HttpOnly session cookie managed by the browser.
export function getToken() {
  return localStorage.getItem("marketspace_token");
}

export function setToken(token) {
  localStorage.setItem("marketspace_token", token);
}

export function clearToken() {
  localStorage.removeItem("marketspace_token");
}

// A single wrapper around fetch so API calls share cookie handling, body
// encoding, response parsing, and error reporting.
export async function request(path, { method = "GET", body, isFormData = false, headers: extraHeaders = {} } = {}) {
  if (USE_PLACEHOLDER_API) {
    const { handlePlaceholderRequest } = await import("./placeholderApi.js");
    return handlePlaceholderRequest(path, {
      method,
      body,
      isFormData,
      token: getToken(),
    });
  }

  const headers = { ...extraHeaders };
  if (!isFormData && body !== undefined) headers["Content-Type"] = "application/json";

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      credentials: "include",
      signal: controller.signal,
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error(
        "The server took too long to respond. Check that the backend is running on port 5000.",
      );
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }

  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const details = data?.errors
      ?.map((issue) => {
        const field = issue.path?.join(".");
        return field ? `${field}: ${issue.message}` : issue.message;
      })
      .join("; ");
    const message =
      details || data?.message || `Request failed with status ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    error.code = data?.code;
    throw error;
  }
  return data;
}
