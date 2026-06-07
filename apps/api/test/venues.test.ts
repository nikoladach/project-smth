import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, auth, registerAdmin, registerUser } from './helpers.js';

describe('venues + menu items', () => {
  it('creates a venue (admin) and lists it in its bbox', async () => {
    const u = await registerAdmin();
    const created = await request(app)
      .post('/v1/venues')
      .set(auth(u.accessToken))
      .send({
        name: 'Test Taverna',
        kind: 'taverna',
        lat: 40.64,
        lng: 22.94,
      });
    expect(created.status).toBe(201);
    expect(created.body.id).toBeTruthy();

    const list = await request(app)
      .get('/v1/venues?bbox=40.63,22.93,40.65,22.95')
      .set(auth(u.accessToken));
    expect(list.status).toBe(200);
    const ids = list.body.venues.map((v: { id: string }) => v.id);
    expect(ids).toContain(created.body.id);
  });

  it('forbids non-admins from creating venues', async () => {
    const u = await registerUser();
    const res = await request(app)
      .post('/v1/venues')
      .set(auth(u.accessToken))
      .send({ name: 'X', kind: 'cafe', lat: 40.64, lng: 22.94 });
    expect(res.status).toBe(403);
  });

  it('rejects too-large bboxes', async () => {
    const u = await registerUser();
    const res = await request(app)
      .get('/v1/venues?bbox=40.0,22.0,42.0,24.0')
      .set(auth(u.accessToken));
    expect(res.status).toBe(400);
  });

  it('adds a menu item and lists it', async () => {
    const u = await registerAdmin();
    const v = await request(app)
      .post('/v1/venues')
      .set(auth(u.accessToken))
      .send({ name: 'V', kind: 'cafe', lat: 40.64, lng: 22.94 });
    const item = await request(app)
      .post(`/v1/venues/${v.body.id}/menu`)
      .set(auth(u.accessToken))
      .send({
        name_en: 'Frappé',
        ingredients: ['coffee', 'milk'],
        allergens: ['milk'],
        allergens_declared: true,
      });
    expect(item.status).toBe(201);
    expect(item.body.confidence).toBe('user_submitted');

    const list = await request(app).get(`/v1/venues/${v.body.id}/menu`).set(auth(u.accessToken));
    expect(list.status).toBe(200);
    expect(list.body.items.length).toBe(1);
    expect(list.body.items[0].allergens).toEqual(['milk']);
  });

  it('rejects menu items without a name', async () => {
    const u = await registerAdmin();
    const v = await request(app)
      .post('/v1/venues')
      .set(auth(u.accessToken))
      .send({ name: 'V', kind: 'cafe', lat: 40.64, lng: 22.94 });
    const item = await request(app)
      .post(`/v1/venues/${v.body.id}/menu`)
      .set(auth(u.accessToken))
      .send({ ingredients: [], allergens: [], allergens_declared: true });
    expect(item.status).toBe(400);
  });
});
