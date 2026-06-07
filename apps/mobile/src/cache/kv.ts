import { db } from './db';

export async function kvGet<T>(key: string, ttlMs?: number): Promise<T | null> {
  const row = await db().getFirstAsync<{ value: string; updated_at: number }>(
    'SELECT value, updated_at FROM kv WHERE key = ?',
    [key],
  );
  if (!row) return null;
  if (ttlMs !== undefined && Date.now() - row.updated_at > ttlMs) return null;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return null;
  }
}

export async function kvSet(key: string, value: unknown): Promise<void> {
  await db().runAsync(
    'INSERT INTO kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
    [key, JSON.stringify(value), Date.now()],
  );
}

export async function kvDelete(key: string): Promise<void> {
  await db().runAsync('DELETE FROM kv WHERE key = ?', [key]);
}

export async function kvDeletePrefix(prefix: string): Promise<void> {
  await db().runAsync('DELETE FROM kv WHERE key LIKE ?', [`${prefix}%`]);
}
