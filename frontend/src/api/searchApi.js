import { request } from "./config.js";

// Expects: GET /api/search?q=
// Returns: { listings: [...], users: [...] }
export async function search(query) {
  const params = new URLSearchParams({ q: query });
  return request(`/search?${params}`);
}
