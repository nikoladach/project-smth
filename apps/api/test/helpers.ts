import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/db.js';

export const app = createApp();

export async function registerUser(opts?: { email?: string; password?: string }) {
  const email = opts?.email ?? `user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@test.com`;
  const password = opts?.password ?? 'correct-horse-battery';
  const res = await request(app).post('/v1/auth/register').send({
    email,
    password,
    consents: [{ kind: 'gdpr', version: '2026-05-28' }],
  });
  if (res.status !== 201) {
    throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return {
    email,
    password,
    user: res.body.user as { id: string; email: string; role: string },
    accessToken: res.body.access_token as string,
    refreshToken: res.body.refresh_token as string,
  };
}

// register then promote to admin, requireRole reads the role from the DB on
// each request so the existing access token immediately acts as admin
export async function registerAdmin(opts?: { email?: string; password?: string }) {
  const u = await registerUser(opts);
  await pool.query(`UPDATE users SET role = 'admin' WHERE id = $1`, [u.user.id]);
  return { ...u, user: { ...u.user, role: 'admin' } };
}

export function auth(token: string) {
  return { Authorization: `Bearer ${token}` };
}
