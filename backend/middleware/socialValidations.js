import { z } from "zod";

export function validateWith(schema, message) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({ message, errors: result.error.issues });
    }

    req.body = result.data;
    return next();
  };
}

const commentSchema = z.object({
  text: z.string().trim().min(1, "Comment cannot be empty.").max(1000),
});

// An empty review comment is stored as NULL (rating only).
const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z
    .string()
    .trim()
    .max(2000)
    .nullish()
    .transform((value) => (value ? value : null)),
});

const favoriteSchema = z.object({
  listingId: z.number().int().positive(),
});

// Absent field = leave unchanged. null/"" for bio and location = clear it.
const clearable = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((value) => (value === "" ? null : value));

const profileSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    bio: clearable(500),
    location: clearable(80),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: "Provide at least one field to update.",
  });

export const validateComment = validateWith(commentSchema, "Invalid comment.");
export const validateReview = validateWith(reviewSchema, "Invalid review.");
export const validateFavorite = validateWith(favoriteSchema, "Invalid favorite.");
export const validateProfileUpdate = validateWith(
  profileSchema,
  "Invalid profile update.",
);

// Only the account owner may touch /users/:id/... write routes.
export function requireSelf(req, res, next) {
  if (Number(req.params.id) !== req.currentUser.id) {
    return res.status(403).json({ message: "You can only change your own profile." });
  }
  return next();
}

export function validateListingIdParam(req, res, next) {
  const raw = req.params.listingId;
  const ok = /^\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) && Number(raw) > 0;

  if (!ok) {
    return res.status(400).json({ message: "ID must contain only digits." });
  }
  return next();
}
