import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, auth, registerAdmin, registerUser } from './helpers.js';

describe('ingredient dictionary', () => {
  it('records ingredients from a menu item and fuzzy-searches them across users', async () => {
    const admin = await registerAdmin();
    const v = await request(app)
      .post('/v1/venues')
      .set(auth(admin.accessToken))
      .send({ name: 'V', kind: 'cafe', lat: 40.64, lng: 22.94 });
    await request(app)
      .post(`/v1/venues/${v.body.id}/menu`)
      .set(auth(admin.accessToken))
      .send({
        name_en: 'Salad',
        ingredients: ['Tomato', 'Feta Cheese'],
        allergens: [],
        allergens_declared: true,
      });

    // a different user can fuzzy-search the shared pool, typo tolerated
    const other = await registerUser();
    const res = await request(app)
      .get('/v1/ingredients?q=tomatoo')
      .set(auth(other.accessToken));
    expect(res.status).toBe(200);
    expect(res.body.items).toContain('tomato');
  });

  it('requires auth', async () => {
    const res = await request(app).get('/v1/ingredients?q=x');
    expect(res.status).toBe(401);
  });
});
