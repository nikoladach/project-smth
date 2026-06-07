import { AllergenSchema } from '@app/shared';
import { z } from 'zod';

export const BboxQuerySchema = z
  .object({
    // comma-separated "south,west,north,east"
    bbox: z.string().regex(/^-?\d+(\.\d+)?(,-?\d+(\.\d+)?){3}$/),
  })
  .strict()
  .transform(({ bbox }) => {
    const [south, west, north, east] = bbox.split(',').map(Number) as [number, number, number, number];
    return { south, west, north, east };
  })
  .refine(
    (b) =>
      b.south >= -90 &&
      b.north <= 90 &&
      b.west >= -180 &&
      b.east <= 180 &&
      b.south < b.north &&
      b.west < b.east,
    { message: 'invalid_bbox' },
  )
  .refine((b) => b.north - b.south <= 0.5 && b.east - b.west <= 0.5, {
    message: 'bbox_too_large',
  });

export const VenueIdParam = z.object({ id: z.string().uuid() }).strict();

export const VenueKindSchema = z.enum(['taverna', 'restaurant', 'fast_food', 'cafe', 'bar', 'pub']);

export const CreateVenueSchema = z
  .object({
    // name is optional at creation so an admin can stub a venue and fill it in later via PUT
    // a placeholder gets stored when its omitted
    name: z.string().min(1).max(200).optional(),
    kind: VenueKindSchema,
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    address: z.string().max(500).optional(),
    phone: z.string().max(50).optional(),
    website: z.string().url().max(500).optional(),
    // admin-only, assign the new venue to a restaurant account (its owner)
    // defaults to the creating admin when omitted
    owner_email: z.string().email().max(254).optional(),
  })
  .strict();

// all fields optional, used to fill in or correct a venue after creation
export const UpdateVenueSchema = z
  .object({
    name: z.string().min(1).max(200).optional(),
    kind: VenueKindSchema.optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    address: z.string().max(500).optional(),
    phone: z.string().max(50).optional(),
    website: z.string().url().max(500).optional(),
    // admin-only, reassign the venue to a restaurant account by email
    owner_email: z.string().email().max(254).optional(),
  })
  .strict();

const MenuItemFieldsSchema = z
  .object({
    name_en: z.string().min(1).max(200),
    ingredients: z.array(z.string().min(1).max(100)).max(50).default([]),
    allergens: z.array(AllergenSchema).default([]),
    allergens_declared: z.boolean(),
    // RAW per-portion macros, the engine adds the cooking adjustment on top
    carbs_g: z.number().nonnegative().max(1000).optional(),
    sodium_mg: z.number().nonnegative().max(20000).optional(),
    kcal: z.number().nonnegative().max(10000).optional(),
    sugar_g: z.number().nonnegative().max(500).optional(),
    fat_g: z.number().nonnegative().max(500).optional(),
    sat_fat_g: z.number().nonnegative().max(200).optional(),
    protein_g: z.number().nonnegative().max(500).optional(),
    cooking_method: z
      .enum(['raw', 'boiled', 'steamed', 'baked', 'grilled', 'pan_fried', 'deep_fried', 'roasted'])
      .optional(),
    cooking_medium: z
      .enum(['none', 'olive_oil', 'sunflower_oil', 'butter', 'lard'])
      .optional(),
    image_url: z.string().url().max(500).optional(),
  })
  .strict();

export const CreateMenuItemSchema = MenuItemFieldsSchema;

export const UpdateMenuItemSchema = MenuItemFieldsSchema.partial();
