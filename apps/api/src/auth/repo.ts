import type { PoolClient } from 'pg';
import { evictDek } from '../crypto/envelope.js';
import { pool } from '../db.js';

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  role: string;
  created_at: Date;
  deleted_at: Date | null;
}

export async function findUserByEmail(email: string): Promise<UserRow | null> {
  const { rows } = await pool.query<UserRow>(
    'SELECT id, email, password_hash, role, created_at, deleted_at FROM users WHERE email = $1 AND deleted_at IS NULL',
    [email],
  );
  return rows[0] ?? null;
}

export interface AdminUserRow {
  id: string;
  email: string;
  role: string;
  created_at: Date;
  deleted_at: Date | null;
}

export async function listAllUsers(): Promise<AdminUserRow[]> {
  const { rows } = await pool.query<AdminUserRow>(
    `SELECT id, email, role, created_at, deleted_at
     FROM users
     ORDER BY created_at DESC`,
  );
  return rows;
}

export async function adminUpdateUser(
  id: string,
  patch: { role?: string; email?: string; password_hash?: string },
): Promise<AdminUserRow | null> {
  const sets: string[] = [];
  const values: unknown[] = [];
  const push = (col: string, val: unknown) => {
    values.push(val);
    sets.push(`${col} = $${values.length}`);
  };
  if (patch.role !== undefined) push('role', patch.role);
  if (patch.email !== undefined) push('email', patch.email);
  if (patch.password_hash !== undefined) push('password_hash', patch.password_hash);
  if (sets.length === 0) return null;
  values.push(id);
  const { rows } = await pool.query<AdminUserRow>(
    `UPDATE users SET ${sets.join(', ')} WHERE id = $${values.length}
     RETURNING id, email, role, created_at, deleted_at`,
    values,
  );
  return rows[0] ?? null;
}

// permanent irreversible removal of a user and all of their data, in FK-safe order
// venues/menu items they submitted are kept but un-owned (submitted_by set to NULL)
export async function hardDeleteUser(id: string): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM food_entries WHERE user_id = $1', [id]);
    await client.query('DELETE FROM check_ins WHERE user_id = $1', [id]);
    await client.query('DELETE FROM custom_conditions WHERE created_by = $1', [id]);
    await client.query('DELETE FROM custom_allergens WHERE created_by = $1', [id]);
    await client.query('DELETE FROM consents WHERE user_id = $1', [id]);
    await client.query('DELETE FROM push_tokens WHERE user_id = $1', [id]);
    await client.query('DELETE FROM current_locations WHERE user_id = $1', [id]);
    await client.query('DELETE FROM diet_profiles WHERE user_id = $1', [id]);
    await client.query(
      'DELETE FROM share_events WHERE share_id IN (SELECT id FROM shares WHERE sharer_id = $1 OR sharee_id = $1)',
      [id],
    );
    await client.query('DELETE FROM shares WHERE sharer_id = $1 OR sharee_id = $1', [id]);
    await client.query('DELETE FROM sessions WHERE user_id = $1', [id]);
    await client.query('DELETE FROM audit_log WHERE actor_user_id = $1', [id]);
    await client.query('UPDATE venues SET submitted_by = NULL WHERE submitted_by = $1', [id]);
    await client.query('UPDATE menu_items SET submitted_by = NULL WHERE submitted_by = $1', [id]);
    // destroy the user's encryption key, renders any residual ciphertext (e.g. backups) permanently unrecoverable ("crypto-shredding")
    await client.query('DELETE FROM user_data_keys WHERE user_id = $1', [id]);
    await client.query('DELETE FROM users WHERE id = $1', [id]);
    await client.query('COMMIT');
    evictDek(id);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function findUserById(id: string): Promise<UserRow | null> {
  const { rows } = await pool.query<UserRow>(
    'SELECT id, email, password_hash, role, created_at, deleted_at FROM users WHERE id = $1 AND deleted_at IS NULL',
    [id],
  );
  return rows[0] ?? null;
}

export async function createUserTx(
  client: PoolClient,
  args: { email: string; password_hash: string; role?: string },
): Promise<UserRow> {
  const { rows } = await client.query<UserRow>(
    `INSERT INTO users (email, password_hash, role)
     VALUES ($1, $2, COALESCE($3, 'individual'))
     RETURNING id, email, password_hash, role, created_at, deleted_at`,
    [args.email, args.password_hash, args.role ?? null],
  );
  const user = rows[0];
  if (!user) throw new Error('user_insert_failed');
  // initialise an empty diet profile so PUT /me/diet is always an UPDATE
  await client.query(
    `INSERT INTO diet_profiles (user_id, allergens, conditions, limits, limit_mode)
     VALUES ($1, '{}', '{}', '{}'::jsonb, 'hard')`,
    [user.id],
  );
  return user;
}

export async function recordConsentsTx(
  client: PoolClient,
  args: {
    user_id: string;
    consents: Array<{ kind: string; version: string }>;
    ip_hash?: string;
    user_agent?: string;
  },
): Promise<void> {
  if (args.consents.length === 0) return;
  const values: unknown[] = [];
  const placeholders = args.consents
    .map((c, i) => {
      const o = i * 5;
      values.push(args.user_id, c.kind, c.version, args.ip_hash ?? null, args.user_agent ?? null);
      return `($${o + 1}, $${o + 2}, $${o + 3}, $${o + 4}, $${o + 5})`;
    })
    .join(', ');
  await client.query(
    `INSERT INTO consents (user_id, kind, version, ip_hash, user_agent) VALUES ${placeholders}`,
    values,
  );
}

export async function createSession(args: {
  user_id: string;
  refresh_token_hash: string;
  expires_at: Date;
  user_agent?: string;
  ip_hash?: string;
}): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO sessions (user_id, refresh_token_hash, expires_at, user_agent, ip_hash)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [args.user_id, args.refresh_token_hash, args.expires_at, args.user_agent ?? null, args.ip_hash ?? null],
  );
  const id = rows[0]?.id;
  if (!id) throw new Error('session_insert_failed');
  return id;
}

export interface SessionRow {
  id: string;
  user_id: string;
  refresh_token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
}

export async function findActiveSessionByHash(hash: string): Promise<SessionRow | null> {
  const { rows } = await pool.query<SessionRow>(
    `SELECT id, user_id, refresh_token_hash, expires_at, revoked_at
     FROM sessions
     WHERE refresh_token_hash = $1 AND revoked_at IS NULL AND expires_at > now()`,
    [hash],
  );
  return rows[0] ?? null;
}

// look up a session by token hash regardless of revoked/expired state, used to distinguish "unknown token" from "already-rotated token" (reuse / theft)
export async function findAnySessionByHash(hash: string): Promise<SessionRow | null> {
  const { rows } = await pool.query<SessionRow>(
    `SELECT id, user_id, refresh_token_hash, expires_at, revoked_at
     FROM sessions
     WHERE refresh_token_hash = $1`,
    [hash],
  );
  return rows[0] ?? null;
}

// revoke every active session for a user, called when refresh-token reuse is detected, on the assumption the token family is compromised
export async function revokeAllSessionsForUser(userId: string): Promise<number> {
  const { rowCount } = await pool.query(
    `UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId],
  );
  return rowCount ?? 0;
}

export async function rotateSession(args: {
  old_session_id: string;
  new_refresh_token_hash: string;
  user_id: string;
  expires_at: Date;
  user_agent?: string;
  ip_hash?: string;
}): Promise<string> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('UPDATE sessions SET revoked_at = now() WHERE id = $1', [args.old_session_id]);
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO sessions (user_id, refresh_token_hash, expires_at, user_agent, ip_hash)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [
        args.user_id,
        args.new_refresh_token_hash,
        args.expires_at,
        args.user_agent ?? null,
        args.ip_hash ?? null,
      ],
    );
    await client.query('COMMIT');
    const id = rows[0]?.id;
    if (!id) throw new Error('session_rotate_failed');
    return id;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function revokeSessionByHash(hash: string): Promise<void> {
  await pool.query(
    'UPDATE sessions SET revoked_at = now() WHERE refresh_token_hash = $1 AND revoked_at IS NULL',
    [hash],
  );
}
