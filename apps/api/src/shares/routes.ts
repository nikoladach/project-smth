import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import {
  createCustomAllergen,
  createCustomCondition,
  getCustomAllergensByIds,
  getCustomConditionsByIds,
  listCustomAllergensForUser,
  listCustomConditionsForUser,
} from '../custom/repo.js';
import {
  CreateCustomAllergenSchema,
  CreateCustomConditionSchema,
} from '../custom/schemas.js';
import { PutDietProfileSchema } from '../me/routes.js';
import { getDietProfile, resolveCustoms, upsertDietProfile } from '../me/repo.js';
import { HttpError } from '../middleware/errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { getCaregiverNow } from './caregiver_view.js';
import {
  acceptShare,
  createShare,
  getShareById,
  listSharesByCaregiver,
  listSharesBySharer,
  recordShareEvent,
  revokeShare,
} from './repo.js';
import { CreateShareSchema, ShareIdParam } from './schemas.js';

export const sharesRouter = Router();
sharesRouter.use(requireAuth);

sharesRouter.post('/', validate(CreateShareSchema), async (req, res, next) => {
  try {
    const body = req.body as ReturnType<typeof CreateShareSchema.parse>;
    if (body.sharee_email.toLowerCase() === req.user!.email.toLowerCase()) {
      throw new HttpError(400, 'cannot_share_with_self', 'You cannot share with yourself');
    }
    const share = await createShare({
      sharer_id: req.user!.id,
      sharee_email: body.sharee_email.toLowerCase(),
      scopes: body.scopes,
      ...(body.expires_at ? { expires_at: new Date(body.expires_at) } : {}),
    });
    res.status(201).json(share);
  } catch (err) {
    next(err);
  }
});

sharesRouter.get('/', async (req, res, next) => {
  try {
    const items = await listSharesBySharer(req.user!.id);
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

sharesRouter.delete('/:id', validate(ShareIdParam, 'params'), async (req, res, next) => {
  try {
    const { id } = req.params as unknown as { id: string };
    const ok = await revokeShare({ share_id: id, sharer_id: req.user!.id });
    if (!ok) throw new HttpError(404, 'not_found', 'Share not found');
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

sharesRouter.get('/incoming', async (req, res, next) => {
  try {
    const items = await listSharesByCaregiver({
      user_id: req.user!.id,
      email: req.user!.email,
    });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

sharesRouter.post('/incoming/:id/accept', validate(ShareIdParam, 'params'), async (req, res, next) => {
  try {
    const { id } = req.params as unknown as { id: string };
    const ok = await acceptShare({
      share_id: id,
      sharee_id: req.user!.id,
      sharee_email: req.user!.email,
    });
    if (!ok) throw new HttpError(404, 'not_found', 'Pending share not found');
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

sharesRouter.get('/incoming/:id/now', validate(ShareIdParam, 'params'), async (req, res, next) => {
  try {
    const { id } = req.params as unknown as { id: string };
    const share = await getShareById(id);
    if (!share) throw new HttpError(404, 'not_found', 'Share not found');
    if (share.status !== 'active' || share.sharee_id !== req.user!.id) {
      throw new HttpError(403, 'forbidden', 'You are not the active caregiver for this share');
    }
    const now = await getCaregiverNow(id);
    if (!now) throw new HttpError(404, 'not_found', 'Share no longer active');
    await recordShareEvent({
      share_id: id,
      kind: now.location ? 'location_read' : 'checkin_read',
    });
    res.json(now);
  } catch (err) {
    next(err);
  }
});

// historical views (require check_ins scope)

const HistoryQuery = z
  .object({
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    cursor: z.string().datetime().optional(),
    limit: z.coerce.number().int().min(1).max(500).default(100),
  })
  .strict();

async function authorizeReadHistory(req_user_id: string, share_id: string) {
  const share = await getShareById(share_id);
  if (!share) throw new HttpError(404, 'not_found', 'Share not found');
  if (share.status !== 'active' || share.sharee_id !== req_user_id) {
    throw new HttpError(403, 'forbidden', 'You are not the active caregiver for this share');
  }
  if (!share.scopes.includes('check_ins')) {
    throw new HttpError(403, 'scope_missing', 'This share does not include check-ins / food log');
  }
  return share;
}

// editing the sharer's medical diet profile is a write capability so its gated behind its own scope
// being able to *read* check-ins never implies the right to *change* what they need to avoid
async function authorizeManageDiet(req_user_id: string, share_id: string) {
  const share = await getShareById(share_id);
  if (!share) throw new HttpError(404, 'not_found', 'Share not found');
  if (share.status !== 'active' || share.sharee_id !== req_user_id) {
    throw new HttpError(403, 'forbidden', 'You are not the active caregiver for this share');
  }
  if (!share.scopes.includes('manage_diet')) {
    throw new HttpError(403, 'scope_missing', 'This share does not allow managing the diet profile');
  }
  return share;
}

sharesRouter.get(
  '/incoming/:id/check-ins',
  validate(ShareIdParam, 'params'),
  validate(HistoryQuery, 'query'),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const q = req.query as unknown as ReturnType<typeof HistoryQuery.parse>;
      const share = await authorizeReadHistory(req.user!.id, id);

      const { rows } = await pool.query(
        `SELECT ci.id, ci.venue_id, v.name AS venue_name, v.kind AS venue_kind,
                ci.occurred_at,
                ST_Y(ci.geom::geometry) AS lat, ST_X(ci.geom::geometry) AS lng,
                ci.verdict, ci.verdict_reasons, ci.consumed_item_ids
         FROM check_ins ci
         JOIN venues v ON v.id = ci.venue_id
         WHERE ci.user_id = $1
           AND ($2::timestamptz IS NULL OR ci.occurred_at >= $2)
           AND ($3::timestamptz IS NULL OR ci.occurred_at <= $3)
           AND ($4::timestamptz IS NULL OR ci.occurred_at < $4)
         ORDER BY ci.occurred_at DESC
         LIMIT $5`,
        [
          share.sharer_id,
          q.from ? new Date(q.from) : null,
          q.to ? new Date(q.to) : null,
          q.cursor ? new Date(q.cursor) : null,
          q.limit,
        ],
      );

      await recordShareEvent({
        share_id: id,
        kind: 'checkin_read',
        payload: { history: true, count: rows.length },
      });

      const items = rows.map((r) => ({
        ...r,
        lat: r.lat === null ? null : Number(r.lat),
        lng: r.lng === null ? null : Number(r.lng),
      }));
      const next_cursor = items.length === q.limit ? items[items.length - 1].occurred_at : null;
      res.json({ items, next_cursor });
    } catch (err) {
      next(err);
    }
  },
);

sharesRouter.get(
  '/incoming/:id/food-entries',
  validate(ShareIdParam, 'params'),
  validate(HistoryQuery, 'query'),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const q = req.query as unknown as ReturnType<typeof HistoryQuery.parse>;
      const share = await authorizeReadHistory(req.user!.id, id);

      const { rows } = await pool.query(
        `SELECT f.id, f.consumed_at, f.meal, f.servings, f.menu_item_id, f.venue_id,
                v.name AS venue_name, f.name,
                f.carbs_g, f.sodium_mg, f.kcal, f.sugar_g, f.fat_g, f.sat_fat_g, f.protein_g,
                f.cooking_method, f.cooking_medium, f.allergens,
                COALESCE(f.image_url, mi.image_url) AS image_url
         FROM food_entries f
         LEFT JOIN venues v ON v.id = f.venue_id
         LEFT JOIN menu_items mi ON mi.id = f.menu_item_id
         WHERE f.user_id = $1
           AND ($2::timestamptz IS NULL OR f.consumed_at >= $2)
           AND ($3::timestamptz IS NULL OR f.consumed_at <= $3)
           AND ($4::timestamptz IS NULL OR f.consumed_at < $4)
         ORDER BY f.consumed_at DESC
         LIMIT $5`,
        [
          share.sharer_id,
          q.from ? new Date(q.from) : null,
          q.to ? new Date(q.to) : null,
          q.cursor ? new Date(q.cursor) : null,
          q.limit,
        ],
      );

      await recordShareEvent({
        share_id: id,
        kind: 'checkin_read',
        payload: { history: true, kind: 'food_entries', count: rows.length },
      });

      const items = rows.map((r) => ({
        ...r,
        servings: Number(r.servings),
        carbs_g: r.carbs_g === null ? null : Number(r.carbs_g),
        sodium_mg: r.sodium_mg === null ? null : Number(r.sodium_mg),
        kcal: r.kcal === null ? null : Number(r.kcal),
        sugar_g: r.sugar_g === null ? null : Number(r.sugar_g),
        fat_g: r.fat_g === null ? null : Number(r.fat_g),
        sat_fat_g: r.sat_fat_g === null ? null : Number(r.sat_fat_g),
        protein_g: r.protein_g === null ? null : Number(r.protein_g),
      }));
      const next_cursor = items.length === q.limit ? items[items.length - 1].consumed_at : null;
      res.json({ items, next_cursor });
    } catch (err) {
      next(err);
    }
  },
);

sharesRouter.get(
  '/incoming/:id/summary',
  validate(ShareIdParam, 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const share = await authorizeReadHistory(req.user!.id, id);
      const from = req.query['from'] as string | undefined;
      const to = req.query['to'] as string | undefined;
      if (!from || !to) {
        throw new HttpError(400, 'missing_range', 'from and to required (ISO timestamps)');
      }
      const fromD = new Date(from);
      const toD = new Date(to);
      if (isNaN(fromD.getTime()) || isNaN(toD.getTime())) {
        throw new HttpError(400, 'invalid_range', 'from/to must be ISO timestamps');
      }
      const { rows } = await pool.query(
        `SELECT
           COALESCE(SUM(kcal      * servings), 0) AS kcal,
           COALESCE(SUM(carbs_g   * servings), 0) AS carbs_g,
           COALESCE(SUM(sugar_g   * servings), 0) AS sugar_g,
           COALESCE(SUM(sodium_mg * servings), 0) AS sodium_mg,
           COALESCE(SUM(fat_g     * servings), 0) AS fat_g,
           COALESCE(SUM(sat_fat_g * servings), 0) AS sat_fat_g,
           COALESCE(SUM(protein_g * servings), 0) AS protein_g,
           COUNT(*)::text AS entry_count
         FROM food_entries
         WHERE user_id = $1 AND consumed_at >= $2 AND consumed_at <= $3`,
        [share.sharer_id, fromD, toD],
      );
      await recordShareEvent({
        share_id: id,
        kind: 'checkin_read',
        payload: { summary: true, from, to },
      });
      const r = rows[0]!;
      res.json({
        from,
        to,
        totals: {
          kcal: Number(r.kcal),
          carbs_g: Number(r.carbs_g),
          sugar_g: Number(r.sugar_g),
          sodium_mg: Number(r.sodium_mg),
          fat_g: Number(r.fat_g),
          sat_fat_g: Number(r.sat_fat_g),
          protein_g: Number(r.protein_g),
        },
        entry_count: Number(r.entry_count),
      });
    } catch (err) {
      next(err);
    }
  },
);

// diet profile management (requires manage_diet scope)

// the customs a caregiver can link are the SHARER's own customs plus any globally approved ones
// exactly what the sharer themselves would see
function customConditionOption(c: {
  id: string;
  created_by: string;
  name: string;
  status: string;
  banned_ingredients: string[];
  banned_allergen_aliases: string[];
  banned_cooking_methods: string[];
  banned_cooking_media: string[];
  limits: Record<string, number>;
}) {
  return {
    id: c.id,
    created_by: c.created_by,
    name: c.name,
    status: c.status,
    banned_ingredients: c.banned_ingredients,
    banned_allergen_aliases: c.banned_allergen_aliases,
    banned_cooking_methods: c.banned_cooking_methods,
    banned_cooking_media: c.banned_cooking_media,
    limits: c.limits,
  };
}

// a self-contained snapshot of a diet profile, stored in the diet_edit audit event so the sharer can later see exactly what a caregiver changed and, if they want, revert to the pre-edit state
// custom records are stored as both ids (for an accurate revert) and names (for a readable diff)
async function snapshotDietProfile(
  diet: Awaited<ReturnType<typeof getDietProfile>>,
  ownerId: string,
) {
  if (!diet) {
    return {
      allergens: [] as string[],
      conditions: [] as string[],
      limits: {} as Record<string, number>,
      limit_mode: 'hard' as 'hard' | 'soft',
      avoid_cooking_methods: [] as string[],
      avoid_cooking_media: [] as string[],
      custom_condition_ids: [] as string[],
      custom_allergen_ids: [] as string[],
      custom_condition_names: [] as string[],
      custom_allergen_names: [] as string[],
      height_cm: null as number | null,
      weight_kg: null as number | null,
      age: null as number | null,
      sex: null as string | null,
      activity_level: null as string | null,
      goal: null as string | null,
    };
  }
  const customs = await resolveCustoms(diet, ownerId);
  return {
    allergens: diet.allergens,
    conditions: diet.conditions,
    limits: diet.limits,
    limit_mode: diet.limit_mode,
    avoid_cooking_methods: diet.avoid_cooking_methods,
    avoid_cooking_media: diet.avoid_cooking_media,
    custom_condition_ids: diet.custom_condition_ids,
    custom_allergen_ids: diet.custom_allergen_ids,
    custom_condition_names: customs.custom_conditions.map((c) => c.name),
    custom_allergen_names: customs.custom_allergens.map((a) => a.name),
    height_cm: diet.height_cm,
    weight_kg: diet.weight_kg,
    age: diet.age,
    sex: diet.sex,
    activity_level: diet.activity_level,
    goal: diet.goal,
  };
}

sharesRouter.get('/incoming/:id/diet', validate(ShareIdParam, 'params'), async (req, res, next) => {
  try {
    const { id } = req.params as unknown as { id: string };
    const share = await authorizeManageDiet(req.user!.id, id);
    const sharerId = share.sharer_id;

    const [diet, availableConditions, availableAllergens] = await Promise.all([
      getDietProfile(sharerId),
      listCustomConditionsForUser(sharerId),
      listCustomAllergensForUser(sharerId),
    ]);

    await recordShareEvent({ share_id: id, kind: 'diet_read' });

    const base = diet ?? {
      allergens: [],
      conditions: [],
      limits: {},
      limit_mode: 'hard' as const,
      custom_condition_ids: [],
      custom_allergen_ids: [],
      avoid_cooking_methods: [],
      avoid_cooking_media: [],
      updated_at: null as unknown as Date,
    };
    const customs = diet
      ? await resolveCustoms(diet, sharerId)
      : { custom_conditions: [], custom_allergens: [] };

    res.json({
      sharer_email: share.sharer_email,
      sharer_id: sharerId,
      diet: {
        allergens: base.allergens,
        conditions: base.conditions,
        limits: base.limits,
        limit_mode: base.limit_mode,
        custom_condition_ids: base.custom_condition_ids,
        custom_allergen_ids: base.custom_allergen_ids,
        custom_conditions: customs.custom_conditions,
        custom_allergens: customs.custom_allergens,
        avoid_cooking_methods: base.avoid_cooking_methods,
        avoid_cooking_media: base.avoid_cooking_media,
        updated_at: base.updated_at,
      },
      available_custom_conditions: availableConditions.map(customConditionOption),
      available_custom_allergens: availableAllergens.map((a) => ({
        id: a.id,
        name: a.name,
        status: a.status,
        created_by: a.created_by,
      })),
    });
  } catch (err) {
    next(err);
  }
});

sharesRouter.put(
  '/incoming/:id/diet',
  validate(ShareIdParam, 'params'),
  validate(PutDietProfileSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const share = await authorizeManageDiet(req.user!.id, id);
      const sharerId = share.sharer_id;
      const body = req.body as ReturnType<typeof PutDietProfileSchema.parse>;

      // same guard as PUT /me/diet, drop any custom ids the SHARER doesnt have access to (their own or globally approved)
      // so a caregiver cant graft a stranger's pending condition onto the profile
      const [allowedConds, allowedAllergs] = await Promise.all([
        body.custom_condition_ids.length > 0
          ? getCustomConditionsByIds(body.custom_condition_ids)
          : Promise.resolve([]),
        body.custom_allergen_ids.length > 0
          ? getCustomAllergensByIds(body.custom_allergen_ids)
          : Promise.resolve([]),
      ]);
      const filteredCondIds = allowedConds
        .filter((c) => c.created_by === sharerId || c.status === 'approved')
        .map((c) => c.id);
      const filteredAllergIds = allowedAllergs
        .filter((a) => a.created_by === sharerId || a.status === 'approved')
        .map((a) => a.id);

      // snapshot the profile before the edit so the sharer can review/revert it
      const previous = await getDietProfile(sharerId);
      const before = await snapshotDietProfile(previous, sharerId);

      const updated = await upsertDietProfile(sharerId, {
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
        // the caregiver editor doesn't manage body stats, so carry the sharer's existing ones through instead of letting the upsert clear them
        ...(previous?.height_cm != null ? { height_cm: previous.height_cm } : {}),
        ...(previous?.weight_kg != null ? { weight_kg: previous.weight_kg } : {}),
        ...(previous?.age != null ? { age: previous.age } : {}),
        ...(previous?.sex != null ? { sex: previous.sex as never } : {}),
        ...(previous?.activity_level != null ? { activity_level: previous.activity_level as never } : {}),
        ...(previous?.goal != null ? { goal: previous.goal as never } : {}),
      });

      const after = await snapshotDietProfile(updated, sharerId);

      // audit every caregiver edit with a full before/after so the sharer can see exactly what changed and approve or revert it from the access log
      await recordShareEvent({
        share_id: id,
        kind: 'diet_edit',
        payload: { v: 1, before, after },
      });

      const customs = await resolveCustoms(updated, sharerId);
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
        updated_at: updated.updated_at,
      });
    } catch (err) {
      next(err);
    }
  },
);

// a caregiver can author a NEW custom condition/allergen FOR the sharer, its owned by the sharer (created_by = sharer_id), starts pending like any other, and is immediately usable on the sharer's profile
// it never touches the caregiver's own customs or profile
// linking it to the profile is a separate PUT /diet step so the caregiver reviews before it takes effect
sharesRouter.post(
  '/incoming/:id/custom-conditions',
  validate(ShareIdParam, 'params'),
  validate(CreateCustomConditionSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const share = await authorizeManageDiet(req.user!.id, id);
      const body = req.body as ReturnType<typeof CreateCustomConditionSchema.parse>;
      const item = await createCustomCondition({
        created_by: share.sharer_id,
        name: body.name,
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
        limits: body.limits,
        banned_ingredients: body.banned_ingredients,
        banned_allergen_aliases: body.banned_allergen_aliases,
        banned_cooking_methods: body.banned_cooking_methods,
        banned_cooking_media: body.banned_cooking_media,
      });
      await recordShareEvent({
        share_id: id,
        kind: 'diet_edit',
        payload: { created: 'custom_condition', name: item.name },
      });
      res.status(201).json(item);
    } catch (err) {
      next(err);
    }
  },
);

sharesRouter.post(
  '/incoming/:id/custom-allergens',
  validate(ShareIdParam, 'params'),
  validate(CreateCustomAllergenSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const share = await authorizeManageDiet(req.user!.id, id);
      const body = req.body as ReturnType<typeof CreateCustomAllergenSchema.parse>;
      const item = await createCustomAllergen({
        created_by: share.sharer_id,
        name: body.name,
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
      });
      await recordShareEvent({
        share_id: id,
        kind: 'diet_edit',
        payload: { created: 'custom_allergen', name: item.name },
      });
      res.status(201).json(item);
    } catch (err) {
      next(err);
    }
  },
);
