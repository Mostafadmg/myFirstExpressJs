import { pool } from "../db.js";
import { createHash, randomBytes } from "node:crypto";
import { sendPasswordResetEmail } from "../services/emailService.js";
import { FRONTEND_ORIGIN } from "../config.js";
import argon2 from "argon2";

const RESET_REPLY = {
  message: "If an account exists for that email, we have sent a password reset link.",
};

export async function forgotPassword(req, res) {
  const email = String(req.body.email ?? "")
    .trim()
    .toLowerCase();

  const result = await pool.query(
    `--sql
      SELECT
        id,
        email
      FROM
        users
      WHERE
        email = $1
    `,
    [email],
  );

  const user = result.rows[0];

  if (!user) {
    return res.json(RESET_REPLY);
  }

  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");

  await pool.query(
    `--sql
      INSERT INTO
        password_reset_tokens (user_id, token_hash, expires_at)
      VALUES
        ($1, $2, NOW() + INTERVAL '30 minutes')
    `,
    [user.id, tokenHash],
  );

  const link = `${FRONTEND_ORIGIN}/reset-password?token=${token}`;

  // If the email provider fails, log it but still send the same reply.
  // A 500 here (and a 200 for unknown emails) would reveal which emails have accounts.
  try {
    await sendPasswordResetEmail(user.email, link);
  } catch (err) {
    console.error("Password reset email failed:", err.message);
  }

  return res.json(RESET_REPLY);
}

export async function resetPassword(req, res) {
  const { token, newPassword } = req.body;

  // typeof checks: a JSON body could send an array or object instead of text.
  // The 128 cap stops someone making argon2 hash a huge "password" to burn CPU.
  if (
    typeof token !== "string" ||
    typeof newPassword !== "string" ||
    !token ||
    newPassword.length < 8 ||
    newPassword.length > 128
  ) {
    return res.status(400).json({
      message: "A valid link and a password of 8 to 128 characters are required.",
    });
  }

  const tokenHash = createHash("sha256").update(token).digest("hex");

  const passwordHash = await argon2.hash(newPassword);

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const claimed = await client.query(
      `--sql
        UPDATE password_reset_tokens
        SET
          used_at = NOW()
        WHERE
          token_hash = $1
          AND used_at IS NULL
          AND expires_at > NOW()
        RETURNING
          user_id
      `,
      [tokenHash],
    );

    if (claimed.rowCount === 0) {
      await client.query("ROLLBACK");
      return res
        .status(400)
        .json({ message: "This reset link is invalid or has expired." });
    }

    const userId = claimed.rows[0].user_id;

    await client.query(
      `--sql
        UPDATE users
        SET
          password_hash = $1
        WHERE
          id = $2
      `,
      [passwordHash, userId],
    );

    await client.query(
      `--sql
        DELETE FROM password_reset_tokens
        WHERE
          user_id = $1
          AND used_at IS NULL
      `,
      [userId],
    );

    await client.query(
      `--sql
        DELETE FROM user_sessions
        WHERE
          sess ->> 'userId' = $1
      `,
      [String(userId)],
    );

    await client.query("COMMIT");
    return res.json({ message: "Your password has been updated. Please log in." });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
