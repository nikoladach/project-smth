import { z } from 'zod';

const CookingMethodSchema = z.enum([
  'raw',
  'boiled',
  'steamed',
  'baked',
  'grilled',
  'pan_fried',
  'deep_fried',
  'roasted',
]);
const CookingMediumSchema = z.enum(['none', 'olive_oil', 'sunflower_oil', 'butter', 'lard']);

const LimitsSchema = z
  .object({
    carbs_per_meal_g: z.number().nonnegative().max(1000).optional(),
    sodium_per_meal_mg: z.number().nonnegative().max(20000).optional(),
    kcal_per_meal: z.number().nonnegative().max(10000).optional(),
    sugar_per_meal_g: z.number().nonnegative().max(500).optional(),
    sat_fat_per_meal_g: z.number().nonnegative().max(200).optional(),
    carbs_per_day_g: z.number().nonnegative().max(2000).optional(),
    sodium_per_day_mg: z.number().nonnegative().max(50000).optional(),
    kcal_per_day: z.number().nonnegative().max(20000).optional(),
    sugar_per_day_g: z.number().nonnegative().max(1000).optional(),
    sat_fat_per_day_g: z.number().nonnegative().max(500).optional(),
    fat_per_day_g: z.number().nonnegative().max(1000).optional(),
    protein_per_day_g: z.number().nonnegative().max(1000).optional(),
  })
  .strict();

export const CreateCustomConditionSchema = z
  .object({
    name: z.string().min(1).max(200),
    notes: z.string().max(2000).optional(),
    limits: LimitsSchema.default({}),
    banned_ingredients: z.array(z.string().min(1).max(100)).max(200).default([]),
    banned_allergen_aliases: z.array(z.string().min(1).max(100)).max(50).default([]),
    banned_cooking_methods: z.array(CookingMethodSchema).default([]),
    banned_cooking_media: z.array(CookingMediumSchema).default([]),
  })
  .strict();

export const UpdateCustomConditionSchema = CreateCustomConditionSchema.partial();

export const CreateCustomAllergenSchema = z
  .object({
    name: z.string().min(1).max(100),
    notes: z.string().max(1000).optional(),
  })
  .strict();

export const UpdateCustomAllergenSchema = CreateCustomAllergenSchema.partial();

export const IdParam = z.object({ id: z.string().uuid() }).strict();
