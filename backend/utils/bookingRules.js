// Opening hours for every bookable service, in one place.
// Slots are one hour long and start on the hour, in UK time, so the server
// (not the browser) decides which times exist. Postgres does the time-zone
// maths with AT TIME ZONE, so clock changes (BST/GMT) are handled correctly.
export const BOOKING_TIME_ZONE = "Europe/London";
export const FIRST_SLOT_HOUR = 9; // first slot 09:00-10:00
export const LAST_SLOT_HOUR = 16; // last slot 16:00-17:00
export const SLOT_MINUTES = 60;
export const MAX_DAYS_AHEAD = 60; // no bookings further ahead than this
