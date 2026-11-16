import { z } from "zod";
import { validateWith } from "./socialValidations.js";

const cartSchema = z.object({
  listingId: z.number().int().positive(),
  quantity: z.number().int().positive().min(1).max(99).default(1),
});

export const validateAddToCart = validateWith(cartSchema, "invalid cart items");

const updateQuantitySchema = z.object({
  quantity: z.number().int().min(1).max(99),
});

export const validateCartQuantityUpdate = validateWith(
  updateQuantitySchema,
  "invalid quantity",
);
