import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, auth, registerAdmin, registerUser } from './helpers.js';

describe('check-ins', () => {
  it('creates a check-in and lists it', async () => {
    const u = await registerAdmin();
    const v = await request(app)
      .post('/v1/venues')
      .set(auth(u.accessToken))
      .send({ name: 'V', kind: 'taverna', lat: 40.64, lng: 22.94 });

    const ci = await request(app)
      .post('/v1/check-ins')
      .set(auth(u.accessToken))
      .send({
        venue_id: v.body.id,
        verdict: 'caution',
        verdict_reasons: [{ kind: 'unverified_source', confidence: 'user_submitted' }],
        consumed_item_ids: [],
      });
    expect(ci.status).toBe(201);
    expect(ci.body.venue_name).toBe('V');

    const list = await request(app).get('/v1/check-ins').set(auth(u.accessToken));
    expect(list.status).toBe(200);
    expect(list.body.items.length).toBe(1);
    expect(list.body.items[0].verdict).toBe('caution');
  });

  it('rejects check-in to non-existent venue', async () => {
    const u = await registerUser();
    const res = await request(app)
      .post('/v1/check-ins')
      .set(auth(u.accessToken))
      .send({
        venue_id: '00000000-0000-0000-0000-000000000000',
        verdict: 'safe',
        verdict_reasons: [],
      });
    expect(res.status).toBe(404);
  });

  it("isolates check-ins between users", async () => {
    const a = await registerAdmin();
    const b = await registerUser();
    const v = await request(app)
      .post('/v1/venues')
      .set(auth(a.accessToken))
      .send({ name: 'V', kind: 'taverna', lat: 40.64, lng: 22.94 });
    await request(app)
      .post('/v1/check-ins')
      .set(auth(a.accessToken))
      .send({ venue_id: v.body.id, verdict: 'safe', verdict_reasons: [] });
    const list = await request(app).get('/v1/check-ins').set(auth(b.accessToken));
    expect(list.body.items.length).toBe(0);
  });
});
