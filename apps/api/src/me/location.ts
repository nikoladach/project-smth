import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';

export const meLocationRouter = Router();
meLocationRouter.use(requireAuth);

const LocationSchema = z
  .object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    accuracy_m: z.number().nonnegative().max(10000).optional(),
    recorded_at: z.string().datetime().optional(),
  })
  .strict();

meLocationRouter.post('/', validate(LocationSchema), async (req, res, next) => {
  try {
    const body = req.body as ReturnType<typeof LocationSchema.parse>;
    await pool.query(
      `INSERT INTO current_locations (user_id, geom, accuracy_m, recorded_at)
       VALUES ($1, ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography, $4, COALESCE($5, now()))
       ON CONFLICT (user_id) DO UPDATE
         SET geom = EXCLUDED.geom,
             accuracy_m = EXCLUDED.accuracy_m,
             recorded_at = EXCLUDED.recorded_at,
             updated_at = now()`,
      [req.user!.id, body.lng, body.lat, body.accuracy_m ?? null, body.recorded_at ?? null],
    );
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
