-- User-defined medical conditions and allergens. Each row starts as user-local
-- (visible only to its creator) and becomes globally visible after admin
-- approval. The engine treats local + globally-approved identically for the
-- owning user; other users only see globally-approved ones.

CREATE TABLE custom_conditions (
  id                       uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  created_by               uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name                     text NOT NULL,
  notes                    text,
  -- Numeric limits stored as a flat jsonb: same shape as DietLimits + condition
  -- defaults. Engine merges them into the user's effective limits when applied.
  limits                   jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- Plain-text ingredient names to ban (PKU-style "Contains feta → unsafe").
  banned_ingredients       text[] NOT NULL DEFAULT '{}',
  -- Extra strings the engine treats like additional allergens, matched
  -- case-insensitively against menu item ingredients + declared allergens.
  banned_allergen_aliases  text[] NOT NULL DEFAULT '{}',
  status                   text NOT NULL DEFAULT 'pending'
                             CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by              uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at              timestamptz,
  review_notes             text,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX custom_conditions_created_by_idx ON custom_conditions (created_by);
CREATE INDEX custom_conditions_status_idx ON custom_conditions (status);

CREATE TABLE custom_allergens (
  id            uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  created_by    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name          text NOT NULL,
  notes         text,
  status        text NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at   timestamptz,
  review_notes  text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX custom_allergens_created_by_idx ON custom_allergens (created_by);
CREATE INDEX custom_allergens_status_idx ON custom_allergens (status);

-- Diet-profile links. Stored as id arrays on the profile so the data layer
-- mirrors the existing built-in allergens/conditions arrays.
ALTER TABLE diet_profiles
  ADD COLUMN custom_condition_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN custom_allergen_ids  uuid[] NOT NULL DEFAULT '{}';

CREATE TRIGGER custom_conditions_touch BEFORE UPDATE ON custom_conditions
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER custom_allergens_touch BEFORE UPDATE ON custom_allergens
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
