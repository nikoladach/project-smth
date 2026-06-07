// medical conditions the app understands, each maps to a set of default rules the engine applies on top of explicit user limits, conservative additions only
export const CONDITIONS = [
  't1_diabetes',
  't2_diabetes',
  'celiac',
  'lactose_intolerance',
  'hypertension',
  'heart_disease',
  'phenylketonuria',
] as const;

export type Condition = (typeof CONDITIONS)[number];

export const CONDITION_LABELS: Record<Condition, { en: string; el: string }> = {
  t1_diabetes: { en: 'Type 1 diabetes', el: 'Διαβήτης τύπου 1' },
  t2_diabetes: { en: 'Type 2 diabetes', el: 'Διαβήτης τύπου 2' },
  celiac: { en: 'Celiac disease', el: 'Κοιλιοκάκη' },
  lactose_intolerance: { en: 'Lactose intolerance', el: 'Δυσανεξία στη λακτόζη' },
  hypertension: { en: 'Hypertension', el: 'Υπέρταση' },
  heart_disease: { en: 'Heart disease / high cholesterol', el: 'Καρδιοπάθεια / υψηλή χοληστερόλη' },
  phenylketonuria: { en: 'Phenylketonuria (PKU)', el: 'Φαινυλκετονουρία' },
};

// conditions that imply implicit allergen avoidance, used as a safety net when the user picks a condition but forgets to tick the matching allergen
export const CONDITION_IMPLIED_ALLERGENS: Partial<Record<Condition, readonly string[]>> = {
  celiac: ['gluten'],
  lactose_intolerance: ['milk'],
};

// default per-meal numeric limits each condition enforces, used only when the user has not set their own limit for that field, conservative defaults
//
// numbers come from:
//   - diabetes: ADA typical individualised cap, ~45-60g carbs/meal, ≤25g added sugar/day
//   - hypertension: WHO/AHA 2,300 mg sodium/day → ~800 mg/meal across 3 meals
//   - heart disease: AHA sat fat <6% of kcal/day → ~6g/meal at 2,000 kcal
export interface ConditionLimits {
  carbs_per_meal_g?: number;
  sugar_per_meal_g?: number;
  sodium_per_meal_mg?: number;
  sat_fat_per_meal_g?: number;
  carbs_per_day_g?: number;
  sugar_per_day_g?: number;
  sodium_per_day_mg?: number;
  sat_fat_per_day_g?: number;
}

export const CONDITION_DEFAULT_LIMITS: Partial<Record<Condition, ConditionLimits>> = {
  t1_diabetes: { carbs_per_meal_g: 60, sugar_per_meal_g: 20, carbs_per_day_g: 180, sugar_per_day_g: 25 },
  t2_diabetes: { carbs_per_meal_g: 60, sugar_per_meal_g: 20, carbs_per_day_g: 180, sugar_per_day_g: 25 },
  hypertension: { sodium_per_meal_mg: 800, sodium_per_day_mg: 2300 },
  heart_disease: { sat_fat_per_meal_g: 6, sat_fat_per_day_g: 16 },
};

// ingredients high in phenylalanine, flagged for PKU users, treated like an allergen ban so any match marks the item unsafe
export const PKU_BANNED_INGREDIENTS: readonly string[] = [
  'aspartame',
  'milk',
  'cheese',
  'feta',
  'yogurt',
  'cream',
  'butter',
  'egg',
  'eggs',
  'soy',
  'soybean',
  'tofu',
  'peanut',
  'peanuts',
  'almond',
  'almonds',
  'walnut',
  'walnuts',
  'hazelnut',
  'pistachio',
  'cashew',
  'lentil',
  'lentils',
  'beans',
  'chickpea',
  'chickpeas',
];
