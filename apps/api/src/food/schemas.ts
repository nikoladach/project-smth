import { AllergenSchema } from '@app/shared';
import { z } from 'zod';

export const MealSchema = z.enum(['breakfast', 'lunch', 'dinner', 'snack']);

export const CreateFoodEntrySchema = z
  .object({
    consumed_at: z.string().datetime().optional(),
    meal: MealSchema,
    servings: z.number().positive().max(20).default(1),
    menu_item_id: z.string().uuid().optional(),
    venue_id: z.string().uuid().optional(),
    name: z.string().min(1).max(200),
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
    allergens: z.array(AllergenSchema).default([]),
    image_url: z.string().url().max(500).optional(),
  })
  .strict();

export const FoodEntryIdParam = z.object({ id: z.string().uuid() }).strict();

export const ListFoodEntriesQuerySchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    venue_id: z.string().uuid().optional(),
    limit: z.coerce.number().int().min(1).max(500).default(100),
  })
  .strict();
