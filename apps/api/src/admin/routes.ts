import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { hashPassword } from '../auth/passwords.js';
import {
  adminUpdateUser,
  createUserTx,
  findUserByEmail,
  findUserById,
  hardDeleteUser,
  listAllUsers,
} from '../auth/repo.js';
import {
  CreateCustomAllergenSchema,
  CreateCustomConditionSchema,
  IdParam,
} from '../custom/schemas.js';
import {
  adminUpdateCustomAllergen,
  adminUpdateCustomCondition,
  listCustomAllergensByStatus,
  listCustomConditionsByStatus,
  reviewCustomAllergen,
  reviewCustomCondition,
} from '../custom/repo.js';
import { HttpError } from '../middleware/errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import { listAllVenues } from '../venues/repo.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('admin'));

// users

adminRouter.get('/users', async (_req, res, next) => {
  try {
    const items = await listAllUsers();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

const CreateRestaurantSchema = z
  .object({
    email: z.string().email().max(254),
    password: z.string().min(8).max(200),
  })
  .strict();

// admin-created accounts are ALWAYS role 'restaurant'
// the role is forced server-side so this endpoint can never mint another admin
adminRouter.post('/users', validate(CreateRestaurantSchema), async (req, res, next) => {
  try {
    const body = req.body as ReturnType<typeof CreateRestaurantSchema.parse>;
    const email = body.email.toLowerCase();
    const existing = await findUserByEmail(email);
    if (existing) throw new HttpError(409, 'email_in_use', 'Email already registered');
    const password_hash = await hashPassword(body.password);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const user = await createUserTx(client, {
        email,
        password_hash,
        role: 'restaurant',
      });
      await client.query('COMMIT');
      res.status(201).json({ id: user.id, email: user.email, role: user.role });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    next(err);
  }
});

const UpdateUserSchema = z
  .object({
    role: z.enum(['individual', 'restaurant', 'caregiver']).optional(),
    email: z.string().email().max(254).optional(),
    password: z.string().min(8).max(200).optional(),
  })
  .strict()
  .refine((b) => b.role !== undefined || b.email !== undefined || b.password !== undefined, {
    message: 'no_changes',
  });

// edit a user's role / email / password, cant target an admin account
adminRouter.patch(
  '/users/:id',
  validate(IdParam, 'params'),
  validate(UpdateUserSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const body = req.body as ReturnType<typeof UpdateUserSchema.parse>;
      const target = await findUserById(id);
      if (!target) throw new HttpError(404, 'not_found', 'User not found');
      if (target.role === 'admin') {
        throw new HttpError(400, 'cannot_modify_admin', 'The admin account cannot be modified here');
      }
      const patch: { role?: string; email?: string; password_hash?: string } = {};
      if (body.role !== undefined) patch.role = body.role;
      if (body.email !== undefined) {
        const email = body.email.toLowerCase();
        const clash = await findUserByEmail(email);
        if (clash && clash.id !== id) throw new HttpError(409, 'email_in_use', 'Email already in use');
        patch.email = email;
      }
      if (body.password !== undefined) patch.password_hash = await hashPassword(body.password);
      const updated = await adminUpdateUser(id, patch);
      if (!updated) throw new HttpError(400, 'no_changes', 'Nothing to update');
      res.json(updated);
    } catch (err) {
      next(err);
    }
  },
);

// permanently delete a user, cant delete yourself or an admin
adminRouter.delete('/users/:id', validate(IdParam, 'params'), async (req, res, next) => {
  try {
    const { id } = req.params as unknown as { id: string };
    if (id === req.user!.id) {
      throw new HttpError(400, 'cannot_delete_self', 'You cannot delete your own account here');
    }
    const target = await findUserById(id);
    if (!target) throw new HttpError(404, 'not_found', 'User not found');
    if (target.role === 'admin') {
      throw new HttpError(400, 'cannot_delete_admin', 'The admin account cannot be deleted');
    }
    await hardDeleteUser(id);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// venues

adminRouter.get('/venues', async (_req, res, next) => {
  try {
    const venues = await listAllVenues();
    res.json({ venues });
  } catch (err) {
    next(err);
  }
});

// custom condition / allergen review

const StatusQuery = z.enum(['pending', 'approved', 'rejected']);

function parseStatus(raw: unknown): 'pending' | 'approved' | 'rejected' {
  const r = StatusQuery.safeParse(raw);
  return r.success ? r.data : 'pending';
}

adminRouter.get('/custom-conditions', async (req, res, next) => {
  try {
    const items = await listCustomConditionsByStatus(parseStatus(req.query['status']));
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/custom-allergens', async (req, res, next) => {
  try {
    const items = await listCustomAllergensByStatus(parseStatus(req.query['status']));
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

const ReviewBody = z.object({ review_notes: z.string().max(2000).optional() }).strict();
const UpdateConditionSchema = CreateCustomConditionSchema.partial();
const UpdateAllergenSchema = CreateCustomAllergenSchema.partial();

adminRouter.put(
  '/custom-conditions/:id',
  validate(IdParam, 'params'),
  validate(UpdateConditionSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const patch = req.body as ReturnType<typeof UpdateConditionSchema.parse>;
      const item = await adminUpdateCustomCondition(id, patch);
      if (!item) throw new HttpError(404, 'not_found', 'Custom condition not found');
      res.json(item);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.put(
  '/custom-allergens/:id',
  validate(IdParam, 'params'),
  validate(UpdateAllergenSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const patch = req.body as ReturnType<typeof UpdateAllergenSchema.parse>;
      const item = await adminUpdateCustomAllergen(id, patch);
      if (!item) throw new HttpError(404, 'not_found', 'Custom allergen not found');
      res.json(item);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.post(
  '/custom-conditions/:id/approve',
  validate(IdParam, 'params'),
  validate(ReviewBody),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const body = req.body as ReturnType<typeof ReviewBody.parse>;
      const item = await reviewCustomCondition(id, {
        status: 'approved',
        reviewed_by: req.user!.id,
        ...(body.review_notes !== undefined ? { review_notes: body.review_notes } : {}),
      });
      if (!item) throw new HttpError(404, 'not_found', 'Custom condition not found');
      res.json(item);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.post(
  '/custom-conditions/:id/reject',
  validate(IdParam, 'params'),
  validate(ReviewBody),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const body = req.body as ReturnType<typeof ReviewBody.parse>;
      const item = await reviewCustomCondition(id, {
        status: 'rejected',
        reviewed_by: req.user!.id,
        ...(body.review_notes !== undefined ? { review_notes: body.review_notes } : {}),
      });
      if (!item) throw new HttpError(404, 'not_found', 'Custom condition not found');
      res.json(item);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.post(
  '/custom-allergens/:id/approve',
  validate(IdParam, 'params'),
  validate(ReviewBody),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const body = req.body as ReturnType<typeof ReviewBody.parse>;
      const item = await reviewCustomAllergen(id, {
        status: 'approved',
        reviewed_by: req.user!.id,
        ...(body.review_notes !== undefined ? { review_notes: body.review_notes } : {}),
      });
      if (!item) throw new HttpError(404, 'not_found', 'Custom allergen not found');
      res.json(item);
    } catch (err) {
      next(err);
    }
  },
);

adminRouter.post(
  '/custom-allergens/:id/reject',
  validate(IdParam, 'params'),
  validate(ReviewBody),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const body = req.body as ReturnType<typeof ReviewBody.parse>;
      const item = await reviewCustomAllergen(id, {
        status: 'rejected',
        reviewed_by: req.user!.id,
        ...(body.review_notes !== undefined ? { review_notes: body.review_notes } : {}),
      });
      if (!item) throw new HttpError(404, 'not_found', 'Custom allergen not found');
      res.json(item);
    } catch (err) {
      next(err);
    }
  },
);
