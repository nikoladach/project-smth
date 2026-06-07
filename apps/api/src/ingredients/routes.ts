import { Router } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { searchIngredients } from './repo.js';
import { SearchIngredientsQuery } from './schemas.js';

export const ingredientsRouter = Router();
ingredientsRouter.use(requireAuth);

ingredientsRouter.get('/', validate(SearchIngredientsQuery, 'query'), async (req, res, next) => {
  try {
    const q = req.query as unknown as ReturnType<typeof SearchIngredientsQuery.parse>;
    const items = await searchIngredients(q.q ?? '', q.limit);
    res.json({ items });
  } catch (err) {
    next(err);
  }
});
