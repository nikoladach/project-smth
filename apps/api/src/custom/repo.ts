import { decryptFor, encryptFor } from '../crypto/envelope.js';
import { pool } from '../db.js';
import { recordIngredients } from '../ingredients/repo.js';

export type CustomStatus = 'pending' | 'approved' | 'rejected';

// the free-text notes field is clinical detail about a patient's condition / allergy, encrypted at rest under the owner's DEK
// encrypt before any write and decrypt after any read, rows always carry created_by (the key owner)
async function decryptNotesRows<T extends { created_by: string; notes: string | null }>(
  rows: T[],
): Promise<T[]> {
  await Promise.all(
    rows.map(async (r) => {
      if (r.notes !== null) r.notes = await decryptFor(r.created_by, r.notes);
    }),
  );
  return rows;
}

async function encryptNotes(ownerId: string, notes: string | null | undefined): Promise<string | null> {
  if (notes === null || notes === undefined) return null;
  return encryptFor(ownerId, notes);
}

async function conditionOwner(id: string): Promise<string | null> {
  const { rows } = await pool.query<{ created_by: string }>(
    'SELECT created_by FROM custom_conditions WHERE id = $1',
    [id],
  );
  return rows[0]?.created_by ?? null;
}

async function allergenOwner(id: string): Promise<string | null> {
  const { rows } = await pool.query<{ created_by: string }>(
    'SELECT created_by FROM custom_allergens WHERE id = $1',
    [id],
  );
  return rows[0]?.created_by ?? null;
}

export interface CustomConditionRow {
  id: string;
  created_by: string;
  name: string;
  notes: string | null;
  limits: Record<string, number>;
  banned_ingredients: string[];
  banned_allergen_aliases: string[];
  banned_cooking_methods: string[];
  banned_cooking_media: string[];
  status: CustomStatus;
  created_at: Date;
  updated_at: Date;
}

export interface CustomAllergenRow {
  id: string;
  created_by: string;
  name: string;
  notes: string | null;
  status: CustomStatus;
  created_at: Date;
  updated_at: Date;
}

// conditions

export async function listCustomConditionsForUser(user_id: string): Promise<CustomConditionRow[]> {
  // the user sees their own + globally approved ones from other users
  const { rows } = await pool.query<CustomConditionRow>(
    `SELECT id, created_by, name, notes, limits, banned_ingredients, banned_allergen_aliases,
            banned_cooking_methods, banned_cooking_media,
            status, created_at, updated_at
     FROM custom_conditions
     WHERE created_by = $1 OR status = 'approved'
     ORDER BY status ASC, name ASC`,
    [user_id],
  );
  return decryptNotesRows(rows);
}

export async function getCustomConditionsByIds(ids: string[]): Promise<CustomConditionRow[]> {
  if (ids.length === 0) return [];
  const { rows } = await pool.query<CustomConditionRow>(
    `SELECT id, created_by, name, notes, limits, banned_ingredients, banned_allergen_aliases,
            banned_cooking_methods, banned_cooking_media,
            status, created_at, updated_at
     FROM custom_conditions
     WHERE id = ANY($1::uuid[])`,
    [ids],
  );
  return decryptNotesRows(rows);
}

export interface CreateConditionArgs {
  created_by: string;
  name: string;
  notes?: string;
  limits: Record<string, number>;
  banned_ingredients: string[];
  banned_allergen_aliases: string[];
  banned_cooking_methods: string[];
  banned_cooking_media: string[];
}

export async function createCustomCondition(args: CreateConditionArgs): Promise<CustomConditionRow> {
  const { rows } = await pool.query<CustomConditionRow>(
    `INSERT INTO custom_conditions
       (created_by, name, notes, limits, banned_ingredients, banned_allergen_aliases,
        banned_cooking_methods, banned_cooking_media)
     VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8)
     RETURNING id, created_by, name, notes, limits, banned_ingredients, banned_allergen_aliases,
               banned_cooking_methods, banned_cooking_media,
               status, created_at, updated_at`,
    [
      args.created_by,
      args.name,
      await encryptNotes(args.created_by, args.notes),
      JSON.stringify(args.limits),
      args.banned_ingredients,
      args.banned_allergen_aliases,
      args.banned_cooking_methods,
      args.banned_cooking_media,
    ],
  );
  const row = rows[0];
  if (!row) throw new Error('custom_condition_insert_failed');
  await recordIngredients(args.banned_ingredients).catch(() => {});
  await decryptNotesRows([row]);
  return row;
}

export async function updateCustomCondition(
  id: string,
  user_id: string,
  patch: Partial<Omit<CreateConditionArgs, 'created_by'>>,
): Promise<CustomConditionRow | null> {
  // owner-only, and only while still pending (once approved/rejected its frozen so they can clone if they need to revise)
  const sets: string[] = [];
  const values: unknown[] = [];
  const push = (col: string, val: unknown) => {
    values.push(val);
    sets.push(`${col} = $${values.length}`);
  };
  if (patch.name !== undefined) push('name', patch.name);
  if (patch.notes !== undefined) push('notes', await encryptNotes(user_id, patch.notes));
  if (patch.limits !== undefined) push('limits', JSON.stringify(patch.limits));
  if (patch.banned_ingredients !== undefined) push('banned_ingredients', patch.banned_ingredients);
  if (patch.banned_allergen_aliases !== undefined)
    push('banned_allergen_aliases', patch.banned_allergen_aliases);
  if (patch.banned_cooking_methods !== undefined)
    push('banned_cooking_methods', patch.banned_cooking_methods);
  if (patch.banned_cooking_media !== undefined)
    push('banned_cooking_media', patch.banned_cooking_media);
  if (sets.length === 0) return null;
  values.push(id, user_id);
  const { rows } = await pool.query<CustomConditionRow>(
    `UPDATE custom_conditions SET ${sets.join(', ')}
     WHERE id = $${values.length - 1} AND created_by = $${values.length} AND status = 'pending'
     RETURNING id, created_by, name, notes, limits, banned_ingredients, banned_allergen_aliases,
               banned_cooking_methods, banned_cooking_media,
               status, created_at, updated_at`,
    values,
  );
  if (patch.banned_ingredients !== undefined)
    await recordIngredients(patch.banned_ingredients).catch(() => {});
  return rows[0] ? (await decryptNotesRows([rows[0]]))[0]! : null;
}

export async function deleteCustomCondition(id: string, user_id: string): Promise<boolean> {
  const { rowCount } = await pool.query(
    'DELETE FROM custom_conditions WHERE id = $1 AND created_by = $2',
    [id, user_id],
  );
  return (rowCount ?? 0) > 0;
}

// allergens

export async function listCustomAllergensForUser(user_id: string): Promise<CustomAllergenRow[]> {
  const { rows } = await pool.query<CustomAllergenRow>(
    `SELECT id, created_by, name, notes, status, created_at, updated_at
     FROM custom_allergens
     WHERE created_by = $1 OR status = 'approved'
     ORDER BY status ASC, name ASC`,
    [user_id],
  );
  return decryptNotesRows(rows);
}

export async function getCustomAllergensByIds(ids: string[]): Promise<CustomAllergenRow[]> {
  if (ids.length === 0) return [];
  const { rows } = await pool.query<CustomAllergenRow>(
    `SELECT id, created_by, name, notes, status, created_at, updated_at
     FROM custom_allergens
     WHERE id = ANY($1::uuid[])`,
    [ids],
  );
  return decryptNotesRows(rows);
}

export async function createCustomAllergen(args: {
  created_by: string;
  name: string;
  notes?: string;
}): Promise<CustomAllergenRow> {
  const { rows } = await pool.query<CustomAllergenRow>(
    `INSERT INTO custom_allergens (created_by, name, notes)
     VALUES ($1, $2, $3)
     RETURNING id, created_by, name, notes, status, created_at, updated_at`,
    [args.created_by, args.name, await encryptNotes(args.created_by, args.notes)],
  );
  const row = rows[0];
  if (!row) throw new Error('custom_allergen_insert_failed');
  await decryptNotesRows([row]);
  return row;
}

export async function updateCustomAllergen(
  id: string,
  user_id: string,
  patch: { name?: string; notes?: string },
): Promise<CustomAllergenRow | null> {
  const sets: string[] = [];
  const values: unknown[] = [];
  const push = (col: string, val: unknown) => {
    values.push(val);
    sets.push(`${col} = $${values.length}`);
  };
  if (patch.name !== undefined) push('name', patch.name);
  if (patch.notes !== undefined) push('notes', await encryptNotes(user_id, patch.notes));
  if (sets.length === 0) return null;
  values.push(id, user_id);
  const { rows } = await pool.query<CustomAllergenRow>(
    `UPDATE custom_allergens SET ${sets.join(', ')}
     WHERE id = $${values.length - 1} AND created_by = $${values.length} AND status = 'pending'
     RETURNING id, created_by, name, notes, status, created_at, updated_at`,
    values,
  );
  return rows[0] ? (await decryptNotesRows([rows[0]]))[0]! : null;
}

export async function deleteCustomAllergen(id: string, user_id: string): Promise<boolean> {
  const { rowCount } = await pool.query(
    'DELETE FROM custom_allergens WHERE id = $1 AND created_by = $2',
    [id, user_id],
  );
  return (rowCount ?? 0) > 0;
}

// admin review (across all users)

export interface AdminCustomConditionRow extends CustomConditionRow {
  created_by_email: string | null;
}
export interface AdminCustomAllergenRow extends CustomAllergenRow {
  created_by_email: string | null;
}

export async function listCustomConditionsByStatus(
  status?: CustomStatus,
): Promise<AdminCustomConditionRow[]> {
  const { rows } = await pool.query<AdminCustomConditionRow>(
    `SELECT c.id, c.created_by, c.name, c.notes, c.limits, c.banned_ingredients,
            c.banned_allergen_aliases, c.banned_cooking_methods, c.banned_cooking_media,
            c.status, c.created_at, c.updated_at, u.email AS created_by_email
     FROM custom_conditions c
     LEFT JOIN users u ON u.id = c.created_by
     WHERE ($1::text IS NULL OR c.status = $1)
     ORDER BY c.created_at DESC`,
    [status ?? null],
  );
  return decryptNotesRows(rows);
}

export async function listCustomAllergensByStatus(
  status?: CustomStatus,
): Promise<AdminCustomAllergenRow[]> {
  const { rows } = await pool.query<AdminCustomAllergenRow>(
    `SELECT a.id, a.created_by, a.name, a.notes, a.status, a.created_at, a.updated_at,
            u.email AS created_by_email
     FROM custom_allergens a
     LEFT JOIN users u ON u.id = a.created_by
     WHERE ($1::text IS NULL OR a.status = $1)
     ORDER BY a.created_at DESC`,
    [status ?? null],
  );
  return decryptNotesRows(rows);
}

// like updateCustomCondition but with NO owner / status guard so an admin can refine any submission (including correcting it) before approving
export async function adminUpdateCustomCondition(
  id: string,
  patch: Partial<Omit<CreateConditionArgs, 'created_by'>>,
): Promise<CustomConditionRow | null> {
  const sets: string[] = [];
  const values: unknown[] = [];
  const push = (col: string, val: unknown) => {
    values.push(val);
    sets.push(`${col} = $${values.length}`);
  };
  if (patch.name !== undefined) push('name', patch.name);
  if (patch.notes !== undefined) {
    // notes are encrypted under the owner's DEK, not the admin's
    const owner = await conditionOwner(id);
    if (!owner) return null;
    push('notes', await encryptNotes(owner, patch.notes));
  }
  if (patch.limits !== undefined) push('limits', JSON.stringify(patch.limits));
  if (patch.banned_ingredients !== undefined) push('banned_ingredients', patch.banned_ingredients);
  if (patch.banned_allergen_aliases !== undefined)
    push('banned_allergen_aliases', patch.banned_allergen_aliases);
  if (patch.banned_cooking_methods !== undefined)
    push('banned_cooking_methods', patch.banned_cooking_methods);
  if (patch.banned_cooking_media !== undefined)
    push('banned_cooking_media', patch.banned_cooking_media);
  if (sets.length === 0) return null;
  values.push(id);
  const { rows } = await pool.query<CustomConditionRow>(
    `UPDATE custom_conditions SET ${sets.join(', ')}
     WHERE id = $${values.length}
     RETURNING id, created_by, name, notes, limits, banned_ingredients, banned_allergen_aliases,
               banned_cooking_methods, banned_cooking_media,
               status, created_at, updated_at`,
    values,
  );
  if (patch.banned_ingredients !== undefined)
    await recordIngredients(patch.banned_ingredients).catch(() => {});
  return rows[0] ? (await decryptNotesRows([rows[0]]))[0]! : null;
}

export async function adminUpdateCustomAllergen(
  id: string,
  patch: { name?: string; notes?: string },
): Promise<CustomAllergenRow | null> {
  const sets: string[] = [];
  const values: unknown[] = [];
  const push = (col: string, val: unknown) => {
    values.push(val);
    sets.push(`${col} = $${values.length}`);
  };
  if (patch.name !== undefined) push('name', patch.name);
  if (patch.notes !== undefined) {
    const owner = await allergenOwner(id);
    if (!owner) return null;
    push('notes', await encryptNotes(owner, patch.notes));
  }
  if (sets.length === 0) return null;
  values.push(id);
  const { rows } = await pool.query<CustomAllergenRow>(
    `UPDATE custom_allergens SET ${sets.join(', ')}
     WHERE id = $${values.length}
     RETURNING id, created_by, name, notes, status, created_at, updated_at`,
    values,
  );
  return rows[0] ? (await decryptNotesRows([rows[0]]))[0]! : null;
}

export async function reviewCustomCondition(
  id: string,
  review: { status: 'approved' | 'rejected'; reviewed_by: string; review_notes?: string },
): Promise<CustomConditionRow | null> {
  const { rows } = await pool.query<CustomConditionRow>(
    `UPDATE custom_conditions
     SET status = $2, reviewed_by = $3, reviewed_at = now(), review_notes = $4
     WHERE id = $1
     RETURNING id, created_by, name, notes, limits, banned_ingredients, banned_allergen_aliases,
               banned_cooking_methods, banned_cooking_media,
               status, created_at, updated_at`,
    [id, review.status, review.reviewed_by, review.review_notes ?? null],
  );
  return rows[0] ? (await decryptNotesRows([rows[0]]))[0]! : null;
}

export async function reviewCustomAllergen(
  id: string,
  review: { status: 'approved' | 'rejected'; reviewed_by: string; review_notes?: string },
): Promise<CustomAllergenRow | null> {
  const { rows } = await pool.query<CustomAllergenRow>(
    `UPDATE custom_allergens
     SET status = $2, reviewed_by = $3, reviewed_at = now(), review_notes = $4
     WHERE id = $1
     RETURNING id, created_by, name, notes, status, created_at, updated_at`,
    [id, review.status, review.reviewed_by, review.review_notes ?? null],
  );
  return rows[0] ? (await decryptNotesRows([rows[0]]))[0]! : null;
}
