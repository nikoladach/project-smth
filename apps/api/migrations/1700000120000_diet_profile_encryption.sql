-- Envelope-encrypt the sensitive diet-profile fields (diagnoses, allergens,
-- limits, body stats) into a single column under the owner's DEK.
--
-- The legacy plaintext columns are kept (nullable) for a smooth transition:
-- reads fall back to them when `sensitive` is null (un-backfilled rows), and
-- the backfill script (encrypt:backfill) populates `sensitive` then clears them.
-- Operational columns (limit_mode, custom_*_ids, updated_at) stay plaintext —
-- custom ids are opaque UUIDs needed for joins and reveal no content.
ALTER TABLE diet_profiles ADD COLUMN sensitive text;
