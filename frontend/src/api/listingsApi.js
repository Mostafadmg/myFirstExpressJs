import { request } from "./config.js";

export async function createListing(listing) {
  return request("/listings", { method: "POST", body: listing });
}

export async function uploadListingPhotos(id, photos) {
  const formData = new FormData();
  photos.forEach((photo) => formData.append("photos", photo));

  return request(`/listings/${id}/photos`, {
    method: "POST",
    body: formData,
    isFormData: true,
  });
}

export async function getListings(filters = {}) {
  const params = new URLSearchParams(filters);
  const query = params.toString();
  return request(`/listings${query ? `?${query}` : ""}`);
}

// GET /api/listings/:id
export async function getListingById(listingId) {
  return request(`/listings/${listingId}`);
}

// PATCH /api/listings/:id with partial listing fields
export async function updateListing(listingId, updates) {
  return request(`/listings/${listingId}`, { method: "PATCH", body: updates });
}

// DELETE /api/listings/:id
export async function deleteListing(listingId) {
  return request(`/listings/${listingId}`, { method: "DELETE" });
}

// GET /api/listings/mine
export async function getMyListings() {
  return request("/listings/mine");
}
