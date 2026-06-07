import { z } from 'zod';

export const SearchIngredientsQuery = z
  .object({
    q: z.string().max(100).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
