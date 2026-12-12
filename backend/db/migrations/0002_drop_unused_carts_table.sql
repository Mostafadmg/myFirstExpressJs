-- 0002_drop_unused_carts_table.sql
-- Removes "carts": an empty leftover table (no columns, no rows, nothing
-- references it) that existed in the dev database but in no schema file.
-- The real cart lives in cart_items.
--
-- IF EXISTS: a brand-new database built from 0001 never had "carts",
-- so this must not fail there.

-- Up Migration
DROP TABLE IF EXISTS carts;

-- Down Migration
CREATE TABLE IF NOT EXISTS carts ();
