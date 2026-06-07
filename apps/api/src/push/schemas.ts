import { z } from 'zod';

export const RegisterPushTokenSchema = z
  .object({
    expo_token: z.string().min(20).max(200),
    platform: z.enum(['ios', 'android', 'web']),
  })
  .strict();

export const PushTokenParam = z.object({ token: z.string().min(1) }).strict();
