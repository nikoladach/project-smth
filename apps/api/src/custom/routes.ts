import { Router } from 'express';
import { HttpError } from '../middleware/errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import {
  createCustomAllergen,
  createCustomCondition,
  deleteCustomAllergen,
  deleteCustomCondition,
  listCustomAllergensForUser,
  listCustomConditionsForUser,
  updateCustomAllergen,
  updateCustomCondition,
} from './repo.js';
import {
  CreateCustomAllergenSchema,
  CreateCustomConditionSchema,
  IdParam,
  UpdateCustomAllergenSchema,
  UpdateCustomConditionSchema,
} from './schemas.js';

export const customConditionsRouter = Router();
customConditionsRouter.use(requireAuth);

customConditionsRouter.get('/', async (req, res, next) => {
  try {
    const items = await listCustomConditionsForUser(req.user!.id);
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

customConditionsRouter.post('/', validate(CreateCustomConditionSchema), async (req, res, next) => {
  try {
    const body = req.body as ReturnType<typeof CreateCustomConditionSchema.parse>;
    const item = await createCustomCondition({
      created_by: req.user!.id,
      name: body.name,
      ...(body.notes !== undefined ? { notes: body.notes } : {}),
      limits: body.limits,
      banned_ingredients: body.banned_ingredients,
      banned_allergen_aliases: body.banned_allergen_aliases,
      banned_cooking_methods: body.banned_cooking_methods,
      banned_cooking_media: body.banned_cooking_media,
    });
    res.status(201).json(item);
  } catch (err) {
    next(err);
  }
});

customConditionsRouter.put(
  '/:id',
  validate(IdParam, 'params'),
  validate(UpdateCustomConditionSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const patch = req.body as ReturnType<typeof UpdateCustomConditionSchema.parse>;
      const item = await updateCustomCondition(id, req.user!.id, patch);
      if (!item)
        throw new HttpError(
          404,
          'not_found_or_locked',
          'Custom condition not found or already reviewed',
        );
      res.json(item);
    } catch (err) {
      next(err);
    }
  },
);

customConditionsRouter.delete('/:id', validate(IdParam, 'params'), async (req, res, next) => {
  try {
    const { id } = req.params as unknown as { id: string };
    const ok = await deleteCustomCondition(id, req.user!.id);
    if (!ok) throw new HttpError(404, 'not_found', 'Custom condition not found');
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export const customAllergensRouter = Router();
customAllergensRouter.use(requireAuth);

customAllergensRouter.get('/', async (req, res, next) => {
  try {
    const items = await listCustomAllergensForUser(req.user!.id);
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

customAllergensRouter.post('/', validate(CreateCustomAllergenSchema), async (req, res, next) => {
  try {
    const body = req.body as ReturnType<typeof CreateCustomAllergenSchema.parse>;
    const item = await createCustomAllergen({
      created_by: req.user!.id,
      name: body.name,
      ...(body.notes !== undefined ? { notes: body.notes } : {}),
    });
    res.status(201).json(item);
  } catch (err) {
    next(err);
  }
});

customAllergensRouter.put(
  '/:id',
  validate(IdParam, 'params'),
  validate(UpdateCustomAllergenSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const patch = req.body as ReturnType<typeof UpdateCustomAllergenSchema.parse>;
      const item = await updateCustomAllergen(id, req.user!.id, patch);
      if (!item)
        throw new HttpError(
          404,
          'not_found_or_locked',
          'Custom allergen not found or already reviewed',
        );
      res.json(item);
    } catch (err) {
      next(err);
    }
  },
);

customAllergensRouter.delete('/:id', validate(IdParam, 'params'), async (req, res, next) => {
  try {
    const { id } = req.params as unknown as { id: string };
    const ok = await deleteCustomAllergen(id, req.user!.id);
    if (!ok) throw new HttpError(404, 'not_found', 'Custom allergen not found');
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
