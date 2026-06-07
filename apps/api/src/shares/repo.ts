import { pool } from '../db.js';

export type ShareStatus = 'pending' | 'active' | 'revoked' | 'expired';
export type ShareScope = 'location' | 'check_ins' | 'alerts' | 'manage_diet';

export interface ShareRow {
  id: string;
  sharer_id: string;
  sharer_email: string;
  sharee_email: string;
  sharee_id: string | null;
  scopes: ShareScope[];
  status: ShareStatus;
  expires_at: Date | null;
  created_at: Date;
  accepted_at: Date | null;
  revoked_at: Date | null;
}

export async function createShare(args: {
  sharer_id: string;
  sharee_email: string;
  scopes: ShareScope[];
  expires_at?: Date;
}): Promise<ShareRow> {
  // if the sharee already has a user account, link it
  const { rows: u } = await pool.query<{ id: string }>(
    'SELECT id FROM users WHERE email = $1 AND deleted_at IS NULL',
    [args.sharee_email],
  );
  const sharee_id = u[0]?.id ?? null;

  const { rows } = await pool.query<ShareRow>(
    `INSERT INTO shares (sharer_id, sharee_email, sharee_id, scopes, status, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, sharer_id, sharee_email, sharee_id, scopes, status, expires_at,
               created_at, accepted_at, revoked_at,
               (SELECT email FROM users WHERE id = sharer_id) AS sharer_email`,
    [args.sharer_id, args.sharee_email, sharee_id, args.scopes, 'pending', args.expires_at ?? null],
  );
  const row = rows[0];
  if (!row) throw new Error('share_insert_failed');
  return row;
}

export async function listSharesBySharer(sharer_id: string): Promise<ShareRow[]> {
  const { rows } = await pool.query<ShareRow>(
    `SELECT s.id, s.sharer_id, u.email AS sharer_email, s.sharee_email, s.sharee_id,
            s.scopes, s.status, s.expires_at, s.created_at, s.accepted_at, s.revoked_at
     FROM shares s
     JOIN users u ON u.id = s.sharer_id
     WHERE s.sharer_id = $1 AND s.status IN ('pending', 'active')
     ORDER BY s.created_at DESC`,
    [sharer_id],
  );
  return rows;
}

export async function listSharesByCaregiver(args: {
  user_id: string;
  email: string;
}): Promise<ShareRow[]> {
  const { rows } = await pool.query<ShareRow>(
    `SELECT s.id, s.sharer_id, u.email AS sharer_email, s.sharee_email, s.sharee_id,
            s.scopes, s.status, s.expires_at, s.created_at, s.accepted_at, s.revoked_at
     FROM shares s
     JOIN users u ON u.id = s.sharer_id
     WHERE (s.sharee_id = $1 OR (s.sharee_id IS NULL AND s.sharee_email = $2))
       AND s.status IN ('pending', 'active')
     ORDER BY s.created_at DESC`,
    [args.user_id, args.email],
  );
  return rows;
}

export async function getShareById(id: string): Promise<ShareRow | null> {
  const { rows } = await pool.query<ShareRow>(
    `SELECT s.id, s.sharer_id, u.email AS sharer_email, s.sharee_email, s.sharee_id,
            s.scopes, s.status, s.expires_at, s.created_at, s.accepted_at, s.revoked_at
     FROM shares s
     JOIN users u ON u.id = s.sharer_id
     WHERE s.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function acceptShare(args: { share_id: string; sharee_id: string; sharee_email: string }) {
  const { rowCount } = await pool.query(
    `UPDATE shares
     SET status = 'active', accepted_at = now(), sharee_id = $2
     WHERE id = $1
       AND status = 'pending'
       AND sharee_email = $3`,
    [args.share_id, args.sharee_id, args.sharee_email],
  );
  return (rowCount ?? 0) > 0;
}

export async function revokeShare(args: { share_id: string; sharer_id: string }) {
  const { rowCount } = await pool.query(
    `UPDATE shares
     SET status = 'revoked', revoked_at = now()
     WHERE id = $1 AND sharer_id = $2 AND status IN ('pending', 'active')`,
    [args.share_id, args.sharer_id],
  );
  return (rowCount ?? 0) > 0;
}

export async function listActiveCaregiverIdsForSharer(args: {
  sharer_id: string;
  scope: ShareScope;
}): Promise<string[]> {
  const { rows } = await pool.query<{ sharee_id: string }>(
    `SELECT sharee_id FROM shares
     WHERE sharer_id = $1
       AND status = 'active'
       AND sharee_id IS NOT NULL
       AND $2 = ANY(scopes)
       AND (expires_at IS NULL OR expires_at > now())`,
    [args.sharer_id, args.scope],
  );
  return rows.map((r) => r.sharee_id);
}

export async function recordShareEvent(args: {
  share_id: string;
  kind: 'location_read' | 'checkin_read' | 'alert_delivered' | 'diet_read' | 'diet_edit';
  payload?: Record<string, unknown>;
}) {
  await pool.query(
    'INSERT INTO share_events (share_id, kind, payload) VALUES ($1, $2, $3::jsonb)',
    [args.share_id, args.kind, JSON.stringify(args.payload ?? {})],
  );
}
