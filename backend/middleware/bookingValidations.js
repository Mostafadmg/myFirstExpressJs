import { z } from "zod";
import { validateWith } from "./socialValidations.js";

// POST /api/bookings  body: { listingId, start, end }
// start/end are ISO date-times, e.g. "2026-12-14T10:00:00.000Z".
const createBookingSchema = z.object({
  listingId: z.number().int().positive(),
  start: z.iso.datetime({ offset: true }),
  end: z.iso.datetime({ offset: true }),
});

export const validateCreateBooking = validateWith(
  createBookingSchema,
  "Invalid booking details.",
);

// GET /api/listings/:id/availability?date=YYYY-MM-DD
const availabilityQuerySchema = z.object({
  date: z.iso.date(),
});

export function validateAvailabilityQuery(req, res, next) {
  const result = availabilityQuerySchema.safeParse(req.query);
  if (!result.success) {
    return res.status(400).json({ message: "date must be a valid YYYY-MM-DD date." });
  }
  // Express 5 makes req.query read-only, so the clean value goes here.
  req.validatedQuery = result.data;
  return next();
}
