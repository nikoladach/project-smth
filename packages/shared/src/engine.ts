import type { Allergen } from './allergens.js';
import type { Condition } from './conditions.js';
import {
  CONDITION_DEFAULT_LIMITS,
  CONDITION_IMPLIED_ALLERGENS,
  PKU_BANNED_INGREDIENTS,
} from './conditions.js';
import type { CookingMedium, CookingMethod } from './cooking.js';
import { cookingAdjustment } from './cooking.js';
import type { DietLimits, DietProfile, MenuItem, MenuItemMacros } from './schemas.js';

export type VerdictLevel = 'safe' | 'caution' | 'unsafe' | 'unknown';

export type LimitField = keyof DietLimits;
export type MacroField = keyof MenuItemMacros;

// only PER-MEAL limit fields take part in the per-dish verdict
// per-day limits get tracked on the Today screen against the user's daily food log so they have no meaning on a single dish
const LIMIT_TO_MACRO: Partial<Record<LimitField, MacroField>> = {
  carbs_per_meal_g: 'carbs_g',
  sodium_per_meal_mg: 'sodium_mg',
  kcal_per_meal: 'kcal',
  sugar_per_meal_g: 'sugar_g',
  sat_fat_per_meal_g: 'sat_fat_g',
};

export type Reason =
  | { kind: 'allergen_match'; allergen: Allergen }
  | { kind: 'allergen_undeclared'; user_allergens: Allergen[] }
  | {
      kind: 'limit_breach';
      field: MacroField;
      value: number;
      limit: number;
      from_condition?: Condition;
      from_custom_condition?: { id: string; name: string };
    }
  | {
      kind: 'limit_unknown';
      field: MacroField;
      from_condition?: Condition;
      from_custom_condition?: { id: string; name: string };
    }
  | { kind: 'pku_ingredient'; ingredient: string }
  | {
      kind: 'banned_ingredient';
      ingredient: string;
      condition: { id: string; name: string };
    }
  | { kind: 'custom_allergen_match'; allergen: string; matched_in: 'allergens' | 'ingredients' }
  | {
      kind: 'cooking_method_banned';
      method: CookingMethod;
      from_custom_condition?: { id: string; name: string };
    }
  | {
      kind: 'cooking_medium_banned';
      medium: CookingMedium;
      from_custom_condition?: { id: string; name: string };
    }
  | { kind: 'unverified_source'; confidence: MenuItem['confidence'] };

export interface Verdict {
  level: VerdictLevel;
  reasons: Reason[];
  effective_macros?: MenuItemMacros;
  cooking_contribution?: Partial<MenuItemMacros>;
}

const LEVEL_RANK: Record<VerdictLevel, number> = {
  safe: 0,
  unknown: 1,
  caution: 2,
  unsafe: 3,
};

function worst(a: VerdictLevel, b: VerdictLevel): VerdictLevel {
  return LEVEL_RANK[a] >= LEVEL_RANK[b] ? a : b;
}

function effectiveAllergens(profile: DietProfile): Set<Allergen> {
  const set = new Set<Allergen>(profile.allergens);
  for (const condition of profile.conditions) {
    const implied = CONDITION_IMPLIED_ALLERGENS[condition];
    if (implied) {
      for (const a of implied) set.add(a as Allergen);
    }
  }
  return set;
}

export interface EffectiveLimit {
  value: number;
  from_condition?: Condition;
  from_custom_condition?: { id: string; name: string };
}

// overlay user-explicit limits on top of condition-derived defaults (both built-in and custom)
// explicit user values always win, conditions only fill in unset fields and the strictest condition default wins when multiple conditions set the same field
export function effectiveLimits(profile: DietProfile): Partial<Record<LimitField, EffectiveLimit>> {
  const out: Partial<Record<LimitField, EffectiveLimit>> = {};
  for (const condition of profile.conditions) {
    const defaults = CONDITION_DEFAULT_LIMITS[condition];
    if (!defaults) continue;
    for (const [k, v] of Object.entries(defaults) as Array<[LimitField, number]>) {
      if (out[k] === undefined || v < out[k]!.value) {
        out[k] = { value: v, from_condition: condition };
      }
    }
  }
  for (const custom of profile.custom_conditions ?? []) {
    for (const [k, v] of Object.entries(custom.limits) as Array<[LimitField, number | undefined]>) {
      if (v === undefined) continue;
      if (out[k] === undefined || v < out[k]!.value) {
        out[k] = {
          value: v,
          from_custom_condition: { id: custom.id, name: custom.name },
        };
      }
    }
  }
  for (const [k, v] of Object.entries(profile.limits) as Array<[LimitField, number | undefined]>) {
    if (v !== undefined) {
      out[k] = { value: v };
    }
  }
  return out;
}

// apply the cooking adjustment to the raw macros the submitter entered
// returns both the effective totals (used for limit checks) and the cooking contribution (used for the macro-breakdown display)
function applyCooking(item: MenuItem): {
  effective?: MenuItemMacros;
  contribution?: Partial<MenuItemMacros>;
} {
  if (!item.macros && !item.cooking_method) return {};
  const adj = cookingAdjustment(item.cooking_method, item.cooking_medium);
  const base = item.macros ?? {};
  const hasContribution = adj.kcal > 0 || adj.fat_g > 0 || adj.sat_fat_g > 0;
  const effective: MenuItemMacros = { ...base };
  if (base.kcal !== undefined) effective.kcal = base.kcal + adj.kcal;
  if (base.fat_g !== undefined) effective.fat_g = base.fat_g + adj.fat_g;
  if (base.sat_fat_g !== undefined) effective.sat_fat_g = base.sat_fat_g + adj.sat_fat_g;
  // if the submitter didnt enter a field at all, surface the cooking-only contribution as the value cuz thats better than treating it as zero
  if (base.kcal === undefined && adj.kcal > 0) effective.kcal = adj.kcal;
  if (base.fat_g === undefined && adj.fat_g > 0) effective.fat_g = adj.fat_g;
  if (base.sat_fat_g === undefined && adj.sat_fat_g > 0) effective.sat_fat_g = adj.sat_fat_g;
  return {
    effective,
    ...(hasContribution
      ? { contribution: { kcal: adj.kcal, fat_g: adj.fat_g, sat_fat_g: adj.sat_fat_g } }
      : {}),
  };
}

function pkuMatches(item: MenuItem): string[] {
  if (item.ingredients.length === 0) return [];
  const banned = new Set(PKU_BANNED_INGREDIENTS);
  const found: string[] = [];
  for (const raw of item.ingredients) {
    const lower = raw.toLowerCase().trim();
    if (banned.has(lower)) {
      found.push(lower);
      continue;
    }
    // substring fallback for compound names like "feta cheese"
    for (const b of banned) {
      if (lower.includes(b)) {
        found.push(b);
        break;
      }
    }
  }
  return [...new Set(found)];
}

// evaluate a single menu item against a diet profile
// order of checks:
//   1. allergens (explicit + condition-implied)
//   2. PKU ingredient ban
//   3. numeric limits against EFFECTIVE macros (raw + cooking)
//   4. source-confidence cap
export function evaluateItem(item: MenuItem, profile: DietProfile): Verdict {
  const reasons: Reason[] = [];
  let level: VerdictLevel = 'safe';

  // allergens
  const userAllergens = effectiveAllergens(profile);
  if (userAllergens.size > 0) {
    const matches = item.allergens.filter((a) => userAllergens.has(a));
    if (matches.length > 0) {
      for (const a of matches) reasons.push({ kind: 'allergen_match', allergen: a });
      level = worst(level, 'unsafe');
    } else if (!item.allergens_declared) {
      reasons.push({ kind: 'allergen_undeclared', user_allergens: [...userAllergens] });
      level = worst(level, 'unknown');
    }
  }

  // PKU ingredient ban
  if (profile.conditions.includes('phenylketonuria')) {
    const matches = pkuMatches(item);
    for (const ing of matches) reasons.push({ kind: 'pku_ingredient', ingredient: ing });
    if (matches.length > 0) level = worst(level, 'unsafe');
  }

  // custom condition: banned ingredients + banned allergen aliases
  for (const custom of profile.custom_conditions ?? []) {
    const lowerIngs = item.ingredients.map((s) => s.toLowerCase().trim());
    const lowerAllergens = item.allergens.map((s) => s.toLowerCase().trim());
    for (const banned of custom.banned_ingredients) {
      const b = banned.toLowerCase().trim();
      if (!b) continue;
      if (lowerIngs.some((ing) => ing === b || ing.includes(b))) {
        reasons.push({
          kind: 'banned_ingredient',
          ingredient: banned,
          condition: { id: custom.id, name: custom.name },
        });
        level = worst(level, 'unsafe');
      }
    }
    for (const alias of custom.banned_allergen_aliases) {
      const a = alias.toLowerCase().trim();
      if (!a) continue;
      const matchedAllergen = lowerAllergens.some((x) => x === a || x.includes(a));
      const matchedIng = lowerIngs.some((x) => x === a || x.includes(a));
      if (matchedAllergen || matchedIng) {
        reasons.push({
          kind: 'banned_ingredient',
          ingredient: alias,
          condition: { id: custom.id, name: custom.name },
        });
        level = worst(level, 'unsafe');
      }
    }
  }

  // cooking method / medium avoidance
  if (item.cooking_method) {
    if ((profile.avoid_cooking_methods ?? []).includes(item.cooking_method)) {
      reasons.push({ kind: 'cooking_method_banned', method: item.cooking_method });
      level = worst(level, 'unsafe');
    }
    for (const custom of profile.custom_conditions ?? []) {
      if (custom.banned_cooking_methods.includes(item.cooking_method)) {
        reasons.push({
          kind: 'cooking_method_banned',
          method: item.cooking_method,
          from_custom_condition: { id: custom.id, name: custom.name },
        });
        level = worst(level, 'unsafe');
      }
    }
  }
  if (item.cooking_medium) {
    if ((profile.avoid_cooking_media ?? []).includes(item.cooking_medium)) {
      reasons.push({ kind: 'cooking_medium_banned', medium: item.cooking_medium });
      level = worst(level, 'unsafe');
    }
    for (const custom of profile.custom_conditions ?? []) {
      if (custom.banned_cooking_media.includes(item.cooking_medium)) {
        reasons.push({
          kind: 'cooking_medium_banned',
          medium: item.cooking_medium,
          from_custom_condition: { id: custom.id, name: custom.name },
        });
        level = worst(level, 'unsafe');
      }
    }
  }

  // custom allergens (user-defined extras)
  for (const custom of profile.custom_allergens ?? []) {
    const a = custom.name.toLowerCase().trim();
    if (!a) continue;
    const inAllergens = item.allergens.some((x) => {
      const lower = x.toLowerCase().trim();
      return lower === a || lower.includes(a);
    });
    const inIngredients = item.ingredients.some((x) => {
      const lower = x.toLowerCase().trim();
      return lower === a || lower.includes(a);
    });
    if (inAllergens || inIngredients) {
      reasons.push({
        kind: 'custom_allergen_match',
        allergen: custom.name,
        matched_in: inAllergens ? 'allergens' : 'ingredients',
      });
      level = worst(level, 'unsafe');
    } else if (!item.allergens_declared && item.ingredients.length === 0) {
      // same conservatism as the built-in allergen check, if nothing is declared we cant promise safety
      // (only escalate to unknown if it would otherwise be 'safe')
      if (level === 'safe') level = 'unknown';
    }
  }

  // cooking adjustment + numeric limits
  const { effective, contribution } = applyCooking(item);
  const limits = effectiveLimits(profile);
  for (const [limitKey, limit] of Object.entries(limits) as Array<[LimitField, EffectiveLimit]>) {
    const macroKey = LIMIT_TO_MACRO[limitKey];
    if (!macroKey) continue; // per-day limit so its ignored by the per-dish engine
    const value = effective?.[macroKey];
    if (value === undefined) {
      reasons.push({
        kind: 'limit_unknown',
        field: macroKey,
        ...(limit.from_condition ? { from_condition: limit.from_condition } : {}),
        ...(limit.from_custom_condition
          ? { from_custom_condition: limit.from_custom_condition }
          : {}),
      });
      level = worst(level, 'caution');
      continue;
    }
    if (value > limit.value) {
      reasons.push({
        kind: 'limit_breach',
        field: macroKey,
        value,
        limit: limit.value,
        ...(limit.from_condition ? { from_condition: limit.from_condition } : {}),
        ...(limit.from_custom_condition
          ? { from_custom_condition: limit.from_custom_condition }
          : {}),
      });
      level = worst(level, profile.limit_mode === 'hard' ? 'unsafe' : 'caution');
    }
  }

  // source confidence cap
  if (item.confidence !== 'verified' && level === 'safe') {
    reasons.push({ kind: 'unverified_source', confidence: item.confidence });
    level = 'caution';
  }

  return {
    level,
    reasons,
    ...(effective ? { effective_macros: effective } : {}),
    ...(contribution ? { cooking_contribution: contribution } : {}),
  };
}

export interface VenueVerdict {
  level: VerdictLevel;
  safe_count: number;
  caution_count: number;
  unsafe_count: number;
  unknown_count: number;
  total: number;
}

export function evaluateVenue(items: MenuItem[], profile: DietProfile): VenueVerdict {
  if (items.length === 0) {
    return { level: 'unknown', safe_count: 0, caution_count: 0, unsafe_count: 0, unknown_count: 0, total: 0 };
  }
  let safe = 0;
  let caution = 0;
  let unsafe = 0;
  let unknown = 0;
  for (const item of items) {
    const v = evaluateItem(item, profile);
    if (v.level === 'safe') safe++;
    else if (v.level === 'caution') caution++;
    else if (v.level === 'unsafe') unsafe++;
    else unknown++;
  }
  let level: VerdictLevel;
  if (safe > 0) level = 'safe';
  else if (caution > 0) level = 'caution';
  else if (unknown > 0) level = 'unknown';
  else level = 'unsafe';
  return {
    level,
    safe_count: safe,
    caution_count: caution,
    unsafe_count: unsafe,
    unknown_count: unknown,
    total: items.length,
  };
}

// pick the best alternative to a flagged item from the same menu
// "best" = safest verdict, tie-broken by lowest kcal so we dont suggest a 1,200-kcal "safe" dish over a 400-kcal one
export function suggestAlternative(
  unsafeItem: MenuItem,
  menu: MenuItem[],
  profile: DietProfile,
): MenuItem | null {
  const candidates = menu
    .filter((m) => m.id !== unsafeItem.id)
    .map((m) => ({ item: m, verdict: evaluateItem(m, profile) }))
    .filter((c) => c.verdict.level === 'safe' || c.verdict.level === 'caution')
    .sort((a, b) => {
      if (a.verdict.level !== b.verdict.level) {
        return LEVEL_RANK[a.verdict.level] - LEVEL_RANK[b.verdict.level];
      }
      const ak = a.verdict.effective_macros?.kcal ?? a.item.macros?.kcal ?? Infinity;
      const bk = b.verdict.effective_macros?.kcal ?? b.item.macros?.kcal ?? Infinity;
      return ak - bk;
    });
  return candidates[0]?.item ?? null;
}
