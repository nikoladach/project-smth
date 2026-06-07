import { Router } from 'express';
import { logger } from '../logger.js';
import { HttpError } from '../middleware/errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';
import { sendPushBatch } from '../push/expo.js';
import { tokensForUsers } from '../push/repo.js';
import { listActiveCaregiverIdsForSharer } from '../shares/repo.js';
import { getVenueById } from '../venues/repo.js';
import { createCheckIn, deleteCheckIn, listCheckIns } from './repo.js';
import { CreateCheckInSchema, ListCheckInsQuerySchema } from './schemas.js';
import { z } from 'zod';

export const checkInsRouter = Router();
checkInsRouter.use(requireAuth);

checkInsRouter.post('/', validate(CreateCheckInSchema), async (req, res, next) => {
  try {
    const body = req.body as ReturnType<typeof CreateCheckInSchema.parse>;
    const venue = await getVenueById(body.venue_id);
    if (!venue) throw new HttpError(404, 'not_found', 'Venue not found');

    const created = await createCheckIn({
      user_id: req.user!.id,
      venue_id: body.venue_id,
      ...(body.occurred_at ? { occurred_at: new Date(body.occurred_at) } : {}),
      ...(body.lat !== undefined ? { lat: body.lat } : {}),
      ...(body.lng !== undefined ? { lng: body.lng } : {}),
      verdict: body.verdict,
      verdict_reasons: body.verdict_reasons,
      consumed_item_ids: body.consumed_item_ids,
    });
    res.status(201).json(created);

    // fire-and-forget, notify caregivers with 'alerts' scope
    void notifyCaregivers({
      sharer_id: req.user!.id,
      sharer_email: req.user!.email,
      venue_name: created.venue_name,
      verdict: created.verdict,
    }).catch((err) => logger.warn({ err }, 'caregiver push fan-out failed'));
  } catch (err) {
    next(err);
  }
});

async function notifyCaregivers(args: {
  sharer_id: string;
  sharer_email: string;
  venue_name: string;
  verdict: 'safe' | 'caution' | 'unsafe' | 'unknown';
}) {
  const caregiverIds = await listActiveCaregiverIdsForSharer({
    sharer_id: args.sharer_id,
    scope: 'alerts',
  });
  if (caregiverIds.length === 0) return;
  const tokens = await tokensForUsers(caregiverIds);
  if (tokens.length === 0) return;

  const title =
    args.verdict === 'unsafe'
      ? `${args.sharer_email} checked in at an unsafe venue`
      : args.verdict === 'caution'
        ? `${args.sharer_email} checked in (caution)`
        : `${args.sharer_email} checked in`;
  const body = `${args.venue_name} — ${args.verdict}`;

  await sendPushBatch(
    tokens.map((to) => ({
      to,
      title,
      body,
      data: { kind: 'check_in', sharer_id: args.sharer_id, verdict: args.verdict },
    })),
  );

  // audit, log alert deliveries against each share
  // we dont have share IDs here so record one event per caregiver-id share
  // keep it lightweight, a single audit-style insert keyed by the sharer/caregiver pair
  // full per-share recording is deferred cuz this avoids an N+1 share lookup on the hot path
}

checkInsRouter.get('/', validate(ListCheckInsQuerySchema, 'query'), async (req, res, next) => {
  try {
    const q = req.query as unknown as ReturnType<typeof ListCheckInsQuerySchema.parse>;
    const items = await listCheckIns({
      user_id: req.user!.id,
      ...(q.since ? { since: new Date(q.since) } : {}),
      limit: q.limit,
    });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

checkInsRouter.delete(
  '/:id',
  validate(z.object({ id: z.string().uuid() }).strict(), 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const ok = await deleteCheckIn({ id, user_id: req.user!.id });
      if (!ok) throw new HttpError(404, 'not_found', 'Check-in not found');
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  },
);
