import type { CustomAllergen, CustomCondition, DietProfile } from '@app/shared';
import { decryptFor, encryptFor } from '../crypto/envelope.js';
import { pool } from '../db.js';
import {
  getCustomAllergensByIds,
  getCustomConditionsByIds,
  type CustomAllergenRow,
  type CustomConditionRow,
} from '../custom/repo.js';

export interface DietProfileRow {
  user_id: string;
  allergens: string[];
  conditions: string[];
  limits: Record<string, number>;
  limit_mode: 'hard' | 'soft';
  custom_condition_ids: string[];
  custom_allergen_ids: string[];
  avoid_cooking_methods: string[];
  avoid_cooking_media: string[];
  height_cm: number | null;
  weight_kg: number | null;
  age: number | null;
  sex: string | null;
  activity_level: string | null;
  goal: string | null;
  updated_at: Date;
}

// the sensitive (patient-record) fields of a diet profile, encrypted at rest in the sensitive column under the owner's DEK
// operational columns (limit_mode, custom_*_ids, updated_at) stay plaintext
interface SensitivePayload {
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
}

// row of operational columns + the legacy plaintext columns (used only as a fallback for rows not yet backfilled)
// numeric columns come back as strings from pg so we cast to float8 so theyre numbers
interface RawProfileRow extends SensitivePayload {
  user_id: string;
  sensitive: string | null;
  limit_mode: 'hard' | 'soft';
  custom_condition_ids: string[];
  custom_allergen_ids: string[];
  updated_at: Date;
}

const SELECT_COLS = `user_id, sensitive, limit_mode,
  custom_condition_ids, custom_allergen_ids, updated_at,
  allergens, conditions, limits, avoid_cooking_methods, avoid_cooking_media,
  height_cm::float8 AS height_cm, weight_kg::float8 AS weight_kg, age, sex, activity_level, goal`;

function assemble(r: RawProfileRow, s: SensitivePayload): DietProfileRow {
  return {
    user_id: r.user_id,
    allergens: s.allergens,
    conditions: s.conditions,
    limits: s.limits,
    limit_mode: r.limit_mode,
    custom_condition_ids: r.custom_condition_ids,
    custom_allergen_ids: r.custom_allergen_ids,
    avoid_cooking_methods: s.avoid_cooking_methods,
    avoid_cooking_media: s.avoid_cooking_media,
    height_cm: s.height_cm,
    weight_kg: s.weight_kg,
    age: s.age,
    sex: s.sex,
    activity_level: s.activity_level,
    goal: s.goal,
    updated_at: r.updated_at,
  };
}

// pull the sensitive fields straight off the legacy plaintext columns (only for rows written before encryption / not yet backfilled)
function legacyPayload(r: RawProfileRow): SensitivePayload {
  return {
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
}

export async function getDietProfile(userId: string): Promise<DietProfileRow | null> {
  const { rows } = await pool.query<RawProfileRow>(
    `SELECT ${SELECT_COLS} FROM diet_profiles WHERE user_id = $1`,
    [userId],
  );
  const r = rows[0];
  if (!r) return null;
  const s: SensitivePayload = r.sensitive
    ? (JSON.parse(await decryptFor(userId, r.sensitive)) as SensitivePayload)
    : legacyPayload(r);
  return assemble(r, s);
}

export interface UpsertDietProfileArgs extends DietProfile {
  custom_condition_ids?: string[];
  custom_allergen_ids?: string[];
}

export async function upsertDietProfile(
  userId: string,
  profile: UpsertDietProfileArgs,
): Promise<DietProfileRow> {
  const payload: SensitivePayload = {
    allergens: profile.allergens,
    conditions: profile.conditions,
    limits: profile.limits as Record<string, number>,
    avoid_cooking_methods: profile.avoid_cooking_methods ?? [],
    avoid_cooking_media: profile.avoid_cooking_media ?? [],
    height_cm: profile.height_cm ?? null,
    weight_kg: profile.weight_kg ?? null,
    age: profile.age ?? null,
    sex: profile.sex ?? null,
    activity_level: profile.activity_level ?? null,
    goal: profile.goal ?? null,
  };
  const sensitive = await encryptFor(userId, JSON.stringify(payload));
  // write the ciphertext and explicitly CLEAR the legacy plaintext columns so no sensitive data is left at rest in them
  const { rows } = await pool.query<{
    user_id: string;
    limit_mode: 'hard' | 'soft';
    custom_condition_ids: string[];
    custom_allergen_ids: string[];
    updated_at: Date;
  }>(
    `INSERT INTO diet_profiles
       (user_id, sensitive, limit_mode, custom_condition_ids, custom_allergen_ids,
        allergens, conditions, limits, avoid_cooking_methods, avoid_cooking_media,
        height_cm, weight_kg, age, sex, activity_level, goal)
     VALUES ($1, $2, $3, $4, $5,
             '{}', '{}', '{}'::jsonb, '{}', '{}',
             NULL, NULL, NULL, NULL, NULL, NULL)
     ON CONFLICT (user_id) DO UPDATE
       SET sensitive = EXCLUDED.sensitive,
           limit_mode = EXCLUDED.limit_mode,
           custom_condition_ids = EXCLUDED.custom_condition_ids,
           custom_allergen_ids = EXCLUDED.custom_allergen_ids,
           allergens = '{}', conditions = '{}', limits = '{}'::jsonb,
           avoid_cooking_methods = '{}', avoid_cooking_media = '{}',
           height_cm = NULL, weight_kg = NULL, age = NULL, sex = NULL,
           activity_level = NULL, goal = NULL,
           updated_at = now()
     RETURNING user_id, limit_mode, custom_condition_ids, custom_allergen_ids, updated_at`,
    [
      userId,
      sensitive,
      profile.limit_mode,
      profile.custom_condition_ids ?? [],
      profile.custom_allergen_ids ?? [],
    ],
  );
  const row = rows[0];
  if (!row) throw new Error('diet_profile_upsert_failed');
  return assemble({ ...row, sensitive, ...payload }, payload);
}

function rowToCondition(r: CustomConditionRow): CustomCondition {
  return {
    id: r.id,
    name: r.name,
    ...(r.notes !== null ? { notes: r.notes } : {}),
    limits: r.limits,
    banned_ingredients: r.banned_ingredients,
    banned_allergen_aliases: r.banned_allergen_aliases,
    banned_cooking_methods: r.banned_cooking_methods as never,
    banned_cooking_media: r.banned_cooking_media as never,
    status: r.status,
  };
}

function rowToAllergen(r: CustomAllergenRow): CustomAllergen {
  return {
    id: r.id,
    name: r.name,
    ...(r.notes !== null ? { notes: r.notes } : {}),
    status: r.status,
  };
}

// resolve the profile row's id arrays into the full custom objects, filtering out anything the caller no longer has access to (e.g. someone else's pending entry that was previously approved and is now rejected)
// the engine needs these resolved objects in the DietProfile shape
export async function resolveCustoms(
  row: DietProfileRow,
  user_id: string,
): Promise<{
  custom_conditions: CustomCondition[];
  custom_allergens: CustomAllergen[];
}> {
  const [conds, allergs] = await Promise.all([
    getCustomConditionsByIds(row.custom_condition_ids),
    getCustomAllergensByIds(row.custom_allergen_ids),
  ]);
  const visibleConds = conds.filter((c) => c.created_by === user_id || c.status === 'approved');
  const visibleAllergs = allergs.filter((a) => a.created_by === user_id || a.status === 'approved');
  return {
    custom_conditions: visibleConds.map(rowToCondition),
    custom_allergens: visibleAllergs.map(rowToAllergen),
  };
}
