import {
  CONDITION_DEFAULT_LIMITS,
  CONDITION_IMPLIED_ALLERGENS,
  CONDITION_LABELS,
  type Condition,
} from '@app/shared';

export interface OptionDetail {
  title: string;
  lines: string[];
}

const DESCRIPTIONS: Record<Condition, string> = {
  t1_diabetes: 'Insulin-dependent diabetes. Carbohydrates and sugar are capped to help manage blood glucose.',
  t2_diabetes: 'Diabetes managed by diet and medication. Carbohydrates and sugar are capped.',
  celiac: 'Autoimmune reaction to gluten — any gluten makes a dish unsafe.',
  lactose_intolerance: 'Difficulty digesting lactose — milk and dairy are avoided.',
  hypertension: 'High blood pressure — dietary sodium (salt) is limited.',
  heart_disease: 'Heart disease / high cholesterol — saturated fat is limited.',
  phenylketonuria:
    'PKU — the body cannot process phenylalanine. High-protein and aspartame foods are flagged unsafe.',
};

const LIMIT_META: Record<string, { label: string; unit: string; period: string }> = {
  carbs_per_meal_g: { label: 'Carbs', unit: 'g', period: 'per meal' },
  carbs_per_day_g: { label: 'Carbs', unit: 'g', period: 'per day' },
  sugar_per_meal_g: { label: 'Sugar', unit: 'g', period: 'per meal' },
  sugar_per_day_g: { label: 'Sugar', unit: 'g', period: 'per day' },
  sodium_per_meal_mg: { label: 'Sodium', unit: 'mg', period: 'per meal' },
  sodium_per_day_mg: { label: 'Sodium', unit: 'mg', period: 'per day' },
  kcal_per_meal: { label: 'Calories', unit: 'kcal', period: 'per meal' },
  kcal_per_day: { label: 'Calories', unit: 'kcal', period: 'per day' },
  sat_fat_per_meal_g: { label: 'Saturated fat', unit: 'g', period: 'per meal' },
  sat_fat_per_day_g: { label: 'Saturated fat', unit: 'g', period: 'per day' },
  fat_per_day_g: { label: 'Fat', unit: 'g', period: 'per day' },
  protein_per_day_g: { label: 'Protein', unit: 'g', period: 'per day' },
};

function limitLines(limits: unknown): string[] {
  if (!limits || typeof limits !== 'object') return [];
  return Object.entries(limits as Record<string, number | null | undefined>)
    .filter(([k, v]) => v != null && LIMIT_META[k])
    .map(([k, v]) => {
      const m = LIMIT_META[k]!;
      return `${m.label} ≤ ${v} ${m.unit} ${m.period}`;
    });
}

export function builtinConditionDetail(c: Condition): OptionDetail {
  const lines = [DESCRIPTIONS[c]];
  lines.push(...limitLines(CONDITION_DEFAULT_LIMITS[c]));
  const implied = CONDITION_IMPLIED_ALLERGENS[c];
  if (implied && implied.length > 0) lines.push(`Also avoids: ${implied.join(', ')}`);
  if (c === 'phenylketonuria') {
    lines.push('Avoids high-phenylalanine foods: aspartame, dairy, eggs, soy, nuts, legumes.');
  }
  return { title: CONDITION_LABELS[c].en, lines };
}

export function customConditionDetail(item: {
  name: string;
  status?: string;
  banned_ingredients?: string[];
  banned_cooking_methods?: string[];
  banned_cooking_media?: string[];
  limits?: unknown;
}): OptionDetail {
  const lines: string[] = [];
  if (item.status === 'pending') lines.push('Pending admin review — usable for this account now.');
  if (item.banned_ingredients?.length) lines.push(`Bans ingredients: ${item.banned_ingredients.join(', ')}`);
  if (item.banned_cooking_methods?.length)
    lines.push(`Bans cooking methods: ${item.banned_cooking_methods.join(', ')}`);
  if (item.banned_cooking_media?.length)
    lines.push(`Bans cooking in: ${item.banned_cooking_media.join(', ')}`);
  lines.push(...limitLines(item.limits));
  if (lines.length === 0) lines.push('No specific bans or limits set.');
  return { title: item.name, lines };
}
