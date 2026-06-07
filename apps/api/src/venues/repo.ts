import { pool } from '../db.js';
import { recordIngredients } from '../ingredients/repo.js';

export interface VenueRow {
  id: string;
  name: string;
  kind: string;
  lat: number;
  lng: number;
  address: string | null;
  phone: string | null;
  website: string | null;
  submitted_by?: string | null;
  updated_at: Date;
}

export async function listVenuesInBbox(bbox: {
  south: number;
  west: number;
  north: number;
  east: number;
}): Promise<VenueRow[]> {
  const { rows } = await pool.query<VenueRow>(
    `SELECT id, name, kind,
            ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lng,
            address, phone, website, updated_at
     FROM venues
     WHERE moderation_status = 'approved'
       AND ST_Intersects(
             geom,
             ST_MakeEnvelope($1, $2, $3, $4, 4326)::geography
           )
     ORDER BY updated_at DESC
     LIMIT 500`,
    [bbox.west, bbox.south, bbox.east, bbox.north],
  );
  return rows.map((r) => ({ ...r, lat: Number(r.lat), lng: Number(r.lng) }));
}

export async function getVenueById(id: string): Promise<VenueRow | null> {
  const { rows } = await pool.query<VenueRow>(
    `SELECT id, name, kind,
            ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lng,
            address, phone, website, submitted_by, updated_at
     FROM venues WHERE id = $1`,
    [id],
  );
  const row = rows[0];
  return row ? { ...row, lat: Number(row.lat), lng: Number(row.lng) } : null;
}

export interface CreateVenueArgs {
  name: string;
  kind: string;
  lat: number;
  lng: number;
  address?: string;
  phone?: string;
  website?: string;
  submitted_by: string;
}

export async function createUserVenue(args: CreateVenueArgs): Promise<VenueRow> {
  const { rows } = await pool.query<VenueRow>(
    `INSERT INTO venues (name, kind, geom, address, phone, website, submitted_by, moderation_status)
     VALUES ($1, $2, ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography, $5, $6, $7, $8, 'approved')
     RETURNING id, name, kind,
       ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lng,
       address, phone, website, updated_at`,
    [
      args.name,
      args.kind,
      args.lng,
      args.lat,
      args.address ?? null,
      args.phone ?? null,
      args.website ?? null,
      args.submitted_by,
    ],
  );
  const row = rows[0];
  if (!row) throw new Error('venue_insert_failed');
  return { ...row, lat: Number(row.lat), lng: Number(row.lng) };
}

const VENUE_FIELDS = `id, name, kind,
       ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lng,
       address, phone, website, updated_at`;

// a restaurant account's own venues (any moderation status), newest first
export async function listVenuesBySubmitter(user_id: string): Promise<VenueRow[]> {
  const { rows } = await pool.query<VenueRow>(
    `SELECT ${VENUE_FIELDS} FROM venues WHERE submitted_by = $1 ORDER BY updated_at DESC`,
    [user_id],
  );
  return rows.map((r) => ({ ...r, lat: Number(r.lat), lng: Number(r.lng) }));
}

export interface AdminVenueRow extends VenueRow {
  owner_email: string | null;
}

// admin view, every venue in the system with its owner's email
export async function listAllVenues(): Promise<AdminVenueRow[]> {
  const { rows } = await pool.query<AdminVenueRow>(
    `SELECT v.id, v.name, v.kind,
            ST_Y(v.geom::geometry) AS lat, ST_X(v.geom::geometry) AS lng,
            v.address, v.phone, v.website, v.submitted_by, v.updated_at,
            u.email AS owner_email
     FROM venues v
     LEFT JOIN users u ON u.id = v.submitted_by
     ORDER BY v.updated_at DESC
     LIMIT 1000`,
  );
  return rows.map((r) => ({ ...r, lat: Number(r.lat), lng: Number(r.lng) }));
}

export interface MenuItemRow {
  id: string;
  venue_id: string;
  name_en: string;
  ingredients: string[];
  allergens: string[];
  allergens_declared: boolean;
  carbs_g: number | null;
  sodium_mg: number | null;
  kcal: number | null;
  sugar_g: number | null;
  fat_g: number | null;
  sat_fat_g: number | null;
  protein_g: number | null;
  cooking_method: string | null;
  cooking_medium: string | null;
  image_url: string | null;
  confidence: 'verified' | 'user_submitted' | 'inferred';
  submitted_by: string | null;
  updated_at: Date;
}

const MENU_FIELDS = `id, venue_id, name_en, ingredients, allergens, allergens_declared,
            carbs_g, sodium_mg, kcal, sugar_g, fat_g, sat_fat_g, protein_g,
            cooking_method, cooking_medium, image_url, confidence, submitted_by, updated_at`;

function normaliseMenuRow(r: MenuItemRow): MenuItemRow {
  return {
    ...r,
    carbs_g: r.carbs_g === null ? null : Number(r.carbs_g),
    sodium_mg: r.sodium_mg === null ? null : Number(r.sodium_mg),
    kcal: r.kcal === null ? null : Number(r.kcal),
    sugar_g: r.sugar_g === null ? null : Number(r.sugar_g),
    fat_g: r.fat_g === null ? null : Number(r.fat_g),
    sat_fat_g: r.sat_fat_g === null ? null : Number(r.sat_fat_g),
    protein_g: r.protein_g === null ? null : Number(r.protein_g),
  };
}

export async function listMenuItems(venueId: string): Promise<MenuItemRow[]> {
  const { rows } = await pool.query<MenuItemRow>(
    `SELECT ${MENU_FIELDS}
     FROM menu_items
     WHERE venue_id = $1 AND moderation_status = 'approved'
     ORDER BY name_en`,
    [venueId],
  );
  return rows.map(normaliseMenuRow);
}

export interface CreateMenuItemArgs {
  venue_id: string;
  name_en: string;
  ingredients: string[];
  allergens: string[];
  allergens_declared: boolean;
  carbs_g?: number;
  sodium_mg?: number;
  kcal?: number;
  sugar_g?: number;
  fat_g?: number;
  sat_fat_g?: number;
  protein_g?: number;
  cooking_method?: string;
  cooking_medium?: string;
  image_url?: string;
  confidence: 'verified' | 'user_submitted' | 'inferred';
  submitted_by: string;
}

export async function createMenuItem(args: CreateMenuItemArgs): Promise<MenuItemRow> {
  const { rows } = await pool.query<MenuItemRow>(
    `INSERT INTO menu_items (venue_id, name_en, ingredients, allergens, allergens_declared,
                              carbs_g, sodium_mg, kcal, sugar_g, fat_g, sat_fat_g, protein_g,
                              cooking_method, cooking_medium, image_url, confidence, submitted_by, moderation_status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 'approved')
     RETURNING ${MENU_FIELDS}`,
    [
      args.venue_id,
      args.name_en,
      args.ingredients,
      args.allergens,
      args.allergens_declared,
      args.carbs_g ?? null,
      args.sodium_mg ?? null,
      args.kcal ?? null,
      args.sugar_g ?? null,
      args.fat_g ?? null,
      args.sat_fat_g ?? null,
      args.protein_g ?? null,
      args.cooking_method ?? null,
      args.cooking_medium ?? null,
      args.image_url ?? null,
      args.confidence,
      args.submitted_by,
    ],
  );
  const row = rows[0];
  if (!row) throw new Error('menu_item_insert_failed');
  await recordIngredients(args.ingredients).catch(() => {});
  return normaliseMenuRow(row);
}

// returns who submitted the item AND who owns its venue
// menu editing is gated on venue ownership cuz only the venue's owner can edit their venue
export async function getMenuItemOwner(
  itemId: string,
): Promise<{ submitted_by: string | null; venue_owner: string | null } | null> {
  const { rows } = await pool.query<{ submitted_by: string | null; venue_owner: string | null }>(
    `SELECT mi.submitted_by, v.submitted_by AS venue_owner
     FROM menu_items mi JOIN venues v ON v.id = mi.venue_id
     WHERE mi.id = $1`,
    [itemId],
  );
  return rows[0] ?? null;
}

export async function getVenueOwner(id: string): Promise<{ submitted_by: string | null } | null> {
  const { rows } = await pool.query<{ submitted_by: string | null }>(
    'SELECT submitted_by FROM venues WHERE id = $1',
    [id],
  );
  return rows[0] ?? null;
}

export interface UpdateVenueArgs {
  name?: string;
  kind?: string;
  lat?: number;
  lng?: number;
  address?: string;
  phone?: string;
  website?: string;
  submitted_by?: string;
}

export async function updateVenue(id: string, patch: UpdateVenueArgs): Promise<VenueRow | null> {
  const sets: string[] = [];
  const values: unknown[] = [];
  const push = (col: string, val: unknown) => {
    values.push(val);
    sets.push(`${col} = $${values.length}`);
  };
  if (patch.name !== undefined) push('name', patch.name);
  if (patch.kind !== undefined) push('kind', patch.kind);
  if (patch.address !== undefined) push('address', patch.address);
  if (patch.phone !== undefined) push('phone', patch.phone);
  if (patch.website !== undefined) push('website', patch.website);
  if (patch.submitted_by !== undefined) push('submitted_by', patch.submitted_by);
  if (patch.lat !== undefined && patch.lng !== undefined) {
    values.push(patch.lng);
    const lngIdx = values.length;
    values.push(patch.lat);
    const latIdx = values.length;
    sets.push(`geom = ST_SetSRID(ST_MakePoint($${lngIdx}, $${latIdx}), 4326)::geography`);
  }
  if (sets.length === 0) return getVenueById(id);
  sets.push('updated_at = now()');
  values.push(id);
  const { rows } = await pool.query<VenueRow>(
    `UPDATE venues SET ${sets.join(', ')} WHERE id = $${values.length}
     RETURNING id, name, kind,
               ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lng,
               address, phone, website, submitted_by, updated_at`,
    values,
  );
  const row = rows[0];
  return row ? { ...row, lat: Number(row.lat), lng: Number(row.lng) } : null;
}

export async function updateMenuItem(
  itemId: string,
  patch: Partial<Omit<CreateMenuItemArgs, 'venue_id' | 'submitted_by'>>,
): Promise<MenuItemRow | null> {
  // build a dynamic UPDATE, only touch fields that were explicitly provided
  const sets: string[] = [];
  const values: unknown[] = [];
  const push = (col: string, val: unknown) => {
    values.push(val);
    sets.push(`${col} = $${values.length}`);
  };
  if (patch.name_en !== undefined) push('name_en', patch.name_en);
  if (patch.ingredients !== undefined) push('ingredients', patch.ingredients);
  if (patch.allergens !== undefined) push('allergens', patch.allergens);
  if (patch.allergens_declared !== undefined) push('allergens_declared', patch.allergens_declared);
  if (patch.carbs_g !== undefined) push('carbs_g', patch.carbs_g);
  if (patch.sodium_mg !== undefined) push('sodium_mg', patch.sodium_mg);
  if (patch.kcal !== undefined) push('kcal', patch.kcal);
  if (patch.sugar_g !== undefined) push('sugar_g', patch.sugar_g);
  if (patch.fat_g !== undefined) push('fat_g', patch.fat_g);
  if (patch.sat_fat_g !== undefined) push('sat_fat_g', patch.sat_fat_g);
  if (patch.protein_g !== undefined) push('protein_g', patch.protein_g);
  if (patch.cooking_method !== undefined) push('cooking_method', patch.cooking_method);
  if (patch.cooking_medium !== undefined) push('cooking_medium', patch.cooking_medium);
  if (patch.image_url !== undefined) push('image_url', patch.image_url);
  if (patch.confidence !== undefined) push('confidence', patch.confidence);
  if (sets.length === 0) return null;
  values.push(itemId);
  const { rows } = await pool.query<MenuItemRow>(
    `UPDATE menu_items SET ${sets.join(', ')} WHERE id = $${values.length}
     RETURNING ${MENU_FIELDS}`,
    values,
  );
  const row = rows[0];
  if (patch.ingredients !== undefined) await recordIngredients(patch.ingredients).catch(() => {});
  return row ? normaliseMenuRow(row) : null;
}
