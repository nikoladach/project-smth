-- Drop bilingual menu/venue names and user locale.
-- The app is English-only; the `_el` columns and locale enum are no longer used.
--
-- Existing rows that only carried a Greek name are preserved by copying
-- `name_el` into `name_en` before the column is dropped, so no data is lost
-- during the migration step itself. Operators can re-seed with English-only
-- data afterwards if desired.

BEGIN;

-- Backfill English names from Greek where the English value is missing,
-- so dropping `name_el` cannot leave a menu item with no name at all.
UPDATE menu_items
   SET name_en = name_el
 WHERE name_en IS NULL
   AND name_el IS NOT NULL;

-- Replace the "either name set" check with a stricter "English name required"
-- constraint, then drop the now-redundant column.
ALTER TABLE menu_items DROP CONSTRAINT IF EXISTS menu_item_has_name;
ALTER TABLE menu_items ALTER COLUMN name_en SET NOT NULL;
ALTER TABLE menu_items DROP COLUMN IF EXISTS name_el;

-- Venues already require `name NOT NULL`, so the Greek alias is purely vestigial.
ALTER TABLE venues DROP COLUMN IF EXISTS name_el;

-- The user `locale` column was an `el | en` toggle; with Greek removed there is
-- no per-user setting left to store.
ALTER TABLE users DROP COLUMN IF EXISTS locale;

COMMIT;
