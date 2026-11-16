import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { pool } from "./db.js";
import { SESSION_SECRET } from "./config.js";

const PostgreSQLStore = connectPgSimple(session);

const sessionStore = new PostgreSQLStore({
  pool,
  tableName: "user_sessions",
  createTableIfMissing: false,
});

export const sessionMiddleware = session({
  store: sessionStore,
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 1000 * 60 * 60 * 24 * 7,
  },
});
