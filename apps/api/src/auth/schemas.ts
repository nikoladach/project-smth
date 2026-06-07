import { z } from 'zod';

export const RegisterSchema = z
  .object({
    email: z.string().email().max(254),
    password: z.string().min(10).max(200),
    consents: z
      .array(
        z.object({
          kind: z.enum(['gdpr', 'health_data', 'location_bg', 'share']),
          version: z.string().min(1).max(32),
        }),
      )
      .min(1),
  })
  .strict();

export const LoginSchema = z
  .object({
    email: z.string().email().max(254),
    password: z.string().min(1).max(200),
  })
  .strict();

export const RefreshSchema = z
  .object({
    refresh_token: z.string().min(1),
  })
  .strict();
