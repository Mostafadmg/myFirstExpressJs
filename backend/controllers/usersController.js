import path from "node:path";
import { unlink } from "node:fs/promises";
import { pool } from "../db.js";
import { photoUrl } from "../config.js";

function toPublicUser(user) {
  return {
    id: user.id,
    name: user.name,
    role: user.role,
    bio: user.bio,
    location: user.location,
    avatarUrl: user.avatar_path ? photoUrl(user.avatar_path) : null,
    coverPhotoUrl: user.cover_photo_path ? photoUrl(user.cover_photo_path) : null,
  };
}

export async function getUser(req, res) {
  const id = req.params.id;

  const sql = `--sql
    SELECT
      *
    FROM
      users
    WHERE
      id = $1
  `;

  const result = await pool.query(sql, [id]);
  const user = result.rows[0];

  if (!user) {
    return res.status(404).json({ message: "User not found." });
  }

  return res.json(toPublicUser(user));
}

// PATCH /api/users/:id   body: { name?, bio?, location? }
export async function updateProfile(req, res) {
  const { name, bio, location } = req.body;

  // "Was this key sent?" is not the same as "is it null?": null means CLEAR.
  const hasBio = Object.hasOwn(req.body, "bio");
  const hasLocation = Object.hasOwn(req.body, "location");

  try {
    const result = await pool.query(
      `--sql
        UPDATE users
        SET
          name = COALESCE($1, name),
          bio = CASE WHEN $2 THEN $3 ELSE bio END,
          location = CASE WHEN $4 THEN $5 ELSE location END
        WHERE
          id = $6
        RETURNING
          *
      `,
      [name ?? null, hasBio, bio ?? null, hasLocation, location ?? null, req.params.id],
    );

    return res.json(toPublicUser(result.rows[0]));
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ message: "That name is already taken." });
    }
    throw error;
  }
}

// Old uploads are removed, but only files WE created (uuid names). The seeded
// demo images are never deleted.
async function removeOldUpload(filePath) {
  if (!filePath) return;
  const uuidName = /^[0-9a-f-]{36}\.(jpg|png|webp|gif)$/;
  if (!uuidName.test(path.basename(filePath))) return;

  const root = path.resolve("photos");
  const absolute = path.resolve(root, filePath);
  if (!absolute.startsWith(`${root}${path.sep}`)) return;

  await unlink(absolute).catch(() => {});
}

function saveImage(column, folder, responseKey) {
  return async function (req, res) {
    if (!req.file) {
      return res.status(400).json({ message: "No image was uploaded." });
    }

    const newPath = `${folder}/${req.file.filename}`;

    const old = await pool.query(`SELECT ${column} AS "oldPath" FROM users WHERE id = $1`, [
      req.params.id,
    ]);

    await pool.query(`UPDATE users SET ${column} = $1 WHERE id = $2`, [newPath, req.params.id]);
    await removeOldUpload(old.rows[0]?.oldPath);

    return res.json({ [responseKey]: photoUrl(newPath) });
  };
}

// POST /api/users/:id/avatar        (field "avatar")
export const uploadAvatar = saveImage("avatar_path", "profiles/avatars", "avatarUrl");
// POST /api/users/:id/cover-photo   (field "coverPhoto")
export const uploadCoverPhoto = saveImage("cover_photo_path", "profiles/covers", "coverPhotoUrl");

// POST /api/users/:id/follow   (idempotent)
export async function followUser(req, res) {
  const targetId = Number(req.params.id);

  if (targetId === req.currentUser.id) {
    return res.status(400).json({ message: "You cannot follow yourself." });
  }

  const target = await pool.query("SELECT id FROM users WHERE id = $1", [targetId]);
  if (!target.rows[0]) {
    return res.status(404).json({ message: "User not found." });
  }

  const result = await pool.query(
    `--sql
      INSERT INTO
        follows (follower_id, following_id)
      VALUES
        ($1, $2)
      ON CONFLICT DO NOTHING
    `,
    [req.currentUser.id, targetId],
  );

  return res.status(result.rowCount === 1 ? 201 : 200).json({ following: true });
}

// DELETE /api/users/:id/follow   (idempotent)
export async function unfollowUser(req, res) {
  await pool.query("DELETE FROM follows WHERE follower_id = $1 AND following_id = $2", [
    req.currentUser.id,
    req.params.id,
  ]);

  return res.json({ following: false });
}

function userList(join, where) {
  return async function (req, res) {
    const target = await pool.query("SELECT id FROM users WHERE id = $1", [req.params.id]);
    if (!target.rows[0]) {
      return res.status(404).json({ message: "User not found." });
    }

    const result = await pool.query(
      `--sql
        SELECT
          users.id,
          users.name,
          users.location,
          users.avatar_path
        FROM
          follows
          JOIN users ON users.id = follows.${join}
        WHERE
          follows.${where} = $1
        ORDER BY
          follows.created_at DESC
      `,
      [req.params.id],
    );

    return res.json(
      result.rows.map((row) => ({
        id: row.id,
        name: row.name,
        location: row.location,
        avatarUrl: row.avatar_path ? photoUrl(row.avatar_path) : null,
      })),
    );
  };
}

// GET /api/users/:id/followers  -> people who follow :id
export const getFollowers = userList("follower_id", "following_id");
// GET /api/users/:id/following  -> people :id follows
export const getFollowing = userList("following_id", "follower_id");
