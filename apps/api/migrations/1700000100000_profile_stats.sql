-- "About you" stats used to recommend daily calorie/macro targets (goal-based).
-- Not used by the safety engine; all nullable.
ALTER TABLE diet_profiles
  ADD COLUMN height_cm      numeric,
  ADD COLUMN weight_kg      numeric,
  ADD COLUMN age            integer,
  ADD COLUMN sex            text,   -- 'male' | 'female' (biological, for BMR)
  ADD COLUMN activity_level text,   -- 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active'
  ADD COLUMN goal           text;   -- 'lose_weight' | 'gain_muscle' | 'maintain'
