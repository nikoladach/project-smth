-- Lets a user review a caregiver's edit to their diet profile from the access
-- log: when the edit was reviewed and what the user decided about it.
ALTER TABLE share_events
  ADD COLUMN reviewed_at   timestamptz,
  ADD COLUMN review_action text;   -- 'approved' | 'reverted'
