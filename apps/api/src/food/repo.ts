import { pool } from '../db.js';

export interface FoodEntryRow {
  id: string;
  user_id: string;
  consumed_at: Date;
  meal: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  servings: number;
  menu_item_id: string | null;
  venue_id: string | null;
  venue_name: string | null;
  name: string;
  carbs_g: number | null;
  sodium_mg: number | null;
  kcal: number | null;
  sugar_g: number | null;
  fat_g: number | null;
  sat_fat_g: number | null;
  protein_g: number | null;
  cooking_method: string | null;
  cooking_medium: string | null;
  allergens: string[];
  image_url: string | null;
}

const FIELDS = `f.id, f.user_id, f.consumed_at, f.meal, f.servings, f.menu_item_id, f.venue_id,
  v.name AS venue_name, f.name,
  f.carbs_g, f.sodium_mg, f.kcal, f.sugar_g, f.fat_g, f.sat_fat_g, f.protein_g,
  f.cooking_method, f.cooking_medium, f.allergens,
  COALESCE(f.image_url, mi.image_url) AS image_url`;

function normalise(r: FoodEntryRow): FoodEntryRow {
  const num = (v: number | null): number | null => (v === null ? null : Number(v));
  return {
    ...r,
    servings: Number(r.servings),
    carbs_g: num(r.carbs_g),
    sodium_mg: num(r.sodium_mg),
    kcal: num(r.kcal),
    sugar_g: num(r.sugar_g),
    fat_g: num(r.fat_g),
    sat_fat_g: num(r.sat_fat_g),
    protein_g: num(r.protein_g),
  };
}

export interface CreateFoodEntryArgs {
  user_id: string;
  consumed_at?: Date;
  meal: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  servings: number;
  menu_item_id?: string;
  venue_id?: string;
  name: string;
  carbs_g?: number;
  sodium_mg?: number;
  kcal?: number;
  sugar_g?: number;
  fat_g?: number;
  sat_fat_g?: number;
  protein_g?: number;
  cooking_method?: string;
  cooking_medium?: string;
  allergens?: string[];
  image_url?: string;
}

export async function createFoodEntry(args: CreateFoodEntryArgs): Promise<FoodEntryRow> {
  const { rows } = await pool.query<FoodEntryRow>(
    `WITH inserted AS (
       INSERT INTO food_entries
         (user_id, consumed_at, meal, servings, menu_item_id, venue_id, name,
          carbs_g, sodium_mg, kcal, sugar_g, fat_g, sat_fat_g, protein_g,
          cooking_method, cooking_medium, allergens, image_url)
       VALUES ($1, COALESCE($2, now()), $3, $4, $5, $6, $7,
               $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
       RETURNING *
     )
     SELECT ${FIELDS}
     FROM inserted f
     LEFT JOIN venues v ON v.id = f.venue_id
     LEFT JOIN menu_items mi ON mi.id = f.menu_item_id`,
    [
      args.user_id,
      args.consumed_at ?? null,
      args.meal,
      args.servings,
      args.menu_item_id ?? null,
      args.venue_id ?? null,
      args.name,
      args.carbs_g ?? null,
      args.sodium_mg ?? null,
      args.kcal ?? null,
      args.sugar_g ?? null,
      args.fat_g ?? null,
      args.sat_fat_g ?? null,
      args.protein_g ?? null,
      args.cooking_method ?? null,
      args.cooking_medium ?? null,
      args.allergens ?? [],
      args.image_url ?? null,
    ],
  );
  const row = rows[0];
  if (!row) throw new Error('food_entry_insert_failed');
  return normalise(row);
}

export interface ListArgs {
  user_id: string;
  date?: string;
  from?: Date;
  to?: Date;
  venue_id?: string;
  limit: number;
}

export async function listFoodEntries(args: ListArgs): Promise<FoodEntryRow[]> {
  // the legacy `date` param is read as a UTC day (00:00 to 23:59:59.999)
  // prefer from/to from the client when timezone correctness matters
  let dateFrom: Date | null = null;
  let dateTo: Date | null = null;
  if (args.date) {
    dateFrom = new Date(`${args.date}T00:00:00Z`);
    dateTo = new Date(`${args.date}T23:59:59.999Z`);
  }
  const from = args.from ?? dateFrom;
  const to = args.to ?? dateTo;
  const { rows } = await pool.query<FoodEntryRow>(
    `SELECT ${FIELDS}
     FROM food_entries f
     LEFT JOIN venues v ON v.id = f.venue_id
     LEFT JOIN menu_items mi ON mi.id = f.menu_item_id
     WHERE f.user_id = $1
       AND ($2::timestamptz IS NULL OR f.consumed_at >= $2)
       AND ($3::timestamptz IS NULL OR f.consumed_at <= $3)
       AND ($4::uuid IS NULL OR f.venue_id = $4)
     ORDER BY f.consumed_at DESC
     LIMIT $5`,
    [args.user_id, from, to, args.venue_id ?? null, args.limit],
  );
  return rows.map(normalise);
}

export async function deleteFoodEntry(args: { id: string; user_id: string }): Promise<boolean> {
  const { rowCount } = await pool.query(
    'DELETE FROM food_entries WHERE id = $1 AND user_id = $2',
    [args.id, args.user_id],
  );
  return (rowCount ?? 0) > 0;
}

export interface DailySummary {
  from: string;
  to: string;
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
}

export async function getDailySummary(args: {
  user_id: string;
  from: Date;
  to: Date;
}): Promise<DailySummary> {
  const { rows } = await pool.query<{
    kcal: string | null;
    carbs_g: string | null;
    sugar_g: string | null;
    sodium_mg: string | null;
    fat_g: string | null;
    sat_fat_g: string | null;
    protein_g: string | null;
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
    [args.user_id, args.from, args.to],
  );
  const r = rows[0]!;
  return {
    from: args.from.toISOString(),
    to: args.to.toISOString(),
    totals: {
      kcal: Number(r.kcal),
      carbs_g: Number(r.carbs_g),
      sugar_g: Number(r.sugar_g),
      sodium_mg: Number(r.sodium_mg),
      fat_g: Number(r.fat_g),
      sat_fat_g: Number(r.sat_fat_g),
      protein_g: Number(r.protein_g),
    },
    entry_count: Number(r.entry_count),
  };
}
