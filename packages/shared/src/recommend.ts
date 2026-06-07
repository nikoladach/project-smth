import type { ActivityLevel, Goal, Sex } from './schemas.js';

export const ACTIVITY_LABELS: Record<ActivityLevel, { en: string; el: string; factor: number }> = {
  sedentary: { en: 'Sedentary (little exercise)', el: 'Καθιστική ζωή', factor: 1.2 },
  light: { en: 'Light (1–3 days/week)', el: 'Ελαφριά άσκηση', factor: 1.375 },
  moderate: { en: 'Moderate (3–5 days/week)', el: 'Μέτρια άσκηση', factor: 1.55 },
  active: { en: 'Active (6–7 days/week)', el: 'Έντονη άσκηση', factor: 1.725 },
  very_active: { en: 'Very active (athlete/physical job)', el: 'Πολύ έντονη', factor: 1.9 },
};

export const GOAL_LABELS: Record<Goal, { en: string; el: string }> = {
  lose_weight: { en: 'Lose weight', el: 'Απώλεια βάρους' },
  gain_muscle: { en: 'Gain muscle', el: 'Αύξηση μυϊκής μάζας' },
  maintain: { en: 'Stay the same', el: 'Διατήρηση' },
};

export const SEX_LABELS: Record<Sex, { en: string; el: string }> = {
  male: { en: 'Male', el: 'Άνδρας' },
  female: { en: 'Female', el: 'Γυναίκα' },
};

export interface RecommendInput {
  weight_kg?: number;
  height_cm?: number;
  age?: number;
  sex?: Sex;
  activity_level?: ActivityLevel;
  goal?: Goal;
}

export interface RecommendedTargets {
  kcal_per_day: number;
  protein_per_day_g: number;
  fat_per_day_g: number;
  carbs_per_day_g: number;
}

const GOAL_KCAL_FACTOR: Record<Goal, number> = {
  lose_weight: 0.8,
  gain_muscle: 1.1,
  maintain: 1.0,
};
// protein per kg of bodyweight, by goal (preserve muscle in a deficit, build in a surplus)
const GOAL_PROTEIN_PER_KG: Record<Goal, number> = {
  lose_weight: 1.8,
  gain_muscle: 2.0,
  maintain: 1.6,
};

// recommend daily calorie + macro targets from a user's stats and goal using the Mifflin-St Jeor BMR equation
// returns null if the required stats are missing, output maps onto the profile's per-day limit keys
export function recommendDailyTargets(input: RecommendInput): RecommendedTargets | null {
  const { weight_kg, height_cm, age, sex, activity_level, goal } = input;
  if (
    weight_kg === undefined ||
    height_cm === undefined ||
    age === undefined ||
    sex === undefined ||
    activity_level === undefined ||
    goal === undefined
  ) {
    return null;
  }

  const bmr = 10 * weight_kg + 6.25 * height_cm - 5 * age + (sex === 'male' ? 5 : -161);
  const tdee = bmr * ACTIVITY_LABELS[activity_level].factor;
  const kcal = Math.max(1000, Math.round((tdee * GOAL_KCAL_FACTOR[goal]) / 10) * 10);

  const protein = Math.round(weight_kg * GOAL_PROTEIN_PER_KG[goal]);
  const fat = Math.round((kcal * 0.25) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));

  return {
    kcal_per_day: kcal,
    protein_per_day_g: protein,
    fat_per_day_g: fat,
    carbs_per_day_g: carbs,
  };
}
