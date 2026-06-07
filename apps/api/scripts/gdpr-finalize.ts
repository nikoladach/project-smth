/* eslint-disable no-console */
// GDPR hard-delete worker, runs on a daily cron
//
// for every user whose erasure was requested >= 30 days ago, deletes the rows thats still around (diet_profiles, check_ins, consents, sessions) and delets the audit_log entries that reference the user
//
// usage: `pnpm --filter @app/api gdpr:finalize`
import 'dotenv/config';
import { pool } from '../src/db.js';

const GRACE_DAYS = 30;

async function finalize(): Promise<void> {
  const { rows: due } = await pool.query<{ id: string }>(
    `SELECT id FROM users
     WHERE deleted_at IS NOT NULL
       AND gdpr_erasure_requested_at IS NOT NULL
       AND gdpr_erasure_requested_at < now() - ($1 || ' days')::interval`,
    [GRACE_DAYS],
  );

  if (due.length === 0) {
    console.log('No users due for hard-delete.');
    return;
  }

  console.log(`Finalising ${due.length} erasure request(s)…`);
  for (const u of due) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // pseudonymise the audit log, keep the row as a security record but null out the FK
      await client.query(
        `UPDATE audit_log SET actor_user_id = NULL, payload = '{}'::jsonb
         WHERE actor_user_id = $1`,
        [u.id],
      );
      // cascades handle the rest (diet_profiles, sessions, check_ins, consents, shares, share_events via shares, push_tokens, current_locations)
      await client.query('DELETE FROM users WHERE id = $1', [u.id]);
      await client.query(
        `INSERT INTO audit_log (actor_user_id, action, target_kind, target_id, payload)
         VALUES (NULL, 'gdpr_erasure_finalised', 'user', $1, '{}'::jsonb)`,
        [u.id],
      );
      await client.query('COMMIT');
      console.log(`  ✓ ${u.id}`);
    } catch (err) {
      await client.query('ROLLBACK');
      console.error(`  ✗ ${u.id}:`, err);
    } finally {
      client.release();
    }
  }
}

finalize()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
