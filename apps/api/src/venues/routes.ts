import { Router } from 'express';
import { z } from 'zod';
import { findUserByEmail } from '../auth/repo.js';
import { HttpError } from '../middleware/errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import {
  createMenuItem,
  createUserVenue,
  getMenuItemOwner,
  getVenueById,
  getVenueOwner,
  listMenuItems,
  listVenuesBySubmitter,
  listVenuesInBbox,
  updateMenuItem,
  updateVenue,
} from './repo.js';
import {
  BboxQuerySchema,
  CreateMenuItemSchema,
  CreateVenueSchema,
  UpdateMenuItemSchema,
  UpdateVenueSchema,
  VenueIdParam,
} from './schemas.js';

export const venuesRouter = Router();

// all venue routes need auth, same as the rest of /v1
venuesRouter.use(requireAuth);

venuesRouter.get('/', validate(BboxQuerySchema, 'query'), async (req, res, next) => {
  try {
    const bbox = req.query as unknown as ReturnType<typeof BboxQuerySchema.parse>;
    // the catalogue is curated, so every venue is one an admin or restaurant submitted
    const venues = await listVenuesInBbox(bbox);
    res.json({ venues });
  } catch (err) {
    next(err);
  }
});

// creating venues is admin-only, an admin can hand the venue to a restaurant account via owner_email
// otherwise the admin owns it
venuesRouter.post('/', requireRole('admin'), validate(CreateVenueSchema), async (req, res, next) => {
  try {
    const { owner_email, ...fields } = req.body as ReturnType<typeof CreateVenueSchema.parse>;
    let submitted_by = req.user!.id;
    if (owner_email) {
      const owner = await findUserByEmail(owner_email.toLowerCase());
      if (!owner) throw new HttpError(400, 'owner_not_found', 'No account with that email');
      if (owner.role !== 'restaurant') {
        throw new HttpError(400, 'owner_not_restaurant', 'That account is not a restaurant account');
      }
      submitted_by = owner.id;
    }
    const venue = await createUserVenue({
      ...fields,
      name: fields.name ?? 'Untitled venue',
      submitted_by,
    });
    res.status(201).json(venue);
  } catch (err) {
    next(err);
  }
});

// edit a venue, like filling in the name later or fixing details, owner or admin only
venuesRouter.put(
  '/:id',
  validate(VenueIdParam, 'params'),
  validate(UpdateVenueSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const owner = await getVenueOwner(id);
      if (!owner) throw new HttpError(404, 'not_found', 'Venue not found');
      if (owner.submitted_by !== req.user!.id && req.user!.role !== 'admin') {
        throw new HttpError(403, 'forbidden', 'You can only edit your own venue');
      }
      const { owner_email, ...patch } = req.body as ReturnType<typeof UpdateVenueSchema.parse>;
      // only an admin can reassign ownership
      const args: typeof patch & { submitted_by?: string } = patch;
      if (owner_email && req.user!.role === 'admin') {
        const newOwner = await findUserByEmail(owner_email.toLowerCase());
        if (!newOwner) throw new HttpError(400, 'owner_not_found', 'No account with that email');
        if (newOwner.role !== 'restaurant') {
          throw new HttpError(400, 'owner_not_restaurant', 'That account is not a restaurant account');
        }
        args.submitted_by = newOwner.id;
      }
      const venue = await updateVenue(id, args);
      res.json(venue);
    } catch (err) {
      next(err);
    }
  },
);

// a restaurant account's own venues, declared before `/:id` so "mine" doesnt get parsed as a venue id
venuesRouter.get('/mine', async (req, res, next) => {
  try {
    const venues = await listVenuesBySubmitter(req.user!.id);
    res.json({ venues });
  } catch (err) {
    next(err);
  }
});

venuesRouter.get('/:id', validate(VenueIdParam, 'params'), async (req, res, next) => {
  try {
    const { id } = req.params as unknown as { id: string };
    const venue = await getVenueById(id);
    if (!venue) throw new HttpError(404, 'not_found', 'Venue not found');
    res.json(venue);
  } catch (err) {
    next(err);
  }
});

venuesRouter.get('/:id/menu', validate(VenueIdParam, 'params'), async (req, res, next) => {
  try {
    const { id } = req.params as unknown as { id: string };
    const venue = await getVenueById(id);
    if (!venue) throw new HttpError(404, 'not_found', 'Venue not found');
    const items = await listMenuItems(id);
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

venuesRouter.post(
  '/:id/menu',
  validate(VenueIdParam, 'params'),
  validate(CreateMenuItemSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const venue = await getVenueById(id);
      if (!venue) throw new HttpError(404, 'not_found', 'Venue not found');
      // only the venue's owner or an admin can add food to it
      const owner = await getVenueOwner(id);
      if (owner?.submitted_by !== req.user!.id && req.user!.role !== 'admin') {
        throw new HttpError(403, 'forbidden', 'You can only add items to your own venue');
      }
      const body = req.body as ReturnType<typeof CreateMenuItemSchema.parse>;
      const item = await createMenuItem({
        venue_id: id,
        name_en: body.name_en,
        ingredients: body.ingredients,
        allergens: body.allergens,
        allergens_declared: body.allergens_declared,
        carbs_g: body.carbs_g,
        sodium_mg: body.sodium_mg,
        kcal: body.kcal,
        sugar_g: body.sugar_g,
        fat_g: body.fat_g,
        sat_fat_g: body.sat_fat_g,
        protein_g: body.protein_g,
        cooking_method: body.cooking_method,
        cooking_medium: body.cooking_medium,
        image_url: body.image_url,
        confidence: 'user_submitted',
        submitted_by: req.user!.id,
      });
      res.status(201).json(item);
    } catch (err) {
      next(err);
    }
  },
);

export const menuItemsRouter = Router();
menuItemsRouter.use(requireAuth);

menuItemsRouter.put(
  '/:id',
  validate(z.object({ id: z.string().uuid() }).strict(), 'params'),
  validate(UpdateMenuItemSchema),
  async (req, res, next) => {
    try {
      const { id } = req.params as unknown as { id: string };
      const owner = await getMenuItemOwner(id);
      if (!owner) throw new HttpError(404, 'not_found', 'Menu item not found');
      const user = req.user!;
      // only the owner of the item's venue or an admin can edit it
      if (owner.venue_owner !== user.id && user.role !== 'admin') {
        throw new HttpError(403, 'forbidden', 'You cannot edit this item');
      }
      const patch = req.body as ReturnType<typeof UpdateMenuItemSchema.parse>;
      const updated = await updateMenuItem(id, patch);
      if (!updated) throw new HttpError(400, 'no_changes', 'No fields to update');
      res.json(updated);
    } catch (err) {
      next(err);
    }
  },
);

