-- Cooking method/medium per dish, plus richer macros for condition-driven rules.
ALTER TABLE menu_items
  ADD COLUMN cooking_method text,
  ADD COLUMN cooking_medium text,
  ADD COLUMN fat_g          numeric,
  ADD COLUMN sat_fat_g      numeric,
  ADD COLUMN protein_g      numeric;
