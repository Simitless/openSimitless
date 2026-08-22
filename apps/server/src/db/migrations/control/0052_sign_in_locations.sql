-- B60: where an account signed in from last, and nothing before that.
--
-- Impossible travel needs exactly two points: the previous one and this one.
-- Keeping a longer trail would be assembling a movement history of somebody's
-- life to answer a question that only ever compares two rows, so this table is
-- one row per account, overwritten on every sign-in.
--
-- The coordinates are a GeoIP estimate — a city centroid at best, and null
-- entirely unless the operator configured a provider (GEOIP_PROVIDER, off by
-- default). They are never a device location.
CREATE TABLE IF NOT EXISTS sign_in_locations (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  country text,
  latitude double precision,
  longitude double precision,
  at timestamptz NOT NULL DEFAULT now()
);
