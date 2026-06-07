import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { corsAllowedOrigins, env } from './env.js';
import { HttpError } from './middleware/errors.js';
import { logger } from './logger.js';
import { adminRouter } from './admin/routes.js';
import { authRouter } from './auth/routes.js';
import { checkInsRouter } from './checkins/routes.js';
import { customAllergensRouter, customConditionsRouter } from './custom/routes.js';
import { foodRouter } from './food/routes.js';
import { geocodeRouter } from './geocode/routes.js';
import { ingredientsRouter } from './ingredients/routes.js';
import { meLocationRouter } from './me/location.js';
import { meRouter } from './me/routes.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { pushTokensRouter } from './push/routes.js';
import { healthRouter } from './routes/health.js';
import { sharesRouter } from './shares/routes.js';
import { menuItemsRouter, venuesRouter } from './venues/routes.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // reject plaintext HTTP when running behind a TLS-terminating proxy, trust proxy makes req.secure reflect the X-Forwarded-Proto header
  if (env.FORCE_HTTPS) {
    app.use((req, _res, next) => {
      if (req.secure) return next();
      next(new HttpError(403, 'https_required', 'HTTPS is required'));
    });
  }

  app.use(
    helmet({
      // HSTS only matters over TLS, advertise it for a year incl. subdomains
      hsts: { maxAge: 31_536_000, includeSubDomains: true, preload: true },
      // this is a JSON API not an HTML app so lock down framing/embedding
      crossOriginResourcePolicy: { policy: 'same-site' },
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );

  // CORS: in production we require an explicit allowlist (enforced at boot), in dev we stay permissive for Expo/Metro on a LAN IP
  // requests with no Origin (native mobile app, server-to-server) are always allowed
  app.use(
    cors({
      credentials: true,
      origin(origin, cb) {
        if (!origin) return cb(null, true);
        if (corsAllowedOrigins.length === 0) {
          return cb(null, env.NODE_ENV !== 'production');
        }
        cb(null, corsAllowedOrigins.includes(origin));
      },
    }),
  );
  app.use(express.json({ limit: '256kb' }));
  // pino-http@9 ships types built against an older pino minor (msgPrefix/onChild drift);
  // the runtime logger is compatible, so bridge the cosmetic type mismatch.
  app.use(pinoHttp({ logger: logger as never }));

  // never let caches or proxies retain protected health information
  app.use((req, res, next) => {
    if (req.path.startsWith('/v1')) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');
    }
    next();
  });

  const skipInTest = () => env.NODE_ENV === 'test';
  // global limiter (all routes)
  app.use(
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX,
      standardHeaders: true,
      legacyHeaders: false,
      skip: skipInTest,
    }),
  );
  // stricter limiter for the unauthenticated auth surface (brute force / cred stuffing), only failed attempts should be cheap to make in bulk and they arent here
  const authLimiter = rateLimit({
    windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
    max: env.AUTH_RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    skip: skipInTest,
  });

  app.use('/', healthRouter);
  app.use('/v1/auth', authLimiter, authRouter);
  app.use('/v1/me', meRouter);
  app.use('/v1/venues', venuesRouter);
  app.use('/v1/menu-items', menuItemsRouter);
  app.use('/v1/check-ins', checkInsRouter);
  app.use('/v1/food-entries', foodRouter);
  app.use('/v1/shares', sharesRouter);
  app.use('/v1/me/push-tokens', pushTokensRouter);
  app.use('/v1/me/location', meLocationRouter);
  app.use('/v1/custom-conditions', customConditionsRouter);
  app.use('/v1/custom-allergens', customAllergensRouter);
  app.use('/v1/admin', adminRouter);
  app.use('/v1/ingredients', ingredientsRouter);
  app.use('/v1/geocode', geocodeRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
