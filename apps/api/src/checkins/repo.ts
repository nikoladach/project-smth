import { pool } from '../db.js';

export interface CheckInRow {
  id: string;
  user_id: string;
  venue_id: string;
  venue_name: string;
  venue_kind: string;
  occurred_at: Date;
  lat: number | null;
  lng: number | null;
  verdict: 'safe' | 'caution' | 'unsafe' | 'unknown';
  verdict_reasons: unknown[];
  consumed_item_ids: string[];
}

export interface CreateCheckInArgs {
  user_id: string;
  venue_id: string;
  occurred_at?: Date;
  lat?: number;
  lng?: number;
  verdict: 'safe' | 'caution' | 'unsafe' | 'unknown';
  verdict_reasons: unknown[];
  consumed_item_ids: string[];
}

export async function createCheckIn(args: CreateCheckInArgs): Promise<CheckInRow> {
  const { rows } = await pool.query<CheckInRow>(
    `WITH inserted AS (
       INSERT INTO check_ins
         (user_id, venue_id, occurred_at, geom, verdict, verdict_reasons, consumed_item_ids)
       VALUES (
         $1, $2,
         COALESCE($3, now()),
         CASE WHEN $4::numeric IS NULL OR $5::numeric IS NULL
              THEN NULL
              ELSE ST_SetSRID(ST_MakePoint($5, $4), 4326)::geography
         END,
         $6, $7::jsonb, $8
       )
       RETURNING id, user_id, venue_id, occurred_at,
                 ST_Y(geom::geometry) AS lat,
                 ST_X(geom::geometry) AS lng,
                 verdict, verdict_reasons, consumed_item_ids
     )
     SELECT i.id, i.user_id, i.venue_id, v.name AS venue_name, v.kind AS venue_kind,
            i.occurred_at, i.lat, i.lng, i.verdict, i.verdict_reasons, i.consumed_item_ids
     FROM inserted i
     JOIN venues v ON v.id = i.venue_id`,
    [
      args.user_id,
      args.venue_id,
      args.occurred_at ?? null,
      args.lat ?? null,
      args.lng ?? null,
      args.verdict,
      JSON.stringify(args.verdict_reasons),
      args.consumed_item_ids,
    ],
  );
  const row = rows[0];
  if (!row) throw new Error('check_in_insert_failed');
  return {
    ...row,
    lat: row.lat === null ? null : Number(row.lat),
    lng: row.lng === null ? null : Number(row.lng),
  };
}

export async function deleteCheckIn(args: { id: string; user_id: string }): Promise<boolean> {
  const { rowCount } = await pool.query(
    'DELETE FROM check_ins WHERE id = $1 AND user_id = $2',
    [args.id, args.user_id],
  );
  return (rowCount ?? 0) > 0;
}

export async function listCheckIns(args: {
  user_id: string;
  since?: Date;
  limit: number;
}): Promise<CheckInRow[]> {
  const { rows } = await pool.query<CheckInRow>(
    `SELECT i.id, i.user_id, i.venue_id, v.name AS venue_name, v.kind AS venue_kind,
            i.occurred_at,
            ST_Y(i.geom::geometry) AS lat, ST_X(i.geom::geometry) AS lng,
            i.verdict, i.verdict_reasons, i.consumed_item_ids
     FROM check_ins i
     JOIN venues v ON v.id = i.venue_id
     WHERE i.user_id = $1
       AND ($2::timestamptz IS NULL OR i.occurred_at > $2)
     ORDER BY i.occurred_at DESC
     LIMIT $3`,
    [args.user_id, args.since ?? null, args.limit],
  );
  return rows.map((r) => ({
    ...r,
    lat: r.lat === null ? null : Number(r.lat),
    lng: r.lng === null ? null : Number(r.lng),
  }));
}
