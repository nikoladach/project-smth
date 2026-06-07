/* eslint-disable no-console */
// one-off backfill, encrypt any pre-existing plaintext `notes` on custom conditions / allergens under each owner's DEK
// idempotent cuz rows already in `enc.v1.` form are skipped, so its safe to re-run
//
// usage: `pnpm --filter @app/api encrypt:backfill`
// (for the test DB, prefix with the test DATABASE_URL)
import 'dotenv/config';
import { pool } from '../src/db.js';
import { encryptFor, isEncrypted } from '../src/crypto/envelope.js';

async function backfillTable(table: 'custom_conditions' | 'custom_allergens'): Promise<number> {
  const { rows } = await pool.query<{ id: string; created_by: string; notes: string }>(
    `SELECT id, created_by, notes FROM ${table} WHERE notes IS NOT NULL`,
  );
  let migrated = 0;
  for (const r of rows) {
    if (isEncrypted(r.notes)) continue;
    const enc = await encryptFor(r.created_by, r.notes);
    await pool.query(`UPDATE ${table} SET notes = $1 WHERE id = $2`, [enc, r.id]);
    migrated++;
  }
  console.log(`  ${table}: encrypted ${migrated}/${rows.length} note(s)`);
  return migrated;
}

async function backfillDietProfiles(): Promise<number> {
  // rows not yet migrated have sensitive IS NULL with data still in the legacy plaintext columns
  // move it into the encrypted column and clear the plaintext
  const { rows } = await pool.query<{
    user_id: string;
    allergens: string[];
    conditions: string[];
    limits: Record<string, number>;
    avoid_cooking_methods: string[];
    avoid_cooking_media: string[];
    height_cm: number | null;
    weight_kg: number | null;
    age: number | null;
    sex: string | null;
    activity_level: string | null;
    goal: string | null;
  }>(
    `SELECT user_id, allergens, conditions, limits,
            avoid_cooking_methods, avoid_cooking_media,
            height_cm::float8 AS height_cm, weight_kg::float8 AS weight_kg,
            age, sex, activity_level, goal
     FROM diet_profiles WHERE sensitive IS NULL`,
  );
  let migrated = 0;
  for (const r of rows) {
    const payload = {
      allergens: r.allergens ?? [],
      conditions: r.conditions ?? [],
      limits: r.limits ?? {},
      avoid_cooking_methods: r.avoid_cooking_methods ?? [],
      avoid_cooking_media: r.avoid_cooking_media ?? [],
      height_cm: r.height_cm,
      weight_kg: r.weight_kg,
      age: r.age,
      sex: r.sex,
      activity_level: r.activity_level,
      goal: r.goal,
    };
    const sensitive = await encryptFor(r.user_id, JSON.stringify(payload));
    await pool.query(
      `UPDATE diet_profiles
         SET sensitive = $1,
             allergens = '{}', conditions = '{}', limits = '{}'::jsonb,
             avoid_cooking_methods = '{}', avoid_cooking_media = '{}',
             height_cm = NULL, weight_kg = NULL, age = NULL, sex = NULL,
             activity_level = NULL, goal = NULL
       WHERE user_id = $2`,
      [sensitive, r.user_id],
    );
    migrated++;
  }
  console.log(`  diet_profiles: encrypted ${migrated}/${rows.length} profile(s)`);
  return migrated;
}

async function main(): Promise<void> {
  console.log('Backfilling field encryption…');
  await backfillTable('custom_conditions');
  await backfillTable('custom_allergens');
  await backfillDietProfiles();
  console.log('Done.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
