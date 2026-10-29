import { request } from "./config.js";

export async function getCategories() {
  return request("/categories");
}
