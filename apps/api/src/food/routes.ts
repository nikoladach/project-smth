import { Router } from 'express';
import { HttpError } from '../middleware/errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { createFoodEntry, deleteFoodEntry, getDailySummary, listFoodEntries } from './repo.js';
import {
  CreateFoodEntrySchema,
  FoodEntryIdParam,
  ListFoodEntriesQuerySchema,
} from './schemas.js';

export const foodRouter = Router();
foodRouter.use(requireAuth);

foodRouter.post('/', validate(CreateFoodEntrySchema), async (req, res, next) => {
  try {
    const body = req.body as ReturnType<typeof CreateFoodEntrySchema.parse>;
    const entry = await createFoodEntry({
      user_id: req.user!.id,
      ...(body.consumed_at ? { consumed_at: new Date(body.consumed_at) } : {}),
      meal: body.meal,
      servings: body.servings,
      ...(body.menu_item_id ? { menu_item_id: body.menu_item_id } : {}),
      ...(body.venue_id ? { venue_id: body.venue_id } : {}),
      name: body.name,
      ...(body.carbs_g !== undefined ? { carbs_g: body.carbs_g } : {}),
      ...(body.sodium_mg !== undefined ? { sodium_mg: body.sodium_mg } : {}),
      ...(body.kcal !== undefined ? { kcal: body.kcal } : {}),
      ...(body.sugar_g !== undefined ? { sugar_g: body.sugar_g } : {}),
      ...(body.fat_g !== undefined ? { fat_g: body.fat_g } : {}),
      ...(body.sat_fat_g !== undefined ? { sat_fat_g: body.sat_fat_g } : {}),
      ...(body.protein_g !== undefined ? { protein_g: body.protein_g } : {}),
      ...(body.cooking_method ? { cooking_method: body.cooking_method } : {}),
      ...(body.cooking_medium ? { cooking_medium: body.cooking_medium } : {}),
      ...(body.allergens.length > 0 ? { allergens: body.allergens } : {}),
      ...(body.image_url ? { image_url: body.image_url } : {}),
    });
    res.status(201).json(entry);
  } catch (err) {
    next(err);
  }
});

foodRouter.get('/', validate(ListFoodEntriesQuerySchema, 'query'), async (req, res, next) => {
  try {
    const q = req.query as unknown as ReturnType<typeof ListFoodEntriesQuerySchema.parse>;
    const items = await listFoodEntries({
      user_id: req.user!.id,
      ...(q.date ? { date: q.date } : {}),
      ...(q.from ? { from: new Date(q.from) } : {}),
      ...(q.to ? { to: new Date(q.to) } : {}),
      ...(q.venue_id ? { venue_id: q.venue_id } : {}),
      limit: q.limit,
    });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

foodRouter.delete('/:id', validate(FoodEntryIdParam, 'params'), async (req, res, next) => {
  try {
    const { id } = req.params as unknown as { id: string };
    const ok = await deleteFoodEntry({ id, user_id: req.user!.id });
    if (!ok) throw new HttpError(404, 'not_found', 'Entry not found');
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

foodRouter.get('/summary', async (req, res, next) => {
  try {
    const fromQ = req.query['from'] as string | undefined;
    const toQ = req.query['to'] as string | undefined;
    const dateQ = req.query['date'] as string | undefined;
    // prefer from/to since thats timezone-correct, fall back to ?date= for legacy clients which gets interpreted as a UTC day, might not match the client's local day
    let from: Date;
    let to: Date;
    if (fromQ && toQ) {
      from = new Date(fromQ);
      to = new Date(toQ);
      if (isNaN(from.getTime()) || isNaN(to.getTime())) {
        throw new HttpError(400, 'invalid_range', 'from/to must be ISO timestamps');
      }
    } else if (dateQ && /^\d{4}-\d{2}-\d{2}$/.test(dateQ)) {
      from = new Date(`${dateQ}T00:00:00Z`);
      to = new Date(`${dateQ}T23:59:59.999Z`);
    } else {
      // default is the current UTC day
      const now = new Date();
      from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      to = new Date(from.getTime() + 24 * 3600 * 1000 - 1);
    }
    const summary = await getDailySummary({ user_id: req.user!.id, from, to });
    res.json(summary);
  } catch (err) {
    next(err);
  }
});
