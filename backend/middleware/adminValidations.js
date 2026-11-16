import { z } from "zod";

const adminPaginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(12),
});

export function validateAdminPagination(req, res, next) {
  const result = adminPaginationSchema.safeParse(req.query);

  if (!result.success) {
    return res.status(400).json({ message: "Invalid Pagination Values" });
  }

  req.validatedQuery = result.data;

  next();
}

const roleChangeSchema = z.object({
  role: z.enum(["admin", "buyer", "seller"]),
});

export function validateRoleChange(req, res, next) {
  const result = roleChangeSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({ message: "Invalid Role" });
  }

  req.validatedRole = result.data;

  next();
}

const isBannedSchema = z.object({
  isBanned: z.boolean(),
});

export function validateIsBanned(req, res, next) {
  const result = isBannedSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({ message: "Invalid isBanned Value" });
  }

  req.validatedIsBanned = result.data;

  next();
}
