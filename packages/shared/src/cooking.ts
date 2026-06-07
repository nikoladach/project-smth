// how a dish was prepared, submitters pick one of these
export const COOKING_METHODS = [
  'raw',
  'boiled',
  'steamed',
  'baked',
  'grilled',
  'pan_fried',
  'deep_fried',
  'roasted',
] as const;
export type CookingMethod = (typeof COOKING_METHODS)[number];

// what it was cooked in (if anything), heavily affects fat / sat-fat / kcal
export const COOKING_MEDIA = [
  'none',
  'olive_oil',
  'sunflower_oil',
  'butter',
  'lard',
] as const;
export type CookingMedium = (typeof COOKING_MEDIA)[number];

export const COOKING_METHOD_LABELS: Record<CookingMethod, { en: string; el: string }> = {
  raw: { en: 'Raw', el: 'Ωμό' },
  boiled: { en: 'Boiled', el: 'Βραστό' },
  steamed: { en: 'Steamed', el: 'Στον ατμό' },
  baked: { en: 'Baked', el: 'Ψητό φούρνου' },
  grilled: { en: 'Grilled', el: 'Στη σχάρα' },
  pan_fried: { en: 'Pan-fried', el: 'Τηγανητό σε τηγάνι' },
  deep_fried: { en: 'Deep-fried', el: 'Βαθιά τηγανητό' },
  roasted: { en: 'Roasted', el: 'Στο φούρνο' },
};

export const COOKING_MEDIUM_LABELS: Record<CookingMedium, { en: string; el: string }> = {
  none: { en: 'No oil/fat', el: 'Χωρίς λιπαρά' },
  olive_oil: { en: 'Olive oil', el: 'Ελαιόλαδο' },
  sunflower_oil: { en: 'Sunflower oil', el: 'Ηλιέλαιο' },
  butter: { en: 'Butter', el: 'Βούτυρο' },
  lard: { en: 'Lard', el: 'Λαρδί' },
};

// per-portion macro adjustment applied on top of the raw-ingredient macros the submitter entered
// numbers are rough averages for a typical main-course portion so theyre good enough for safety guidance, not lab-accurate
//
// based on USDA FoodData Central averages for absorbed cooking-fat per portion
export interface CookingAdjustment {
  kcal: number;
  fat_g: number;
  sat_fat_g: number;
}

export const ZERO_ADJUSTMENT: CookingAdjustment = { kcal: 0, fat_g: 0, sat_fat_g: 0 };

// 9 kcal per g fat, we pick the fat absorbed (not the fat added to the pan)
const MEDIA_PER_PORTION: Record<CookingMedium, { fat_g: number; sat_fat_g: number }> = {
  none: { fat_g: 0, sat_fat_g: 0 },
  olive_oil: { fat_g: 14, sat_fat_g: 2 },
  sunflower_oil: { fat_g: 14, sat_fat_g: 1.5 },
  butter: { fat_g: 11, sat_fat_g: 7 },
  lard: { fat_g: 13, sat_fat_g: 5 },
};

// method modifier: how much of the medium actually ends up in the food
const METHOD_MULTIPLIER: Record<CookingMethod, number> = {
  raw: 0,
  boiled: 0,
  steamed: 0,
  baked: 0.25,
  grilled: 0.3,
  roasted: 0.5,
  pan_fried: 1.0,
  deep_fried: 2.0,
};

export function cookingAdjustment(
  method: CookingMethod | undefined,
  medium: CookingMedium | undefined,
): CookingAdjustment {
  if (!method || !medium || medium === 'none') return ZERO_ADJUSTMENT;
  const base = MEDIA_PER_PORTION[medium];
  const mult = METHOD_MULTIPLIER[method];
  const fat_g = +(base.fat_g * mult).toFixed(1);
  const sat_fat_g = +(base.sat_fat_g * mult).toFixed(1);
  const kcal = Math.round(fat_g * 9);
  return { kcal, fat_g, sat_fat_g };
}
