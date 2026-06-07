import { pool } from '../db.js';

export function normalizeIngredient(s: string): string {
  return s.toLowerCase().trim();
}

// add ingredients to the shared dictionary, or bump their usage, best-effort so callers shouldnt let a dictionary hiccup fail the primary write
export async function recordIngredients(names: string[]): Promise<void> {
  const cleaned = Array.from(
    new Set(names.map(normalizeIngredient).filter((n) => n.length > 0 && n.length <= 100)),
  );
  if (cleaned.length === 0) return;
  const placeholders = cleaned.map((_, i) => `($${i + 1})`).join(', ');
  await pool.query(
    `INSERT INTO ingredients (name) VALUES ${placeholders}
     ON CONFLICT (name) DO UPDATE SET usage_count = ingredients.usage_count + 1`,
    cleaned,
  );
}

// fuzzy autocomplete over the shared pool, prefix hits first then trigram similarity
export async function searchIngredients(q: string, limit: number): Promise<string[]> {
  const query = normalizeIngredient(q);
  if (query.length === 0) {
    const { rows } = await pool.query<{ name: string }>(
      `SELECT name FROM ingredients ORDER BY usage_count DESC, name ASC LIMIT $1`,
      [limit],
    );
    return rows.map((r) => r.name);
  }
  const { rows } = await pool.query<{ name: string }>(
    `SELECT name FROM ingredients
     WHERE name ILIKE '%' || $1 || '%' OR similarity(name, $1) > 0.2
     ORDER BY (name ILIKE $1 || '%') DESC, similarity(name, $1) DESC, usage_count DESC
     LIMIT $2`,
    [query, limit],
  );
  return rows.map((r) => r.name);
}
