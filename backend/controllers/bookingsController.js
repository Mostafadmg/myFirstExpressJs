import { pool } from "../db.js";
import {
  BOOKING_TIME_ZONE,
  FIRST_SLOT_HOUR,
  LAST_SLOT_HOUR,
  SLOT_MINUTES,
  MAX_DAYS_AHEAD,
} from "../utils/bookingRules.js";

// Loads a listing and checks it can be booked. Sends the error reply itself
// and returns null when it can't, so callers just do: if (!listing) return;
async function loadBookableListing(listingId, res) {
  const result = await pool.query(
    `--sql
      SELECT id, title, type, seller_id AS "sellerId"
      FROM listings
      WHERE id = $1
    `,
    [listingId],
  );
  const listing = result.rows[0];

  if (!listing) {
    res.status(404).json({ message: "Listing not found." });
    return null;
  }
  if (listing.type !== "service") {
    res.status(400).json({ message: "Only services can be booked." });
    return null;
  }
  return listing;
}

// GET /api/listings/:id/availability?date=YYYY-MM-DD
// -> { slots: [{ start, end, isAvailable }] }
export async function getAvailability(req, res) {
  const listingId = Number(req.params.id);
  const { date } = req.validatedQuery;

  const listing = await loadBookableListing(listingId, res);
  if (!listing) return;

  // generate_series builds every slot of that UK day. (date + time) is a local
  // UK time; AT TIME ZONE turns it into a real moment (timestamptz).
  // A slot is available if it's in the future, inside the booking window,
  // and nobody holds a confirmed booking for it.
  const result = await pool.query(
    `--sql
      SELECT
        slot AS "start",
        slot + make_interval(mins => $3::int) AS "end",
        (
          slot > NOW()
          AND slot < NOW() + make_interval(days => $4::int)
          AND NOT EXISTS (
            SELECT 1
            FROM bookings b
            WHERE b.listing_id = $1
              AND b.status = 'confirmed'
              AND b.starts_at = slot
          )
        ) AS "isAvailable"
      FROM generate_series(
        ($2::date + make_time($5::int, 0, 0)) AT TIME ZONE $6,
        ($2::date + make_time($7::int, 0, 0)) AT TIME ZONE $6,
        make_interval(mins => $3::int)
      ) AS slot
      ORDER BY slot
    `,
    [listingId, date, SLOT_MINUTES, MAX_DAYS_AHEAD, FIRST_SLOT_HOUR, BOOKING_TIME_ZONE, LAST_SLOT_HOUR],
  );

  return res.json({ slots: result.rows });
}

// POST /api/bookings  body: { listingId, start, end }
export async function createBooking(req, res) {
  const userId = req.currentUser.id;
  const { listingId, start, end } = req.body;

  const listing = await loadBookableListing(listingId, res);
  if (!listing) return;

  if (listing.sellerId === userId) {
    return res.status(403).json({ message: "You can't book your own service." });
  }

  // Never trust the browser's times: check the slot is a real one.
  const check = await pool.query(
    `--sql
      SELECT
        $2::timestamptz - $1::timestamptz = make_interval(mins => $3::int) AS "rightLength",
        date_trunc('hour', $1::timestamptz AT TIME ZONE $4) = $1::timestamptz AT TIME ZONE $4
          AND EXTRACT(HOUR FROM $1::timestamptz AT TIME ZONE $4) BETWEEN $5::int AND $6::int
          AS "onTheHour",
        $1::timestamptz > NOW() AS "inFuture",
        $1::timestamptz < NOW() + make_interval(days => $7::int) AS "inWindow"
    `,
    [start, end, SLOT_MINUTES, BOOKING_TIME_ZONE, FIRST_SLOT_HOUR, LAST_SLOT_HOUR, MAX_DAYS_AHEAD],
  );
  const slot = check.rows[0];

  if (!slot.rightLength || !slot.onTheHour) {
    return res.status(400).json({ message: "That time isn't one of the bookable slots." });
  }
  if (!slot.inFuture) {
    return res.status(400).json({ message: "That slot is in the past." });
  }
  if (!slot.inWindow) {
    return res.status(400).json({
      message: `Bookings can be made up to ${MAX_DAYS_AHEAD} days ahead.`,
    });
  }

  // No "is it free?" SELECT first: two requests could both see it free.
  // We just INSERT, and the unique index bookings_one_per_slot lets exactly
  // one confirmed booking win. The loser gets error 23505 -> 409.
  try {
    const result = await pool.query(
      `--sql
        INSERT INTO bookings (listing_id, user_id, starts_at, ends_at)
        VALUES ($1, $2, $3, $4)
        RETURNING
          id,
          listing_id AS "listingId",
          starts_at AS "start",
          ends_at AS "end",
          status
      `,
      [listingId, userId, start, end],
    );
    return res.status(201).json({ ...result.rows[0], listingTitle: listing.title });
  } catch (err) {
    if (err.code === "23505" && err.constraint === "bookings_one_per_slot") {
      return res
        .status(409)
        .json({ message: "Sorry, that slot has just been booked. Please pick another time." });
    }
    throw err;
  }
}

// GET /api/bookings/mine -> array of the user's bookings, newest first
export async function getMyBookings(req, res) {
  const result = await pool.query(
    `--sql
      SELECT
        b.id,
        b.listing_id AS "listingId",
        l.title AS "listingTitle",
        b.starts_at AS "start",
        b.ends_at AS "end",
        CASE
          WHEN b.status = 'confirmed' AND b.ends_at <= NOW() THEN 'completed'
          ELSE b.status
        END AS status,
        b.created_at AS "createdAt"
      FROM bookings b
      JOIN listings l ON l.id = b.listing_id
      WHERE b.user_id = $1
      ORDER BY b.starts_at DESC
    `,
    [req.currentUser.id],
  );
  return res.json(result.rows);
}

// POST /api/bookings/:id/cancel
export async function cancelBooking(req, res) {
  const bookingId = Number(req.params.id);
  const userId = req.currentUser.id;

  // One atomic UPDATE: only the owner, only confirmed, only before it starts.
  const result = await pool.query(
    `--sql
      UPDATE bookings
      SET status = 'cancelled', cancelled_at = NOW()
      WHERE id = $1
        AND user_id = $2
        AND status = 'confirmed'
        AND starts_at > NOW()
      RETURNING id, listing_id AS "listingId", starts_at AS "start", ends_at AS "end", status
    `,
    [bookingId, userId],
  );

  if (result.rowCount === 1) {
    return res.json(result.rows[0]);
  }

  // Nothing changed: find out why, for a helpful message.
  // Other people's bookings get 404, so nobody can probe which ids exist (IDOR).
  const existing = await pool.query(
    `SELECT status, starts_at <= NOW() AS "started" FROM bookings WHERE id = $1 AND user_id = $2`,
    [bookingId, userId],
  );
  const booking = existing.rows[0];

  if (!booking) {
    return res.status(404).json({ message: "Booking not found." });
  }
  if (booking.status === "cancelled") {
    return res.status(409).json({ message: "This booking is already cancelled." });
  }
  return res.status(409).json({ message: "Bookings can't be cancelled once they've started." });
}
