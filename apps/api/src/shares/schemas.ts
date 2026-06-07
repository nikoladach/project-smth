import { z } from 'zod';

export const ShareScopeSchema = z.enum(['location', 'check_ins', 'alerts', 'manage_diet']);

export const CreateShareSchema = z
  .object({
    sharee_email: z.string().email().max(254),
    scopes: z.array(ShareScopeSchema).min(1),
    expires_at: z.string().datetime().optional(),
  })
  .strict();

export const ShareIdParam = z.object({ id: z.string().uuid() }).strict();
