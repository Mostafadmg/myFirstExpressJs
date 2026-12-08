import { z } from "zod";

const loginSchema = z.object({
  // Lowercased like sign-up, so "LINA@Marketspace.test" finds "lina@marketspace.test".
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1),
});

export function validateLogin(req, res, next) {
  const result = loginSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      message: "A valid email and password are required.",
    });
  }

  req.body = result.data;
  next();
}

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(8),
});

export function validateSignUp(req, res, next) {
  const result = registerSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      message: "A valid name, email, and password are required.",
    });
  }

  req.body = result.data;
  next();
}
