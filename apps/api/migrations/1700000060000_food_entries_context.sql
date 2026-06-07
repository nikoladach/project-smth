-- Snapshot cooking + allergens + image on each food entry so Today/history
-- views can render the full picture even for quick-add entries that aren't
-- tied to a menu_item, and so the engine has the same inputs available.
ALTER TABLE food_entries
  ADD COLUMN image_url      text,
  ADD COLUMN cooking_method text,
  ADD COLUMN cooking_medium text,
  ADD COLUMN allergens      text[] NOT NULL DEFAULT '{}';
