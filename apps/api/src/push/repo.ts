import { pool } from '../db.js';

export async function upsertPushToken(args: {
  user_id: string;
  expo_token: string;
  platform: 'ios' | 'android' | 'web';
}): Promise<void> {
  await pool.query(
    `INSERT INTO push_tokens (user_id, expo_token, platform, last_seen_at)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (expo_token) DO UPDATE
       SET user_id = EXCLUDED.user_id,
           platform = EXCLUDED.platform,
           last_seen_at = now()`,
    [args.user_id, args.expo_token, args.platform],
  );
}

export async function deletePushToken(args: { user_id: string; expo_token: string }): Promise<void> {
  await pool.query('DELETE FROM push_tokens WHERE user_id = $1 AND expo_token = $2', [
    args.user_id,
    args.expo_token,
  ]);
}

export async function tokensForUsers(user_ids: string[]): Promise<string[]> {
  if (user_ids.length === 0) return [];
  const { rows } = await pool.query<{ expo_token: string }>(
    'SELECT expo_token FROM push_tokens WHERE user_id = ANY($1::uuid[])',
    [user_ids],
  );
  return rows.map((r) => r.expo_token);
}

export async function pruneInvalidTokens(tokens: string[]): Promise<void> {
  if (tokens.length === 0) return;
  await pool.query('DELETE FROM push_tokens WHERE expo_token = ANY($1::text[])', [tokens]);
}
