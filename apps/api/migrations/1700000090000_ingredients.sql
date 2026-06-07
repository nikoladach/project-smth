-- Shared, global ingredient dictionary. Any ingredient typed anywhere (menu
-- items, custom-condition banned lists) is recorded here so every user can
-- search/autocomplete from the same pool, with fuzzy matching for typos.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE ingredients (
  id           uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  -- Stored normalized (lowercased + trimmed) so it stays unique and matches the
  -- engine's case-insensitive ingredient matching.
  name         text NOT NULL UNIQUE,
  usage_count  integer NOT NULL DEFAULT 1,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- Trigram index powers fuzzy "did you mean" search (similarity + ILIKE).
CREATE INDEX ingredients_name_trgm_idx ON ingredients USING GIN (name gin_trgm_ops);
