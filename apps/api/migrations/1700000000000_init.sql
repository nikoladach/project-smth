-- Initial schema for Dietary Companion.
-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "citext";
CREATE EXTENSION IF NOT EXISTS "postgis";

-- ---------- Users & auth ----------
CREATE TABLE users (
  id                          uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  email                       citext NOT NULL UNIQUE,
  password_hash               text NOT NULL,
  locale                      text NOT NULL DEFAULT 'el',
  role                        text NOT NULL DEFAULT 'individual',  -- 'individual' | 'caregiver' | 'moderator'
  created_at                  timestamptz NOT NULL DEFAULT now(),
  updated_at                  timestamptz NOT NULL DEFAULT now(),
  deleted_at                  timestamptz,
  gdpr_erasure_requested_at   timestamptz
);
CREATE INDEX users_email_idx ON users (email);

CREATE TABLE sessions (
  id                  uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id             uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash  text NOT NULL,
  expires_at          timestamptz NOT NULL,
  revoked_at          timestamptz,
  user_agent          text,
  ip_hash             text,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);
CREATE INDEX sessions_refresh_token_hash_idx ON sessions (refresh_token_hash);

-- ---------- Diet profile ----------
CREATE TABLE diet_profiles (
  user_id      uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  allergens    text[] NOT NULL DEFAULT '{}',
  conditions   text[] NOT NULL DEFAULT '{}',
  limits       jsonb NOT NULL DEFAULT '{}'::jsonb,
  limit_mode   text NOT NULL DEFAULT 'hard',  -- 'hard' | 'soft'
  updated_at   timestamptz NOT NULL DEFAULT now()
);

-- ---------- Venues (curated: admin / restaurant submitted) ----------
CREATE TABLE venues (
  id                  uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  slug                text UNIQUE,              -- stable key for idempotent seeding
  name                text NOT NULL,
  name_el             text,
  kind                text NOT NULL,            -- 'taverna' | 'restaurant' | 'fast_food' | 'cafe' | 'bar' | 'pub'
  geom                geography(Point, 4326) NOT NULL,
  address             text,
  phone               text,
  website             text,
  submitted_by        uuid REFERENCES users(id) ON DELETE SET NULL,
  moderation_status   text NOT NULL DEFAULT 'approved',  -- 'approved' | 'pending' | 'rejected'
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX venues_geom_idx ON venues USING GIST (geom);
CREATE INDEX venues_kind_idx ON venues (kind);

-- ---------- Menu items ----------
CREATE TABLE menu_items (
  id                  uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  venue_id            uuid NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
  name_el             text,
  name_en             text,
  ingredients         text[] NOT NULL DEFAULT '{}',
  allergens           text[] NOT NULL DEFAULT '{}',
  allergens_declared  boolean NOT NULL DEFAULT false,
  carbs_g             numeric,
  sodium_mg           numeric,
  kcal                numeric,
  sugar_g             numeric,
  confidence          text NOT NULL DEFAULT 'user_submitted',  -- 'verified' | 'user_submitted' | 'inferred'
  submitted_by        uuid REFERENCES users(id) ON DELETE SET NULL,
  moderation_status   text NOT NULL DEFAULT 'approved',
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT menu_item_has_name CHECK (name_el IS NOT NULL OR name_en IS NOT NULL)
);
CREATE INDEX menu_items_venue_id_idx ON menu_items (venue_id);

-- ---------- Check-ins ----------
CREATE TABLE check_ins (
  id                  uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id             uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  venue_id            uuid NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
  occurred_at         timestamptz NOT NULL DEFAULT now(),
  geom                geography(Point, 4326),
  verdict             text NOT NULL,            -- 'safe' | 'caution' | 'unsafe' | 'unknown'
  verdict_reasons     jsonb NOT NULL DEFAULT '[]'::jsonb,
  consumed_item_ids   uuid[] NOT NULL DEFAULT '{}',
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX check_ins_user_id_occurred_at_idx ON check_ins (user_id, occurred_at DESC);

-- ---------- Sharing ----------
CREATE TABLE shares (
  id            uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  sharer_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sharee_email  citext NOT NULL,
  sharee_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  scopes        text[] NOT NULL DEFAULT '{}',  -- 'location' | 'check_ins' | 'alerts'
  status        text NOT NULL DEFAULT 'pending', -- 'pending' | 'active' | 'revoked' | 'expired'
  expires_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  accepted_at   timestamptz,
  revoked_at    timestamptz
);
CREATE INDEX shares_sharer_id_idx ON shares (sharer_id);
CREATE INDEX shares_sharee_email_idx ON shares (sharee_email);
CREATE INDEX shares_sharee_id_idx ON shares (sharee_id);

CREATE TABLE share_events (
  id         uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  share_id   uuid NOT NULL REFERENCES shares(id) ON DELETE CASCADE,
  kind       text NOT NULL,                    -- 'location_read' | 'checkin_read' | 'alert_delivered'
  payload    jsonb NOT NULL DEFAULT '{}'::jsonb,
  ts         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX share_events_share_id_ts_idx ON share_events (share_id, ts DESC);

-- ---------- Consents (GDPR) ----------
CREATE TABLE consents (
  id           uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind         text NOT NULL,                  -- 'gdpr' | 'location_bg' | 'health_data' | 'share'
  version      text NOT NULL,
  granted_at   timestamptz NOT NULL DEFAULT now(),
  revoked_at   timestamptz,
  ip_hash      text,
  user_agent   text
);
CREATE INDEX consents_user_id_kind_idx ON consents (user_id, kind);

-- ---------- Audit log ----------
CREATE TABLE audit_log (
  id              bigserial PRIMARY KEY,
  actor_user_id   uuid REFERENCES users(id) ON DELETE SET NULL,
  action          text NOT NULL,
  target_kind     text,
  target_id       uuid,
  payload         jsonb NOT NULL DEFAULT '{}'::jsonb,
  ts              timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_actor_user_id_ts_idx ON audit_log (actor_user_id, ts DESC);
CREATE INDEX audit_log_target_idx ON audit_log (target_kind, target_id);

-- ---------- Touch-updated_at triggers ----------
CREATE OR REPLACE FUNCTION touch_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER users_touch_updated_at        BEFORE UPDATE ON users        FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER venues_touch_updated_at       BEFORE UPDATE ON venues       FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER menu_items_touch_updated_at   BEFORE UPDATE ON menu_items   FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER diet_profiles_touch_updated_at BEFORE UPDATE ON diet_profiles FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
