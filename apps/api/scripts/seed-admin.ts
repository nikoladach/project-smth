/* eslint-disable no-console */
// idempotent seed for the single admin account, there is exactly one admin in the system and its created only here, never via the API
// re-running resets the password + role so it cant drift
//
// usage: `pnpm --filter @app/api seed:admin`
import 'dotenv/config';
import { pool } from '../src/db.js';
import { hashPassword } from '../src/auth/passwords.js';

const ADMIN_EMAIL = 'admin@gmail.com';
const ADMIN_PASSWORD = 'random123!';

async function main() {
  const password_hash = await hashPassword(ADMIN_PASSWORD);
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO users (email, password_hash, role)
     VALUES ($1, $2, 'admin')
     ON CONFLICT (email) DO UPDATE
       SET role = 'admin',
           password_hash = EXCLUDED.password_hash,
           deleted_at = NULL
     RETURNING id`,
    [ADMIN_EMAIL, password_hash],
  );
  const id = rows[0]!.id;
  // mirror createUserTx, make sure a diet profile row exists so /me never 500s
  await pool.query(
    `INSERT INTO diet_profiles (user_id, allergens, conditions, limits, limit_mode)
     VALUES ($1, '{}', '{}', '{}'::jsonb, 'hard')
     ON CONFLICT (user_id) DO NOTHING`,
    [id],
  );
  console.log(`Admin ready: ${ADMIN_EMAIL} (id ${id})`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
