import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, registerUser } from './helpers.js';

describe('auth', () => {
  it('registers a new user and returns tokens', async () => {
    const res = await request(app)
      .post('/v1/auth/register')
      .send({
        email: 'new@test.com',
        password: 'correct-horse-battery',
        consents: [{ kind: 'gdpr', version: '2026-05-28' }],
      });
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('new@test.com');
    expect(res.body.access_token).toBeTruthy();
    expect(res.body.refresh_token).toBeTruthy();
  });

  it('rejects weak passwords', async () => {
    const res = await request(app)
      .post('/v1/auth/register')
      .send({
        email: 'weak@test.com',
        password: 'short',
        consents: [{ kind: 'gdpr', version: '2026-05-28' }],
      });
    expect(res.status).toBe(400);
  });

  it('rejects duplicate emails', async () => {
    const u = await registerUser();
    const res = await request(app)
      .post('/v1/auth/register')
      .send({
        email: u.email,
        password: 'correct-horse-battery',
        consents: [{ kind: 'gdpr', version: '2026-05-28' }],
      });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('email_in_use');
  });

  it('logs in with correct credentials', async () => {
    const u = await registerUser();
    const res = await request(app)
      .post('/v1/auth/login')
      .send({ email: u.email, password: u.password });
    expect(res.status).toBe(200);
    expect(res.body.access_token).toBeTruthy();
  });

  it('rejects bad password', async () => {
    const u = await registerUser();
    const res = await request(app)
      .post('/v1/auth/login')
      .send({ email: u.email, password: 'wrong-wrong-wrong' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('invalid_credentials');
  });

  it('refreshes and rotates the refresh token', async () => {
    const u = await registerUser();
    const res = await request(app).post('/v1/auth/refresh').send({ refresh_token: u.refreshToken });
    expect(res.status).toBe(200);
    expect(res.body.refresh_token).toBeTruthy();
    expect(res.body.refresh_token).not.toBe(u.refreshToken);
    // old token shouldnt work anymore
    const replay = await request(app).post('/v1/auth/refresh').send({ refresh_token: u.refreshToken });
    expect(replay.status).toBe(401);
  });

  it('logout invalidates refresh token', async () => {
    const u = await registerUser();
    await request(app).post('/v1/auth/logout').send({ refresh_token: u.refreshToken });
    const replay = await request(app).post('/v1/auth/refresh').send({ refresh_token: u.refreshToken });
    expect(replay.status).toBe(401);
  });
});
