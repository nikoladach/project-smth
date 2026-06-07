import { db } from './db';

export interface PendingCheckInRow {
  id: string;
  payload: string;
  created_at: number;
  last_error: string | null;
  attempts: number;
}

export interface PendingCheckIn<T> {
  id: string;
  payload: T;
  created_at: number;
  attempts: number;
}

export async function enqueueCheckIn<T>(payload: T): Promise<string> {
  const id =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  await db().runAsync(
    'INSERT INTO pending_check_ins (id, payload, created_at) VALUES (?, ?, ?)',
    [id, JSON.stringify(payload), Date.now()],
  );
  return id;
}

export async function listPendingCheckIns<T>(): Promise<PendingCheckIn<T>[]> {
  const rows = await db().getAllAsync<PendingCheckInRow>(
    'SELECT id, payload, created_at, last_error, attempts FROM pending_check_ins ORDER BY created_at ASC',
  );
  return rows.map((r) => ({
    id: r.id,
    payload: JSON.parse(r.payload) as T,
    created_at: r.created_at,
    attempts: r.attempts,
  }));
}

export async function pendingCheckInCount(): Promise<number> {
  const row = await db().getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM pending_check_ins',
  );
  return row?.count ?? 0;
}

export async function deletePendingCheckIn(id: string): Promise<void> {
  await db().runAsync('DELETE FROM pending_check_ins WHERE id = ?', [id]);
}

export async function recordPendingError(id: string, error: string): Promise<void> {
  await db().runAsync(
    'UPDATE pending_check_ins SET attempts = attempts + 1, last_error = ? WHERE id = ?',
    [error, id],
  );
}
