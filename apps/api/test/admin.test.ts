import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, auth, registerAdmin, registerUser } from './helpers.js';

describe('admin', () => {
  it('only assigns venues to restaurant accounts', async () => {
    const admin = await registerAdmin();
    const indiv = await registerUser();
    const resto = await request(app)
      .post('/v1/admin/users')
      .set(auth(admin.accessToken))
      .send({ email: `r-${Date.now()}@t.com`, password: 'password12' });

    const bad = await request(app)
      .post('/v1/venues')
      .set(auth(admin.accessToken))
      .send({ kind: 'cafe', lat: 40.6, lng: 22.9, owner_email: indiv.email });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe('owner_not_restaurant');

    const ok = await request(app)
      .post('/v1/venues')
      .set(auth(admin.accessToken))
      .send({ kind: 'cafe', lat: 40.6, lng: 22.9, owner_email: resto.body.email });
    expect(ok.status).toBe(201);
  });

  it('edits a user role and permanently deletes a user', async () => {
    const admin = await registerAdmin();
    const u = await registerUser();

    const patch = await request(app)
      .patch(`/v1/admin/users/${u.user.id}`)
      .set(auth(admin.accessToken))
      .send({ role: 'restaurant' });
    expect(patch.status).toBe(200);
    expect(patch.body.role).toBe('restaurant');

    const del = await request(app)
      .delete(`/v1/admin/users/${u.user.id}`)
      .set(auth(admin.accessToken));
    expect(del.status).toBe(204);

    const list = await request(app).get('/v1/admin/users').set(auth(admin.accessToken));
    expect(list.body.items.find((x: { id: string }) => x.id === u.user.id)).toBeUndefined();
  });

  it('cannot delete your own admin account', async () => {
    const admin = await registerAdmin();
    const res = await request(app)
      .delete(`/v1/admin/users/${admin.user.id}`)
      .set(auth(admin.accessToken));
    expect(res.status).toBe(400);
  });

  it('admin routes require the admin role', async () => {
    const u = await registerUser();
    const res = await request(app).get('/v1/admin/users').set(auth(u.accessToken));
    expect(res.status).toBe(403);
  });
});
