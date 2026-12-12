-- 0003_drop_old_schema_migrations_table.sql
-- Removes schema_migrations: the tracking table of the hand-built runner
-- (scripts/migrate.js), replaced by node-pg-migrate, which tracks runs in
-- pgmigrations. IF EXISTS: new databases built by node-pg-migrate never had it.

-- Up Migration
DROP TABLE IF EXISTS schema_migrations;

-- Down Migration
CREATE TABLE IF NOT EXISTS schema_migrations (
  name TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
