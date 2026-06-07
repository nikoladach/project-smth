import { DietLimitsSchema } from '@app/shared';
import { Router } from 'express';
import { z } from 'zod';
import { decryptFor } from '../crypto/envelope.js';
import { pool } from '../db.js';
import {
  getCustomAllergensByIds,
  getCustomConditionsByIds,
} from '../custom/repo.js';
import { HttpError } from '../middleware/errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { getDietProfile, resolveCustoms, upsertDietProfile } from './repo.js';
import { buildDocx, type Block } from './docx.js';

export const meRouter = Router();

meRouter.use(requireAuth);

// PUT body uses IDs for customs (storage shape), the engine on both client and server consumes resolved objects which we fill in on GET
const CookingMethodEnum = z.enum([
  'raw',
  'boiled',
  'steamed',
  'baked',
  'grilled',
  'pan_fried',
  'deep_fried',
  'roasted',
]);
const CookingMediumEnum = z.enum(['none', 'olive_oil', 'sunflower_oil', 'butter', 'lard']);

export const PutDietProfileSchema = z
  .object({
    allergens: z.array(z.string()).default([]),
    conditions: z.array(z.string()).default([]),
    limits: DietLimitsSchema.default({}),
    limit_mode: z.enum(['hard', 'soft']).default('hard'),
    custom_condition_ids: z.array(z.string().uuid()).default([]),
    custom_allergen_ids: z.array(z.string().uuid()).default([]),
    avoid_cooking_methods: z.array(CookingMethodEnum).default([]),
    avoid_cooking_media: z.array(CookingMediumEnum).default([]),
    height_cm: z.number().positive().max(300).optional(),
    weight_kg: z.number().positive().max(700).optional(),
    age: z.number().int().positive().max(130).optional(),
    sex: z.enum(['male', 'female']).optional(),
    activity_level: z.enum(['sedentary', 'light', 'moderate', 'active', 'very_active']).optional(),
    goal: z.enum(['lose_weight', 'gain_muscle', 'maintain']).optional(),
  })
  .strict();

meRouter.get('/', async (req, res, next) => {
  try {
    const user = req.user!;
    const diet = await getDietProfile(user.id);
    if (!diet) {
      res.json({ user: { id: user.id, email: user.email, role: user.role }, diet: null });
      return;
    }
    const customs = await resolveCustoms(diet, user.id);
    res.json({
      user: { id: user.id, email: user.email, role: user.role },
      diet: {
        allergens: diet.allergens,
        conditions: diet.conditions,
        limits: diet.limits,
        limit_mode: diet.limit_mode,
        custom_condition_ids: diet.custom_condition_ids,
        custom_allergen_ids: diet.custom_allergen_ids,
        custom_conditions: customs.custom_conditions,
        custom_allergens: customs.custom_allergens,
        avoid_cooking_methods: diet.avoid_cooking_methods,
        avoid_cooking_media: diet.avoid_cooking_media,
        height_cm: diet.height_cm,
        weight_kg: diet.weight_kg,
        age: diet.age,
        sex: diet.sex,
        activity_level: diet.activity_level,
        goal: diet.goal,
        updated_at: diet.updated_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

meRouter.get('/diet', async (req, res, next) => {
  try {
    const diet = await getDietProfile(req.user!.id);
    if (!diet) throw new HttpError(404, 'diet_profile_missing', 'No diet profile');
    const customs = await resolveCustoms(diet, req.user!.id);
    res.json({
      allergens: diet.allergens,
      conditions: diet.conditions,
      limits: diet.limits,
      limit_mode: diet.limit_mode,
      custom_condition_ids: diet.custom_condition_ids,
      custom_allergen_ids: diet.custom_allergen_ids,
      custom_conditions: customs.custom_conditions,
      custom_allergens: customs.custom_allergens,
      avoid_cooking_methods: diet.avoid_cooking_methods,
      avoid_cooking_media: diet.avoid_cooking_media,
      height_cm: diet.height_cm,
      weight_kg: diet.weight_kg,
      age: diet.age,
      sex: diet.sex,
      activity_level: diet.activity_level,
      goal: diet.goal,
      updated_at: diet.updated_at,
    });
  } catch (err) {
    next(err);
  }
});

meRouter.put('/diet', validate(PutDietProfileSchema), async (req, res, next) => {
  try {
    const body = req.body as ReturnType<typeof PutDietProfileSchema.parse>;

    // guard: drop any custom ids the caller doesnt actually have access to, otherwise a stale UI could persist someone else's pending conditions on this user's profile
    // (a previous version of the editor cache leaked across logins exactly this way so the fix is server-side so it cant recur)
    const userId = req.user!.id;
    const [allowedConds, allowedAllergs] = await Promise.all([
      body.custom_condition_ids.length > 0
        ? getCustomConditionsByIds(body.custom_condition_ids)
        : Promise.resolve([]),
      body.custom_allergen_ids.length > 0
        ? getCustomAllergensByIds(body.custom_allergen_ids)
        : Promise.resolve([]),
    ]);
    const filteredCondIds = allowedConds
      .filter((c) => c.created_by === userId || c.status === 'approved')
      .map((c) => c.id);
    const filteredAllergIds = allowedAllergs
      .filter((a) => a.created_by === userId || a.status === 'approved')
      .map((a) => a.id);

    const updated = await upsertDietProfile(userId, {
      allergens: body.allergens as never,
      conditions: body.conditions as never,
      limits: body.limits,
      limit_mode: body.limit_mode,
      custom_conditions: [],
      custom_allergens: [],
      custom_condition_ids: filteredCondIds,
      custom_allergen_ids: filteredAllergIds,
      avoid_cooking_methods: body.avoid_cooking_methods as never,
      avoid_cooking_media: body.avoid_cooking_media as never,
      ...(body.height_cm !== undefined ? { height_cm: body.height_cm } : {}),
      ...(body.weight_kg !== undefined ? { weight_kg: body.weight_kg } : {}),
      ...(body.age !== undefined ? { age: body.age } : {}),
      ...(body.sex !== undefined ? { sex: body.sex } : {}),
      ...(body.activity_level !== undefined ? { activity_level: body.activity_level } : {}),
      ...(body.goal !== undefined ? { goal: body.goal } : {}),
    });
    const customs = await resolveCustoms(updated, req.user!.id);
    res.json({
      allergens: updated.allergens,
      conditions: updated.conditions,
      limits: updated.limits,
      limit_mode: updated.limit_mode,
      custom_condition_ids: updated.custom_condition_ids,
      custom_allergen_ids: updated.custom_allergen_ids,
      custom_conditions: customs.custom_conditions,
      custom_allergens: customs.custom_allergens,
      avoid_cooking_methods: updated.avoid_cooking_methods,
      avoid_cooking_media: updated.avoid_cooking_media,
      height_cm: updated.height_cm,
      weight_kg: updated.weight_kg,
      age: updated.age,
      sex: updated.sex,
      activity_level: updated.activity_level,
      goal: updated.goal,
      updated_at: updated.updated_at,
    });
  } catch (err) {
    next(err);
  }
});

interface ExportUser {
  id: string;
  email: string;
  role: string;
  created_at: Date | string;
}

async function collectExportData(user: ExportUser) {
  const [diet, checkIns, sharesOut, sharesIn, shareEvents, consents, pushTokens, customConditions, customAllergens] =
    await Promise.all([
      getDietProfile(user.id),
      pool.query(
        `SELECT id, venue_id, occurred_at, ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lng,
                verdict, verdict_reasons, consumed_item_ids
         FROM check_ins WHERE user_id = $1 ORDER BY occurred_at DESC`,
        [user.id],
      ),
      pool.query(
        `SELECT id, sharee_email, sharee_id, scopes, status, expires_at, created_at, accepted_at, revoked_at
         FROM shares WHERE sharer_id = $1 ORDER BY created_at DESC`,
        [user.id],
      ),
      pool.query(
        `SELECT id, sharer_id, scopes, status, accepted_at FROM shares WHERE sharee_id = $1`,
        [user.id],
      ),
      pool.query(
        `SELECT se.id, se.share_id, se.kind, se.payload, se.ts
         FROM share_events se
         JOIN shares s ON s.id = se.share_id
         WHERE s.sharer_id = $1 ORDER BY se.ts DESC`,
        [user.id],
      ),
      pool.query(
        `SELECT id, kind, version, granted_at, revoked_at FROM consents WHERE user_id = $1 ORDER BY granted_at DESC`,
        [user.id],
      ),
      pool.query(
        `SELECT id, platform, last_seen_at, created_at FROM push_tokens WHERE user_id = $1`,
        [user.id],
      ),
      pool.query(
        `SELECT id, name, notes, limits, banned_ingredients, banned_allergen_aliases, status, created_at
         FROM custom_conditions WHERE created_by = $1`,
        [user.id],
      ),
      pool.query(
        `SELECT id, name, notes, status, created_at
         FROM custom_allergens WHERE created_by = $1`,
        [user.id],
      ),
    ]);

  // the export is the user's own data (right of access) so decrypt the clinical notes so the export is human-readable rather than ciphertext
  await Promise.all(
    [...customConditions.rows, ...customAllergens.rows].map(async (r) => {
      if (r.notes) r.notes = await decryptFor(user.id, r.notes);
    }),
  );

  return {
    generated_at: new Date().toISOString(),
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      created_at: user.created_at,
    },
    diet_profile: diet,
    check_ins: checkIns.rows,
    shares_outgoing: sharesOut.rows,
    shares_incoming: sharesIn.rows,
    share_events: shareEvents.rows,
    consents: consents.rows,
    push_tokens: pushTokens.rows,
    custom_conditions: customConditions.rows,
    custom_allergens: customAllergens.rows,
  };
}

type ExportData = Awaited<ReturnType<typeof collectExportData>>;

// render the structured export as a human-readable Word document
function exportBlocks(data: ExportData): Block[] {
  const blocks: Block[] = [];
  const fmt = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v));

  blocks.push({ k: 'title', text: 'Dietary Companion — Personal Data Export' });
  blocks.push({ k: 'p', text: `Generated: ${fmt(data.generated_at)}` });

  blocks.push({ k: 'h1', text: 'Account' });
  blocks.push({ k: 'p', text: `Email: ${fmt(data.user.email)}` });
  blocks.push({ k: 'p', text: `User ID: ${fmt(data.user.id)}` });
  blocks.push({ k: 'p', text: `Role: ${fmt(data.user.role)}` });
  blocks.push({ k: 'p', text: `Account created: ${fmt(data.user.created_at)}` });

  blocks.push({ k: 'h1', text: 'Dietary profile' });
  const d = data.diet_profile;
  if (!d) {
    blocks.push({ k: 'p', text: 'No dietary profile saved.' });
  } else {
    blocks.push({ k: 'p', text: `Allergens: ${d.allergens?.length ? d.allergens.join(', ') : 'none'}` });
    blocks.push({ k: 'p', text: `Conditions: ${d.conditions?.length ? d.conditions.join(', ') : 'none'}` });
    const limitEntries = Object.entries(d.limits ?? {});
    blocks.push({
      k: 'p',
      text: `Limits: ${limitEntries.length ? limitEntries.map(([k, v]) => `${k}=${v}`).join(', ') : 'none'}`,
    });
    blocks.push({ k: 'p', text: `Limit mode: ${fmt(d.limit_mode)}` });
    blocks.push({
      k: 'p',
      text: `Avoid cooking methods: ${d.avoid_cooking_methods?.length ? d.avoid_cooking_methods.join(', ') : 'none'}`,
    });
    blocks.push({
      k: 'p',
      text: `Avoid food cooked in: ${d.avoid_cooking_media?.length ? d.avoid_cooking_media.join(', ') : 'none'}`,
    });
    const stats: string[] = [];
    if (d.height_cm != null) stats.push(`height ${d.height_cm} cm`);
    if (d.weight_kg != null) stats.push(`weight ${d.weight_kg} kg`);
    if (d.age != null) stats.push(`age ${d.age}`);
    if (d.sex != null) stats.push(`sex ${d.sex}`);
    if (d.activity_level != null) stats.push(`activity ${d.activity_level}`);
    if (d.goal != null) stats.push(`goal ${d.goal}`);
    if (stats.length) blocks.push({ k: 'p', text: `Body stats: ${stats.join(', ')}` });
  }

  blocks.push({ k: 'h1', text: 'Custom conditions' });
  if (!data.custom_conditions.length) blocks.push({ k: 'p', text: 'None.' });
  for (const c of data.custom_conditions) {
    blocks.push({ k: 'h2', text: fmt(c.name) });
    if (c.notes) blocks.push({ k: 'p', text: `Notes: ${fmt(c.notes)}` });
    blocks.push({ k: 'p', text: `Status: ${fmt(c.status)}` });
  }

  blocks.push({ k: 'h1', text: 'Custom allergens' });
  if (!data.custom_allergens.length) blocks.push({ k: 'p', text: 'None.' });
  for (const a of data.custom_allergens) {
    blocks.push({ k: 'h2', text: fmt(a.name) });
    if (a.notes) blocks.push({ k: 'p', text: `Notes: ${fmt(a.notes)}` });
    blocks.push({ k: 'p', text: `Status: ${fmt(a.status)}` });
  }

  blocks.push({ k: 'h1', text: `Check-ins (${data.check_ins.length})` });
  if (!data.check_ins.length) blocks.push({ k: 'p', text: 'None.' });
  for (const ci of data.check_ins) {
    blocks.push({ k: 'bullet', text: `${fmt(ci.occurred_at)} — verdict: ${fmt(ci.verdict)}` });
  }

  blocks.push({ k: 'h1', text: 'People who can see me' });
  if (!data.shares_outgoing.length) blocks.push({ k: 'p', text: 'None.' });
  for (const s of data.shares_outgoing) {
    blocks.push({
      k: 'bullet',
      text: `${fmt(s.sharee_email)} — scopes: ${(s.scopes ?? []).join(', ') || 'none'} — ${fmt(s.status)}`,
    });
  }

  return blocks;
}

meRouter.get('/export', async (req, res, next) => {
  try {
    const data = await collectExportData(req.user!);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// the user-facing export: the same data rendered as a Word (.docx) document, returned base64-wrapped so the mobile client can write it straight to a .docx
meRouter.get('/export.docx', async (req, res, next) => {
  try {
    const data = await collectExportData(req.user!);
    const docx = buildDocx(exportBlocks(data));
    const stamp = new Date().toISOString().slice(0, 10);
    res.json({
      filename: `dietary-companion-export-${stamp}.docx`,
      mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      data: docx.toString('base64'),
    });
  } catch (err) {
    next(err);
  }
});

meRouter.delete('/', async (req, res, next) => {
  const userId = req.user!.id;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE users SET deleted_at = now(), gdpr_erasure_requested_at = now() WHERE id = $1`,
      [userId],
    );
    await client.query(`UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`, [
      userId,
    ]);
    await client.query(
      `UPDATE shares SET status = 'revoked', revoked_at = now()
       WHERE (sharer_id = $1 OR sharee_id = $1) AND status IN ('pending', 'active')`,
      [userId],
    );
    await client.query(`DELETE FROM push_tokens WHERE user_id = $1`, [userId]);
    await client.query(`DELETE FROM current_locations WHERE user_id = $1`, [userId]);
    await client.query(
      `INSERT INTO audit_log (actor_user_id, action, target_kind, target_id, payload)
       VALUES ($1, 'gdpr_erasure_requested', 'user', $1, '{}'::jsonb)`,
      [userId],
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    return next(err);
  } finally {
    client.release();
  }
  res.status(204).end();
});

meRouter.get('/share-events', async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query['limit'] ?? 100), 500);
    const { rows } = await pool.query(
      `SELECT se.id, se.share_id, se.kind, se.payload, se.ts, se.reviewed_at, se.review_action,
              s.sharee_email, s.sharee_id, s.scopes
       FROM share_events se
       JOIN shares s ON s.id = se.share_id
       WHERE s.sharer_id = $1
       ORDER BY se.ts DESC
       LIMIT $2`,
      [req.user!.id, limit],
    );
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

const ShareEventIdParam = z.object({ id: z.string().uuid() }).strict();

// fetch a caregiver-access event that belongs to the calling user (as the sharer), or null if it isn't theirs / doesn't exist
async function getOwnShareEvent(eventId: string, sharerId: string) {
  const { rows } = await pool.query<{
    id: string;
    kind: string;
    payload: Record<string, unknown>;
    reviewed_at: Date | null;
  }>(
    `SELECT se.id, se.kind, se.payload, se.reviewed_at
     FROM share_events se
     JOIN shares s ON s.id = se.share_id
     WHERE se.id = $1 AND s.sharer_id = $2`,
    [eventId, sharerId],
  );
  return rows[0] ?? null;
}

// approve (keep) a caregiver edit — just records that the user reviewed it
meRouter.post('/share-events/:id/approve', validate(ShareEventIdParam, 'params'), async (req, res, next) => {
  try {
    const { id } = req.params as unknown as { id: string };
    const event = await getOwnShareEvent(id, req.user!.id);
    if (!event) throw new HttpError(404, 'not_found', 'Event not found');
    await pool.query(
      `UPDATE share_events SET reviewed_at = now(), review_action = 'approved' WHERE id = $1`,
      [id],
    );
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// revert a caregiver edit — restore the diet profile to the snapshot captured before the edit
// only diet_edit events carry a before-snapshot
meRouter.post('/share-events/:id/revert', validate(ShareEventIdParam, 'params'), async (req, res, next) => {
  try {
    const { id } = req.params as unknown as { id: string };
    const userId = req.user!.id;
    const event = await getOwnShareEvent(id, userId);
    if (!event) throw new HttpError(404, 'not_found', 'Event not found');
    if (event.kind !== 'diet_edit') {
      throw new HttpError(400, 'not_revertable', 'This event is not a profile edit');
    }
    const before = (event.payload as { before?: Record<string, unknown> }).before;
    if (!before) {
      throw new HttpError(400, 'no_snapshot', 'This edit has no saved previous state to restore');
    }

    // re-filter the snapshot's custom ids against what the user may still use, in case access changed since the edit was made
    const condIds = (before['custom_condition_ids'] as string[] | undefined) ?? [];
    const allergIds = (before['custom_allergen_ids'] as string[] | undefined) ?? [];
    const [allowedConds, allowedAllergs] = await Promise.all([
      condIds.length > 0 ? getCustomConditionsByIds(condIds) : Promise.resolve([]),
      allergIds.length > 0 ? getCustomAllergensByIds(allergIds) : Promise.resolve([]),
    ]);
    const filteredCondIds = allowedConds
      .filter((c) => c.created_by === userId || c.status === 'approved')
      .map((c) => c.id);
    const filteredAllergIds = allowedAllergs
      .filter((a) => a.created_by === userId || a.status === 'approved')
      .map((a) => a.id);

    await upsertDietProfile(userId, {
      allergens: ((before['allergens'] as string[] | undefined) ?? []) as never,
      conditions: ((before['conditions'] as string[] | undefined) ?? []) as never,
      limits: (before['limits'] as Record<string, number> | undefined) ?? {},
      limit_mode: (before['limit_mode'] as 'hard' | 'soft' | undefined) ?? 'hard',
      custom_conditions: [],
      custom_allergens: [],
      custom_condition_ids: filteredCondIds,
      custom_allergen_ids: filteredAllergIds,
      avoid_cooking_methods: ((before['avoid_cooking_methods'] as string[] | undefined) ?? []) as never,
      avoid_cooking_media: ((before['avoid_cooking_media'] as string[] | undefined) ?? []) as never,
      ...(before['height_cm'] != null ? { height_cm: before['height_cm'] as number } : {}),
      ...(before['weight_kg'] != null ? { weight_kg: before['weight_kg'] as number } : {}),
      ...(before['age'] != null ? { age: before['age'] as number } : {}),
      ...(before['sex'] != null ? { sex: before['sex'] as never } : {}),
      ...(before['activity_level'] != null ? { activity_level: before['activity_level'] as never } : {}),
      ...(before['goal'] != null ? { goal: before['goal'] as never } : {}),
    });

    await pool.query(
      `UPDATE share_events SET reviewed_at = now(), review_action = 'reverted' WHERE id = $1`,
      [id],
    );
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
