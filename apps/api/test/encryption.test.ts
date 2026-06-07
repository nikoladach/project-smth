import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, auth, registerUser } from './helpers.js';
import { pool } from '../src/db.js';

describe('field encryption (clinical notes)', () => {
  it('stores notes as ciphertext at rest but returns plaintext on read', async () => {
    const u = await registerUser();
    const secret = 'Patient reacts to penicillin; carries an EpiPen.';

    const created = await request(app)
      .post('/v1/custom-conditions')
      .set(auth(u.accessToken))
      .send({ name: 'Drug allergy', notes: secret });
    expect(created.status).toBe(201);
    // API surface returns the real plaintext
    expect(created.body.notes).toBe(secret);
    const id = created.body.id as string;

    // whats actually persisted must NOT be the plaintext, its an envelope token
    const { rows } = await pool.query<{ notes: string }>(
      'SELECT notes FROM custom_conditions WHERE id = $1',
      [id],
    );
    expect(rows[0].notes).not.toBe(secret);
    expect(rows[0].notes).not.toContain('penicillin');
    expect(rows[0].notes.startsWith('enc.v1.')).toBe(true);

    // a per-user wrapped DEK was created, the raw DEK is never stored
    const keys = await pool.query('SELECT wrapped_dek FROM user_data_keys WHERE user_id = $1', [
      u.user.id,
    ]);
    expect(keys.rowCount).toBe(1);

    // reading back through the API decrypts transparently
    const list = await request(app).get('/v1/custom-conditions').set(auth(u.accessToken));
    expect(list.status).toBe(200);
    const found = list.body.items.find((i: { id: string }) => i.id === id);
    expect(found.notes).toBe(secret);
  });

  it('encrypts the diet profile (diagnoses/allergens) at rest, clears plaintext columns', async () => {
    const u = await registerUser();

    const put = await request(app)
      .put('/v1/me/diet')
      .set(auth(u.accessToken))
      .send({
        allergens: ['peanuts', 'gluten'],
        conditions: ['celiac', 't2_diabetes'],
        limits: { sodium_per_day_mg: 1500 },
        limit_mode: 'hard',
        weight_kg: 72,
      });
    expect(put.status).toBe(200);
    expect(put.body.conditions).toEqual(['celiac', 't2_diabetes']);

    // at rest the sensitive column is an envelope token, the legacy plaintext
    // columns are emptied so no diagnosis data lingers in the clear
    const { rows } = await pool.query<{
      sensitive: string | null;
      allergens: string[];
      conditions: string[];
      weight_kg: string | null;
    }>('SELECT sensitive, allergens, conditions, weight_kg FROM diet_profiles WHERE user_id = $1', [
      u.user.id,
    ]);
    expect(rows[0].sensitive?.startsWith('enc.v1.')).toBe(true);
    expect(rows[0].sensitive).not.toContain('celiac');
    expect(rows[0].allergens).toEqual([]);
    expect(rows[0].conditions).toEqual([]);
    expect(rows[0].weight_kg).toBeNull();

    // read back through the API decrypts transparently
    const got = await request(app).get('/v1/me/diet').set(auth(u.accessToken));
    expect(got.status).toBe(200);
    expect(got.body.conditions).toEqual(['celiac', 't2_diabetes']);
    expect(got.body.allergens).toEqual(['peanuts', 'gluten']);
    expect(got.body.weight_kg).toBe(72);
  });

  it('encrypts each user under a distinct key (different ciphertext for same text)', async () => {
    const text = 'Coeliac — strict gluten avoidance.';
    const a = await registerUser();
    const b = await registerUser();

    const ca = await request(app)
      .post('/v1/custom-conditions')
      .set(auth(a.accessToken))
      .send({ name: 'Coeliac', notes: text });
    const cb = await request(app)
      .post('/v1/custom-conditions')
      .set(auth(b.accessToken))
      .send({ name: 'Coeliac', notes: text });

    const { rows } = await pool.query<{ notes: string }>(
      'SELECT notes FROM custom_conditions WHERE id = ANY($1::uuid[])',
      [[ca.body.id, cb.body.id]],
    );
    expect(rows[0].notes).not.toBe(rows[1].notes); // distinct DEKs + random IVs so the ciphertext differs
  });
});
