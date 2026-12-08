import { pool } from "../db.js";

export async function getAllUsers(req, res) {
  const { page, limit } = req.validatedQuery;
  const offset = (page - 1) * limit;

  const sql = `--sql
    SELECT
      id,
      name,
      role,
      location,
      avatar_path,
      email,
      is_banned AS "isBanned"
    FROM
      users
    ORDER BY
      id
    LIMIT
      $1
    OFFSET
      $2
  `;

  const countSql = `--sql
    SELECT
      count(*)::int AS total
    FROM
      users
  `;
  const totalResults = await pool.query(countSql);

  const total = totalResults.rows[0].total;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const result = await pool.query(sql, [limit, offset]);

  const users = result.rows;

  return res.json({ users, totalPages });
}

export async function updateUserRole(req, res) {
  const id = Number(req.params.id);

  if (id === Number(req.session.userId)) {
    return res.status(400).json({ message: "You cannot update your own role." });
  }

  const role = req.validatedRole.role;

  const sql = `--sql
    UPDATE users
    SET ROLE = $1
    WHERE
      id = $2
    RETURNING
      id,
      name,
      role,
      email,
      is_banned AS "isBanned"
  `;

  const result = await pool.query(sql, [role, id]);

  if (!result.rows[0]) {
    return res
      .status(404)
      .json({ message: "Role Update did not update, please check if user exist!" });
  }

  return res.json(result.rows[0]);
}

export async function setUserBan(req, res) {
  const id = Number(req.params.id);

  if (id === Number(req.session.userId)) {
    return res.status(400).json({ message: "You cannot ban yourself" });
  }

  const isBanned = req.validatedIsBanned.isBanned;

  const sql = `--sql
    UPDATE users
    SET
      is_banned = $1
    WHERE
      id = $2
    RETURNING
      id,
      name,
      role,
      email,
      is_banned AS "isBanned"
  `;

  const result = await pool.query(sql, [isBanned, id]);

  if (!result.rows[0]) {
    return res
      .status(404)
      .json({ message: "ban update did not go through, check if user exist" });
  }

  return res.json(result.rows[0]);
}

// GET /api/admin/stats
// Every number comes from the database in ONE round trip: each scalar
// subquery runs COUNT/SUM server-side, so we never download rows to count them.
export async function getPlatformStats(req, res) {
  const sql = `--sql
    SELECT
      (SELECT COUNT(*)::int FROM users) AS "totalUsers",
      (SELECT COUNT(*)::int FROM users WHERE is_banned) AS "bannedUsers",
      (SELECT COUNT(*)::int FROM listings) AS "totalListings",
      (SELECT COUNT(*)::int FROM comments) AS "totalComments",
      (SELECT COUNT(*)::int FROM reviews) AS "totalReviews",
      -- Real sales only: pending (unpaid), cancelled and refunded orders are not revenue.
      (SELECT COUNT(*)::int FROM orders
         WHERE status IN ('paid', 'shipped', 'completed')) AS "totalOrders",
      (SELECT COALESCE(SUM(total_cents), 0)::int FROM orders
         WHERE status IN ('paid', 'shipped', 'completed')) AS "revenueCents"
  `;

  const result = await pool.query(sql);

  return res.json(result.rows[0]);
}

// GET /api/admin/listings?page=&limit=
export async function getAllListingsForModeration(req, res) {
  const { page, limit } = req.validatedQuery;
  const offset = (page - 1) * limit;

  const sql = `--sql
    SELECT
      listings.id,
      listings.title,
      listings.price AS "priceInCents",
      listings.type,
      listings.created_at AS "createdAt",
      listings.seller_id AS "sellerId",
      users.name AS "sellerName",
      categories.name AS category
    FROM
      listings
      JOIN users ON users.id = listings.seller_id
      JOIN categories ON categories.id = listings.category_id
    ORDER BY
      listings.created_at DESC,
      listings.id DESC
    LIMIT
      $1
    OFFSET
      $2
  `;

  const countResult = await pool.query("SELECT COUNT(*)::int AS total FROM listings");
  const total = countResult.rows[0].total;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const result = await pool.query(sql, [limit, offset]);

  return res.json({ listings: result.rows, total, totalPages });
}
