import type { NextFunction, Request, Response } from 'express';
import { HttpError } from './errors.js';

// gate a route to one or more roles, MUST run after requireAuth (it reads req.user)
// admin is the single privileged account seeded out-of-band so no API path ever mints another one
export function requireRole(...roles: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const role = req.user?.role;
    if (!role || !roles.includes(role)) {
      next(new HttpError(403, 'forbidden', 'You do not have access to this resource'));
      return;
    }
    next();
  };
}
