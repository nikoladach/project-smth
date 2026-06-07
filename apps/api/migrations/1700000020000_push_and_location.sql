-- Device push tokens (Expo) and last-known location for live sharing.

CREATE TABLE push_tokens (
  id           uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expo_token   text NOT NULL UNIQUE,
  platform     text NOT NULL CHECK (platform IN ('ios', 'android', 'web')),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_tokens_user_id_idx ON push_tokens (user_id);

CREATE TABLE current_locations (
  user_id     uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  geom        geography(Point, 4326) NOT NULL,
  accuracy_m  numeric,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX current_locations_geom_idx ON current_locations USING GIST (geom);
