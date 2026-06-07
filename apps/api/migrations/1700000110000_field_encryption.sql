-- Per-user Data-Encryption-Keys (DEKs) for application-layer envelope
-- encryption of sensitive patient-record fields. The DEK is stored ONLY in
-- wrapped (encrypted-under-the-master-KEK) form; the KEK lives in env, never here.
-- ON DELETE CASCADE so account erasure (and test TRUNCATE ... CASCADE) clears keys.
CREATE TABLE user_data_keys (
  user_id     uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  wrapped_dek bytea NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
