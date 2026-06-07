import { z } from 'zod';
import { ALLERGENS } from './allergens.js';
import { CONDITIONS } from './conditions.js';
import { COOKING_MEDIA, COOKING_METHODS } from './cooking.js';

export const AllergenSchema = z.enum(ALLERGENS);
export const ConditionSchema = z.enum(CONDITIONS);
export const CookingMethodSchema = z.enum(COOKING_METHODS);
export const CookingMediumSchema = z.enum(COOKING_MEDIA);

// anthropometric / goal fields used to recommend daily targets (not engine inputs)
export const SexSchema = z.enum(['male', 'female']);
export const ActivityLevelSchema = z.enum([
  'sedentary',
  'light',
  'moderate',
  'active',
  'very_active',
]);
export const GoalSchema = z.enum(['lose_weight', 'gain_muscle', 'maintain']);

export const DietLimitsSchema = z
  .object({
    // per-meal caps, used by evaluateItem to flag individual dishes
    carbs_per_meal_g: z.number().nonnegative().max(1000).optional(),
    sodium_per_meal_mg: z.number().nonnegative().max(20000).optional(),
    kcal_per_meal: z.number().nonnegative().max(10000).optional(),
    sugar_per_meal_g: z.number().nonnegative().max(500).optional(),
    sat_fat_per_meal_g: z.number().nonnegative().max(200).optional(),
    // per-day caps, used by the daily food log to show progress against a goal
    carbs_per_day_g: z.number().nonnegative().max(2000).optional(),
    sodium_per_day_mg: z.number().nonnegative().max(50000).optional(),
    kcal_per_day: z.number().nonnegative().max(20000).optional(),
    sugar_per_day_g: z.number().nonnegative().max(1000).optional(),
    sat_fat_per_day_g: z.number().nonnegative().max(500).optional(),
    fat_per_day_g: z.number().nonnegative().max(1000).optional(),
    protein_per_day_g: z.number().nonnegative().max(1000).optional(),
  })
  .strict();

export const CustomConditionStatusSchema = z.enum(['pending', 'approved', 'rejected']);

export const CustomConditionSchema = z
  .object({
    id: z.string().uuid(),
    name: z.string().min(1).max(200),
    notes: z.string().optional(),
    limits: DietLimitsSchema.default({}),
    banned_ingredients: z.array(z.string().min(1).max(100)).max(200).default([]),
    banned_allergen_aliases: z.array(z.string().min(1).max(100)).max(50).default([]),
    banned_cooking_methods: z.array(CookingMethodSchema).default([]),
    banned_cooking_media: z.array(CookingMediumSchema).default([]),
    status: CustomConditionStatusSchema.default('pending'),
  })
  .strict();

export const CustomAllergenSchema = z
  .object({
    id: z.string().uuid(),
    name: z.string().min(1).max(100),
    notes: z.string().optional(),
    status: CustomConditionStatusSchema.default('pending'),
  })
  .strict();

export const DietProfileSchema = z
  .object({
    allergens: z.array(AllergenSchema).default([]),
    conditions: z.array(ConditionSchema).default([]),
    limits: DietLimitsSchema.default({}),
    // 'hard' = limit breach → unsafe verdict
    // 'soft' = limit breach → caution verdict
    limit_mode: z.enum(['hard', 'soft']).default('hard'),
    // user-level avoidance of cooking methods / mediums, anything in these arrays flags a dish as unsafe regardless of macros
    avoid_cooking_methods: z.array(CookingMethodSchema).default([]),
    avoid_cooking_media: z.array(CookingMediumSchema).default([]),
    // custom user-defined conditions/allergens, resolved objects (not just ids) so the engine has everything it needs without an extra lookup
    custom_conditions: z.array(CustomConditionSchema).default([]),
    custom_allergens: z.array(CustomAllergenSchema).default([]),
    // optional "about you" stats, drive goal-based daily target recommendations, not used by the safety engine
    height_cm: z.number().positive().max(300).optional(),
    weight_kg: z.number().positive().max(700).optional(),
    age: z.number().int().positive().max(130).optional(),
    sex: SexSchema.optional(),
    activity_level: ActivityLevelSchema.optional(),
    goal: GoalSchema.optional(),
  })
  .strict();

export const MenuItemMacrosSchema = z
  .object({
    carbs_g: z.number().nonnegative().optional(),
    sodium_mg: z.number().nonnegative().optional(),
    kcal: z.number().nonnegative().optional(),
    sugar_g: z.number().nonnegative().optional(),
    fat_g: z.number().nonnegative().optional(),
    sat_fat_g: z.number().nonnegative().optional(),
    protein_g: z.number().nonnegative().optional(),
  })
  .strict();

export const MenuItemSchema = z
  .object({
    id: z.string().uuid(),
    name: z.object({
      en: z.string(),
    }),
    ingredients: z.array(z.string()).default([]),
    allergens: z.array(AllergenSchema).default([]),
    // null = unknown (not declared by submitter), undefined = field absent, for dietary safety we treat both the same, see engine.ts
    allergens_declared: z.boolean().default(false),
    macros: MenuItemMacrosSchema.optional(),
    // submitters enter RAW macros above, the engine adds the cooking adjustment before any limit checks
    cooking_method: CookingMethodSchema.optional(),
    cooking_medium: CookingMediumSchema.optional(),
    image_url: z.string().url().max(500).optional(),
    confidence: z.enum(['verified', 'user_submitted', 'inferred']).default('user_submitted'),
  })
  .strict();

export type DietLimits = z.infer<typeof DietLimitsSchema>;
export type DietProfile = z.infer<typeof DietProfileSchema>;
export type MenuItemMacros = z.infer<typeof MenuItemMacrosSchema>;
export type MenuItem = z.infer<typeof MenuItemSchema>;
export type CustomCondition = z.infer<typeof CustomConditionSchema>;
export type CustomAllergen = z.infer<typeof CustomAllergenSchema>;
export type CustomConditionStatus = z.infer<typeof CustomConditionStatusSchema>;
export type Sex = z.infer<typeof SexSchema>;
export type ActivityLevel = z.infer<typeof ActivityLevelSchema>;
export type Goal = z.infer<typeof GoalSchema>;
