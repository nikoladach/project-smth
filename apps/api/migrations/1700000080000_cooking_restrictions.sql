-- Cooking-method / cooking-medium avoidance, both at the profile level (user
-- preferences) and as part of a custom condition (so e.g. "Heart issues v2"
-- could ban deep_fried + butter + lard for everyone who picks it).
ALTER TABLE diet_profiles
  ADD COLUMN avoid_cooking_methods text[] NOT NULL DEFAULT '{}',
  ADD COLUMN avoid_cooking_media   text[] NOT NULL DEFAULT '{}';

ALTER TABLE custom_conditions
  ADD COLUMN banned_cooking_methods text[] NOT NULL DEFAULT '{}',
  ADD COLUMN banned_cooking_media   text[] NOT NULL DEFAULT '{}';
