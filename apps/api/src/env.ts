import 'dotenv/config';
import { z } from 'zod';

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
    DATABASE_URL: z.string().url(),
    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_REFRESH_SECRET: z.string().min(32),
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    JWT_REFRESH_TTL_SECONDS: z.coerce.number().int().positive().default(60 * 60 * 24 * 30),
    // global limiter (all routes)
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
    // stricter limiter for unauthenticated auth endpoints (brute-force defence)
    AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60_000),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
    // comma-separated origin allowlist for CORS, empty => same-origin only in production, permissive in dev (Expo/Metro on a LAN IP)
    CORS_ALLOWED_ORIGINS: z.string().optional(),
    // force HTTPS + HSTS when behind a TLS-terminating proxy (production)
    FORCE_HTTPS: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => v === 'true'),
    // master key-encryption-key (KEK) for envelope field encryption, 32 bytes base64, required in production
    // a fixed dev key is used otherwise
    DATA_ENCRYPTION_KEY: z.string().optional(),
  })
  .refine((e) => e.JWT_ACCESS_SECRET !== e.JWT_REFRESH_SECRET, {
    message: 'JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different',
    path: ['JWT_REFRESH_SECRET'],
  })
  .refine((e) => e.NODE_ENV !== 'production' || !!e.DATA_ENCRYPTION_KEY, {
    message: 'DATA_ENCRYPTION_KEY is required in production',
    path: ['DATA_ENCRYPTION_KEY'],
  })
  .refine((e) => e.NODE_ENV !== 'production' || !!e.CORS_ALLOWED_ORIGINS, {
    message: 'CORS_ALLOWED_ORIGINS must be set in production',
    path: ['CORS_ALLOWED_ORIGINS'],
  });

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  // eslint-disable-next-line no-console
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

// parsed CORS allowlist (trimmed, empty entries removed)
export const corsAllowedOrigins: string[] = (env.CORS_ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
