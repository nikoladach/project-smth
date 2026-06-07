import type { NextFunction, Request, Response } from 'express';
import { findUserById, type UserRow } from '../auth/repo.js';
import { verifyAccessToken } from '../auth/tokens.js';
import { HttpError } from './errors.js';

declare module 'express-serve-static-core' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface Request {
    user?: UserRow;
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.get('authorization');
    if (!header?.startsWith('Bearer ')) {
      throw new HttpError(401, 'missing_token', 'Missing bearer token');
    }
    const token = header.slice('Bearer '.length).trim();
    let payload;
    try {
      payload = await verifyAccessToken(token);
    } catch {
      throw new HttpError(401, 'invalid_token', 'Invalid or expired access token');
    }
    const user = await findUserById(payload.sub);
    if (!user) throw new HttpError(401, 'user_not_found', 'User no longer exists');
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}
