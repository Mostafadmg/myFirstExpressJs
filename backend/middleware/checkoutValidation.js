import { z } from "zod";

const shippingAddressSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
  email: z.string().trim().max(254).pipe(z.email()),
  line1: z.string().trim().min(1).max(120),
  line2: z.string().trim().max(120).optional(),
  city: z.string().trim().min(1).max(60),
  postalCode: z.string().trim().min(1).max(16),
  country: z.enum(["GB", "US", "CA"]),
});

const checkoutSchema = z.object({
  shippingAddress: shippingAddressSchema,
  deliveryMethod: z.enum(["standard", "express", "collection"]),
});

export function validateCheckout(req, res, next) {
  const result = checkoutSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      message: "Invalid checkout details.",
      errors: result.error.issues,
    });
  }

  req.body = result.data;
  next();
}
