import { z } from 'zod';

export const VerdictLevelSchema = z.enum(['safe', 'caution', 'unsafe', 'unknown']);

export const CreateCheckInSchema = z
  .object({
    venue_id: z.string().uuid(),
    occurred_at: z.string().datetime().optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    verdict: VerdictLevelSchema,
    verdict_reasons: z.array(z.unknown()).max(50).default([]),
    consumed_item_ids: z.array(z.string().uuid()).max(50).default([]),
  })
  .strict();

export const ListCheckInsQuerySchema = z
  .object({
    since: z.string().datetime().optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .strict();
