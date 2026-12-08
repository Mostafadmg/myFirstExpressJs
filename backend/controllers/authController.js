import * as argon2 from "argon2";
import { pool } from "../db.js";

// A real argon2 hash of a throwaway password, made once at startup. When a login
// email doesn't exist we still verify against this, so "no such email" takes as
// long as "wrong password" and response times can't reveal which emails exist.
const DUMMY_PASSWORD_HASH = await argon2.hash("not-a-real-password-just-for-timing");

export async function register(req, res) {
  const { name, email, password } = req.body;

  const existingUser = await pool.query("SELECT id FROM users WHERE email = $1", [email]);

  if (existingUser.rows.length > 0) {
    return res.status(409).json({
      message: "An account with this email already exists. Please try logging in.",
    });
  }

  const passwordHash = await argon2.hash(password);

  let result;
  try {
    result = await pool.query(
      `INSERT INTO users (name, role, email, password_hash)
     VALUES ($1, 'buyer', $2, $3)
     RETURNING id, name, role, email`,
      [name, email, passwordHash],
    );
  } catch (err) {
    // 23505 = a UNIQUE rule said no. Turn it into a clear 409 instead of a 500.
    if (err.code === "23505" && err.constraint === "users_name_key") {
      return res.status(409).json({
        message: "That display name is already taken. Please choose another.",
      });
    }
    // Two sign-ups with the same email at the same moment can both pass the
    // check above; the database rule still stops the second one.
    if (err.code === "23505" && err.constraint === "users_email_key") {
      return res.status(409).json({
        message: "An account with this email already exists. Please try logging in.",
      });
    }
    throw err;
  }

  const user = result.rows[0];

  req.session.regenerate((error) => {
    if (error) {
      return res.status(500).json({
        message: "Account created, but could not log in. Please log in.",
      });
    }

    req.session.userId = user.id;

    return res.status(201).json({ user });
  });
}

export async function getCurrentUser(req, res) {
  if (!req.session.userId) {
    return res.status(401).json({ message: "You are not logged in." });
  }

  const result = await pool.query(
    `--sql
      SELECT
        id,
        name,
        role,
        email,
        is_banned AS "isBanned"
      FROM
        users
      WHERE
        id = $1
    `,
    [req.session.userId],
  );

  const user = result.rows[0];
  if (!user) {
    return res.status(401).json({ message: "You are not logged in." });
  }

  if (user.isBanned) {
    return req.session.destroy(() => {
      res.clearCookie("connect.sid");
      return res.status(401).json({ message: "This account has been banned." });
    });
  }

  return res.json({
    id: user.id,
    name: user.name,
    role: user.role,
    email: user.email,
  });
}

export async function login(req, res) {
  const { email, password } = req.body;

  const result = await pool.query(
    `--sql
      SELECT
        id,
        name,
        role,
        email,
        password_hash,
        is_banned AS "isBanned"
      FROM
        users
      WHERE
        email = $1
    `,
    [email],
  );

  const user = result.rows[0];

  // Always run the slow argon2 check, even with no user (against the dummy hash),
  // so both failure paths take the same time.
  const passwordMatches = await argon2.verify(
    user ? user.password_hash : DUMMY_PASSWORD_HASH,
    password,
  );

  if (!user || !passwordMatches) {
    return res.status(401).json({ message: "Email or password is incorrect" });
  }

  // Checked only AFTER the password is verified, so strangers cannot use the
  // login form to discover which emails belong to banned accounts.
  if (user.isBanned) {
    return res.status(403).json({ message: "This account has been banned." });
  }

  req.session.regenerate((error) => {
    if (error) {
      return res.status(500).json({
        message: "Could not log in.",
      });
    }

    req.session.userId = user.id;

    return res.json({
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        email: user.email,
      },
    });
  });
}

export async function logout(req, res) {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({ message: "Could not log out." });
    }

    res.clearCookie("connect.sid");
    return res.json({ message: "Logged out." });
  });
}
