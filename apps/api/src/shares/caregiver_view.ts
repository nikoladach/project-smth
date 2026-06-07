import { decryptFor } from '../crypto/envelope.js';
import { pool } from '../db.js';

export interface CaregiverNowView {
  sharer_id: string;
  sharer_email: string;
  scopes: string[];
  location: { lat: number; lng: number; accuracy_m: number | null; recorded_at: Date } | null;
  latest_check_in: {
    id: string;
    venue_id: string;
    venue_name: string;
    occurred_at: Date;
    verdict: 'safe' | 'caution' | 'unsafe' | 'unknown';
  } | null;
  // sharer's dietary needs, exposed when check_ins scope is granted so the caregiver can interpret food entries (allergens, conditions, custom rules)
  diet: {
    allergens: string[];
    conditions: string[];
    custom_conditions: Array<{
      id: string;
      name: string;
      banned_ingredients: string[];
      banned_allergen_aliases: string[];
      banned_cooking_methods: string[];
      banned_cooking_media: string[];
      limits: Record<string, number>;
    }>;
    custom_allergens: Array<{ id: string; name: string }>;
    avoid_cooking_methods: string[];
    avoid_cooking_media: string[];
    limits: Record<string, number>;
    limit_mode: 'hard' | 'soft';
  } | null;
  today: {
    date: string;
    totals: {
      kcal: number;
      carbs_g: number;
      sugar_g: number;
      sodium_mg: number;
      fat_g: number;
      sat_fat_g: number;
      protein_g: number;
    };
    entry_count: number;
    latest_entries: Array<{
      id: string;
      consumed_at: Date;
      meal: 'breakfast' | 'lunch' | 'dinner' | 'snack';
      name: string;
      servings: number;
      venue_id: string | null;
      venue_name: string | null;
      image_url: string | null;
      allergens: string[];
      cooking_method: string | null;
      cooking_medium: string | null;
      carbs_g: number | null;
      sodium_mg: number | null;
      kcal: number | null;
      sugar_g: number | null;
      fat_g: number | null;
      sat_fat_g: number | null;
      protein_g: number | null;
    }>;
  } | null;
}

interface NowQueryRow {
  sharer_id: string;
  sharer_email: string;
  scopes: string[];
  loc_lat: string | null;
  loc_lng: string | null;
  loc_accuracy_m: string | null;
  loc_recorded_at: Date | null;
  ci_id: string | null;
  ci_venue_id: string | null;
  ci_venue_name: string | null;
  ci_occurred_at: Date | null;
  ci_verdict: 'safe' | 'caution' | 'unsafe' | 'unknown' | null;
}

export async function getCaregiverNow(share_id: string): Promise<CaregiverNowView | null> {
  const { rows } = await pool.query<NowQueryRow>(
    `WITH s AS (
       SELECT id, sharer_id, scopes
       FROM shares
       WHERE id = $1 AND status = 'active'
         AND (expires_at IS NULL OR expires_at > now())
     )
     SELECT
       s.sharer_id,
       u.email AS sharer_email,
       s.scopes,
       CASE WHEN 'location' = ANY(s.scopes) THEN ST_Y(cl.geom::geometry) END AS loc_lat,
       CASE WHEN 'location' = ANY(s.scopes) THEN ST_X(cl.geom::geometry) END AS loc_lng,
       CASE WHEN 'location' = ANY(s.scopes) THEN cl.accuracy_m END AS loc_accuracy_m,
       CASE WHEN 'location' = ANY(s.scopes) THEN cl.recorded_at END AS loc_recorded_at,
       CASE WHEN 'check_ins' = ANY(s.scopes) THEN ci.id END AS ci_id,
       CASE WHEN 'check_ins' = ANY(s.scopes) THEN ci.venue_id END AS ci_venue_id,
       CASE WHEN 'check_ins' = ANY(s.scopes) THEN v.name END AS ci_venue_name,
       CASE WHEN 'check_ins' = ANY(s.scopes) THEN ci.occurred_at END AS ci_occurred_at,
       CASE WHEN 'check_ins' = ANY(s.scopes) THEN ci.verdict END AS ci_verdict
     FROM s
     JOIN users u ON u.id = s.sharer_id
     LEFT JOIN current_locations cl ON cl.user_id = s.sharer_id
     LEFT JOIN LATERAL (
       SELECT id, venue_id, occurred_at, verdict
       FROM check_ins
       WHERE user_id = s.sharer_id
       ORDER BY occurred_at DESC
       LIMIT 1
     ) ci ON true
     LEFT JOIN venues v ON v.id = ci.venue_id`,
    [share_id],
  );

  const row = rows[0];
  if (!row) return null;
  const hasCheckIns = row.scopes.includes('check_ins');
  const hasManageDiet = row.scopes.includes('manage_diet');
  const [today, diet] = await Promise.all([
    hasCheckIns ? fetchToday(row.sharer_id) : Promise.resolve(null),
    // diet summary is shown to read the food log (check_ins) AND to anchor the caregiver's edit screen (manage_diet)
    // either scope unlocks it
    hasCheckIns || hasManageDiet ? fetchDietSummary(row.sharer_id) : Promise.resolve(null),
  ]);
  return {
    sharer_id: row.sharer_id,
    sharer_email: row.sharer_email,
    scopes: row.scopes,
    location:
      row.loc_lat !== null && row.loc_lng !== null && row.loc_recorded_at !== null
        ? {
            lat: Number(row.loc_lat),
            lng: Number(row.loc_lng),
            accuracy_m: row.loc_accuracy_m !== null ? Number(row.loc_accuracy_m) : null,
            recorded_at: row.loc_recorded_at,
          }
        : null,
    latest_check_in:
      row.ci_id && row.ci_venue_id && row.ci_venue_name && row.ci_occurred_at && row.ci_verdict
        ? {
            id: row.ci_id,
            venue_id: row.ci_venue_id,
            venue_name: row.ci_venue_name,
            occurred_at: row.ci_occurred_at,
            verdict: row.ci_verdict,
          }
        : null,
    diet,
    today,
  };
}

async function fetchDietSummary(sharer_id: string): Promise<CaregiverNowView['diet']> {
  const { rows } = await pool.query<{
    sensitive: string | null;
    allergens: string[];
    conditions: string[];
    limits: Record<string, number>;
    limit_mode: 'hard' | 'soft';
    custom_condition_ids: string[];
    custom_allergen_ids: string[];
    avoid_cooking_methods: string[];
    avoid_cooking_media: string[];
  }>(
    `SELECT sensitive, allergens, conditions, limits, limit_mode,
            custom_condition_ids, custom_allergen_ids,
            avoid_cooking_methods, avoid_cooking_media
     FROM diet_profiles WHERE user_id = $1`,
    [sharer_id],
  );
  const p = rows[0];
  if (!p) return null;

  // sensitive fields are encrypted under the sharer's DEK so decrypt them
  // the plaintext columns are empty for migrated rows and only there as a fallback
  let allergens = p.allergens ?? [];
  let conditions = p.conditions ?? [];
  let limits = p.limits ?? {};
  let avoidMethods = p.avoid_cooking_methods ?? [];
  let avoidMedia = p.avoid_cooking_media ?? [];
  if (p.sensitive) {
    const s = JSON.parse(await decryptFor(sharer_id, p.sensitive)) as {
      allergens: string[];
      conditions: string[];
      limits: Record<string, number>;
      avoid_cooking_methods: string[];
      avoid_cooking_media: string[];
    };
    allergens = s.allergens;
    conditions = s.conditions;
    limits = s.limits;
    avoidMethods = s.avoid_cooking_methods;
    avoidMedia = s.avoid_cooking_media;
  }

  // resolve linked customs (visible if owned by the sharer or globally approved)
  const [cc, ca] = await Promise.all([
    p.custom_condition_ids.length > 0
      ? pool.query<{
          id: string;
          created_by: string;
          name: string;
          banned_ingredients: string[];
          banned_allergen_aliases: string[];
          banned_cooking_methods: string[];
          banned_cooking_media: string[];
          limits: Record<string, number>;
          status: string;
        }>(
          `SELECT id, created_by, name, banned_ingredients, banned_allergen_aliases,
                  banned_cooking_methods, banned_cooking_media, limits, status
           FROM custom_conditions WHERE id = ANY($1::uuid[])`,
          [p.custom_condition_ids],
        )
      : Promise.resolve({ rows: [] as never[] }),
    p.custom_allergen_ids.length > 0
      ? pool.query<{ id: string; created_by: string; name: string; status: string }>(
          `SELECT id, created_by, name, status FROM custom_allergens WHERE id = ANY($1::uuid[])`,
          [p.custom_allergen_ids],
        )
      : Promise.resolve({ rows: [] as never[] }),
  ]);
  const visibleConditions = cc.rows
    .filter((c) => c.created_by === sharer_id || c.status === 'approved')
    .map((c) => ({
      id: c.id,
      name: c.name,
      banned_ingredients: c.banned_ingredients,
      banned_allergen_aliases: c.banned_allergen_aliases,
      banned_cooking_methods: c.banned_cooking_methods,
      banned_cooking_media: c.banned_cooking_media,
      limits: c.limits,
    }));
  const visibleAllergens = ca.rows
    .filter((a) => a.created_by === sharer_id || a.status === 'approved')
    .map((a) => ({ id: a.id, name: a.name }));

  return {
    allergens,
    conditions,
    custom_conditions: visibleConditions,
    custom_allergens: visibleAllergens,
    avoid_cooking_methods: avoidMethods,
    avoid_cooking_media: avoidMedia,
    limits,
    limit_mode: p.limit_mode,
  };
}

async function fetchToday(sharer_id: string): Promise<CaregiverNowView['today']> {
  // caregiver-side "today" is the LAST 24 HOURS rather than the user's local calendar day cuz we dont reliably know the sharer's timezone here
  const to = new Date();
  const from = new Date(to.getTime() - 24 * 3600 * 1000);
  const date = to.toISOString().slice(0, 10);
  const [summaryRes, latestRes] = await Promise.all([
    pool.query<{
      kcal: string;
      carbs_g: string;
      sugar_g: string;
      sodium_mg: string;
      fat_g: string;
      sat_fat_g: string;
      protein_g: string;
      entry_count: string;
    }>(
      `SELECT
         COALESCE(SUM(kcal      * servings), 0) AS kcal,
         COALESCE(SUM(carbs_g   * servings), 0) AS carbs_g,
         COALESCE(SUM(sugar_g   * servings), 0) AS sugar_g,
         COALESCE(SUM(sodium_mg * servings), 0) AS sodium_mg,
         COALESCE(SUM(fat_g     * servings), 0) AS fat_g,
         COALESCE(SUM(sat_fat_g * servings), 0) AS sat_fat_g,
         COALESCE(SUM(protein_g * servings), 0) AS protein_g,
         COUNT(*)::text AS entry_count
       FROM food_entries
       WHERE user_id = $1 AND consumed_at >= $2 AND consumed_at <= $3`,
      [sharer_id, from, to],
    ),
    pool.query<{
      id: string;
      consumed_at: Date;
      meal: 'breakfast' | 'lunch' | 'dinner' | 'snack';
      name: string;
      servings: string;
      venue_id: string | null;
      venue_name: string | null;
      image_url: string | null;
      allergens: string[];
      cooking_method: string | null;
      cooking_medium: string | null;
      carbs_g: string | null;
      sodium_mg: string | null;
      kcal: string | null;
      sugar_g: string | null;
      fat_g: string | null;
      sat_fat_g: string | null;
      protein_g: string | null;
    }>(
      `SELECT f.id, f.consumed_at, f.meal, f.name, f.servings,
              f.venue_id, v.name AS venue_name,
              COALESCE(f.image_url, mi.image_url) AS image_url,
              f.allergens, f.cooking_method, f.cooking_medium,
              f.carbs_g, f.sodium_mg, f.kcal, f.sugar_g, f.fat_g, f.sat_fat_g, f.protein_g
       FROM food_entries f
       LEFT JOIN venues v ON v.id = f.venue_id
       LEFT JOIN menu_items mi ON mi.id = f.menu_item_id
       WHERE f.user_id = $1 AND f.consumed_at >= $2 AND f.consumed_at <= $3
       ORDER BY f.consumed_at DESC
       LIMIT 5`,
      [sharer_id, from, to],
    ),
  ]);
  const s = summaryRes.rows[0]!;
  const num = (v: string | null): number | null => (v === null ? null : Number(v));
  return {
    date,
    totals: {
      kcal: Number(s.kcal),
      carbs_g: Number(s.carbs_g),
      sugar_g: Number(s.sugar_g),
      sodium_mg: Number(s.sodium_mg),
      fat_g: Number(s.fat_g),
      sat_fat_g: Number(s.sat_fat_g),
      protein_g: Number(s.protein_g),
    },
    entry_count: Number(s.entry_count),
    latest_entries: latestRes.rows.map((r) => ({
      id: r.id,
      consumed_at: r.consumed_at,
      meal: r.meal,
      name: r.name,
      servings: Number(r.servings),
      venue_id: r.venue_id,
      venue_name: r.venue_name,
      image_url: r.image_url,
      allergens: r.allergens,
      cooking_method: r.cooking_method,
      cooking_medium: r.cooking_medium,
      carbs_g: num(r.carbs_g),
      sodium_mg: num(r.sodium_mg),
      kcal: num(r.kcal),
      sugar_g: num(r.sugar_g),
      fat_g: num(r.fat_g),
      sat_fat_g: num(r.sat_fat_g),
      protein_g: num(r.protein_g),
    })),
  };
}
