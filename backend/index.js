import express from "express";
import cors from "cors";
import { pathToFileURL } from "node:url";
import listingsRouter from "./routes/listings.js";
import categoryRouter from "./routes/categories.js";
import usersRouter from "./routes/users.js";
import searchRouter from "./routes/search.js";
import { pool } from "./db.js";
import { FRONTEND_ORIGINS, PORT } from "./config.js";
import { errorHandler, notFound } from "./middleware/errorHandlers.js";
import authRouter from "./routes/auth.js";
import { sessionMiddleware } from "./session.js";
import adminRouter from "./routes/admin.js";
import commentsRouter from "./routes/comments.js";
import reviewsRouter from "./routes/reviews.js";
import favoritesRouter from "./routes/favorites.js";
import cartRouter from "./routes/cart.js";
import checkoutRouter from "./routes/order.js";
import webhooksRouter from "./routes/webhooks.js";
import bookingsRouter from "./routes/bookings.js";
import { apiLimiter } from "./middleware/rateLimiter.js";
import { csrfGuard } from "./middleware/csrfGuard.js";
import helmet from "helmet";
// START OF MIDDLEWARE
export const app = express();

app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
    },
    frameguard: { action: "deny" },
  }),
);

app.use("/api/webhooks", webhooksRouter);

app.use("/api", apiLimiter);

app.use(
  cors({
    origin: FRONTEND_ORIGINS,
    credentials: true,
  }),
);

app.use(csrfGuard);

app.use(express.json());

app.get("/api/health", async (req, res) => {
  await pool.query("SELECT 1");
  return res.json({ status: "ok", database: "ok" });
});

app.use(sessionMiddleware);

// END OF MIDDLEWARE

app.use("/photos", express.static("photos"));
app.use("/api/listings", listingsRouter);
app.use("/api/categories", categoryRouter);
app.use("/api/users", usersRouter);
app.use("/api/search", searchRouter);
app.use("/api/auth", authRouter);
app.use("/api/admin", adminRouter);
app.use("/api/comments", commentsRouter);
app.use("/api/reviews", reviewsRouter);
app.use("/api/favorites", favoritesRouter);
app.use("/api/cart", cartRouter);
app.use("/api/orders", checkoutRouter);
app.use("/api/bookings", bookingsRouter);

app.use(notFound);
app.use(errorHandler);

// Start listening only when this file is executed directly. Keeping app
// creation separate lets automated tests import the Express app safely.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  app.listen(PORT, () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}
