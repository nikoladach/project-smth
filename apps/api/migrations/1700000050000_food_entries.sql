-- Daily food log. Each entry is a single thing the user ate, either tied to a
-- menu_item (from a restaurant in the app) or free-text (eaten elsewhere).
-- Macros are snapshotted at log time so editing the source menu item later
-- doesn't retroactively change history.
CREATE TABLE food_entries (
  id            uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  consumed_at   timestamptz NOT NULL DEFAULT now(),
  meal          text NOT NULL CHECK (meal IN ('breakfast', 'lunch', 'dinner', 'snack')),
  servings      numeric NOT NULL DEFAULT 1.0 CHECK (servings > 0 AND servings <= 20),
  menu_item_id  uuid REFERENCES menu_items(id) ON DELETE SET NULL,
  venue_id      uuid REFERENCES venues(id) ON DELETE SET NULL,
  name          text NOT NULL,
  carbs_g       numeric,
  sodium_mg     numeric,
  kcal          numeric,
  sugar_g       numeric,
  fat_g         numeric,
  sat_fat_g     numeric,
  protein_g     numeric,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX food_entries_user_id_consumed_at_idx ON food_entries (user_id, consumed_at DESC);
