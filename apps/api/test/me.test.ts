import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, auth, registerUser } from './helpers.js';

describe('/v1/me', () => {
  it('returns the current user and empty diet on register', async () => {
    const u = await registerUser();
    const res = await request(app).get('/v1/me').set(auth(u.accessToken));
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(u.email);
    expect(res.body.diet.allergens).toEqual([]);
  });

  it('rejects unauthenticated calls', async () => {
    const res = await request(app).get('/v1/me');
    expect(res.status).toBe(401);
  });

  it('upserts the diet profile', async () => {
    const u = await registerUser();
    const res = await request(app)
      .put('/v1/me/diet')
      .set(auth(u.accessToken))
      .send({
        allergens: ['gluten', 'peanuts'],
        conditions: ['celiac'],
        limits: { carbs_per_meal_g: 60 },
        limit_mode: 'hard',
      });
    expect(res.status).toBe(200);
    expect(res.body.allergens).toEqual(['gluten', 'peanuts']);
    expect(res.body.limits.carbs_per_meal_g).toBe(60);

    const get = await request(app).get('/v1/me/diet').set(auth(u.accessToken));
    expect(get.body.conditions).toEqual(['celiac']);
  });

  it('exports user data', async () => {
    const u = await registerUser();
    const res = await request(app).get('/v1/me/export').set(auth(u.accessToken));
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(u.user.id);
    expect(Array.isArray(res.body.consents)).toBe(true);
    expect(res.body.consents.length).toBeGreaterThan(0);
  });

  it('soft-deletes the account and blocks subsequent calls', async () => {
    const u = await registerUser();
    const del = await request(app).delete('/v1/me').set(auth(u.accessToken));
    expect(del.status).toBe(204);
    const next = await request(app).get('/v1/me').set(auth(u.accessToken));
    expect(next.status).toBe(401);
  });
});
