import { createHash } from 'node:crypto';
import { Router } from 'express';
import { pool } from '../db.js';
import { env } from '../env.js';
import { HttpError } from '../middleware/errors.js';
import { validate } from '../middleware/validate.js';
import { hashPassword, verifyPassword } from './passwords.js';
import { logger } from '../logger.js';
import {
  createSession,
  createUserTx,
  findAnySessionByHash,
  findUserByEmail,
  findUserById,
  recordConsentsTx,
  revokeAllSessionsForUser,
  revokeSessionByHash,
  rotateSession,
} from './repo.js';
import { LoginSchema, RefreshSchema, RegisterSchema } from './schemas.js';
import { generateRefreshToken, hashRefreshToken, signAccessToken } from './tokens.js';

export const authRouter = Router();

function hashIp(ip: string | undefined): string | undefined {
  if (!ip) return undefined;
  return createHash('sha256').update(ip).digest('hex');
}

function refreshExpiry(): Date {
  return new Date(Date.now() + env.JWT_REFRESH_TTL_SECONDS * 1000);
}

async function issueTokens(user: { id: string; role: string }, ctx: { ip?: string; ua?: string }) {
  const access = await signAccessToken({ sub: user.id, role: user.role });
  const refresh = generateRefreshToken();
  await createSession({
    user_id: user.id,
    refresh_token_hash: refresh.hash,
    expires_at: refreshExpiry(),
    user_agent: ctx.ua,
    ip_hash: hashIp(ctx.ip),
  });
  return {
    access_token: access,
    access_token_expires_in: env.JWT_ACCESS_TTL_SECONDS,
    refresh_token: refresh.raw,
  };
}

authRouter.post('/register', validate(RegisterSchema), async (req, res, next) => {
  try {
    const body = req.body as ReturnType<typeof RegisterSchema.parse>;
    const existing = await findUserByEmail(body.email);
    if (existing) throw new HttpError(409, 'email_in_use', 'Email already registered');

    const password_hash = await hashPassword(body.password);

    const client = await pool.connect();
    let userId: string;
    try {
      await client.query('BEGIN');
      const user = await createUserTx(client, {
        email: body.email,
        password_hash,
      });
      await recordConsentsTx(client, {
        user_id: user.id,
        consents: body.consents,
        ip_hash: hashIp(req.ip),
        user_agent: req.get('user-agent') ?? undefined,
      });
      await client.query('COMMIT');
      userId = user.id;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    const user = await findUserById(userId);
    if (!user) throw new HttpError(500, 'user_not_found_after_create', 'Internal error');
    const tokens = await issueTokens(user, { ip: req.ip, ua: req.get('user-agent') ?? undefined });
    res.status(201).json({ user: { id: user.id, email: user.email, role: user.role }, ...tokens });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', validate(LoginSchema), async (req, res, next) => {
  try {
    const body = req.body as ReturnType<typeof LoginSchema.parse>;
    const user = await findUserByEmail(body.email);
    // constant-ish time so always hash a dummy if the user is missing
    const ok = user
      ? await verifyPassword(body.password, user.password_hash)
      : (await verifyPassword(body.password, '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinv'), false);
    if (!user || !ok) throw new HttpError(401, 'invalid_credentials', 'Invalid email or password');
    const tokens = await issueTokens(user, { ip: req.ip, ua: req.get('user-agent') ?? undefined });
    res.json({ user: { id: user.id, email: user.email, role: user.role }, ...tokens });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', validate(RefreshSchema), async (req, res, next) => {
  try {
    const body = req.body as ReturnType<typeof RefreshSchema.parse>;
    const hash = hashRefreshToken(body.refresh_token);
    const session = await findAnySessionByHash(hash);
    if (!session) throw new HttpError(401, 'invalid_refresh_token', 'Refresh token invalid or expired');

    // reuse detection: a refresh token is single-use (rotation revokes it)
    // if a revoked token is presented again it was either replayed by the legitimate client after rotation or stolen
    // either way we cant trust the family so we revoke every session for the user and force re-authentication
    if (session.revoked_at !== null) {
      const revoked = await revokeAllSessionsForUser(session.user_id);
      logger.warn(
        { userId: session.user_id, revoked },
        'refresh token reuse detected — revoked all sessions',
      );
      throw new HttpError(401, 'token_reuse_detected', 'Session revoked; please sign in again');
    }
    if (session.expires_at <= new Date()) {
      throw new HttpError(401, 'invalid_refresh_token', 'Refresh token invalid or expired');
    }

    const user = await findUserById(session.user_id);
    if (!user) throw new HttpError(401, 'user_not_found', 'User no longer exists');

    const next_refresh = generateRefreshToken();
    await rotateSession({
      old_session_id: session.id,
      new_refresh_token_hash: next_refresh.hash,
      user_id: user.id,
      expires_at: refreshExpiry(),
      user_agent: req.get('user-agent') ?? undefined,
      ip_hash: hashIp(req.ip),
    });
    const access = await signAccessToken({ sub: user.id, role: user.role });
    res.json({
      access_token: access,
      access_token_expires_in: env.JWT_ACCESS_TTL_SECONDS,
      refresh_token: next_refresh.raw,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', validate(RefreshSchema), async (req, res, next) => {
  try {
    const body = req.body as ReturnType<typeof RefreshSchema.parse>;
    await revokeSessionByHash(hashRefreshToken(body.refresh_token));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
