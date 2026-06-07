import { describe, expect, it } from 'vitest';
import { DietProfileSchema, MenuItemSchema, type DietProfile, type MenuItem } from './schemas.js';
import { evaluateItem, evaluateVenue } from './engine.js';

const profile = (overrides: Partial<DietProfile> = {}): DietProfile =>
  DietProfileSchema.parse({ allergens: [], conditions: [], limits: {}, ...overrides });

const item = (overrides: Partial<MenuItem> = {}): MenuItem =>
  MenuItemSchema.parse({
    id: '11111111-1111-1111-1111-111111111111',
    name: { en: 'Test item' },
    ingredients: [],
    allergens: [],
    allergens_declared: true,
    confidence: 'verified',
    ...overrides,
  });

describe('evaluateItem — allergens', () => {
  it('declared allergen overlap → unsafe', () => {
    const v = evaluateItem(
      item({ allergens: ['gluten'], allergens_declared: true }),
      profile({ allergens: ['gluten'] }),
    );
    expect(v.level).toBe('unsafe');
    expect(v.reasons).toContainEqual({ kind: 'allergen_match', allergen: 'gluten' });
  });

  it('undeclared allergens + user has allergies → unknown, not safe', () => {
    const v = evaluateItem(
      item({ allergens: [], allergens_declared: false, confidence: 'verified' }),
      profile({ allergens: ['peanuts'] }),
    );
    expect(v.level).toBe('unknown');
    expect(v.reasons[0]).toMatchObject({ kind: 'allergen_undeclared' });
  });

  it('declared empty allergen list + user has allergies → safe (with verified source)', () => {
    const v = evaluateItem(
      item({ allergens: [], allergens_declared: true, confidence: 'verified' }),
      profile({ allergens: ['peanuts'] }),
    );
    expect(v.level).toBe('safe');
  });

  it('celiac condition implies gluten avoidance even if user did not tick it', () => {
    const v = evaluateItem(
      item({ allergens: ['gluten'], allergens_declared: true }),
      profile({ allergens: [], conditions: ['celiac'] }),
    );
    expect(v.level).toBe('unsafe');
    expect(v.reasons).toContainEqual({ kind: 'allergen_match', allergen: 'gluten' });
  });
});

describe('evaluateItem — numeric limits', () => {
  it('hard limit breach → unsafe', () => {
    const v = evaluateItem(
      item({ macros: { carbs_g: 100 } }),
      profile({ limits: { carbs_per_meal_g: 60 }, limit_mode: 'hard' }),
    );
    expect(v.level).toBe('unsafe');
  });

  it('soft limit breach → caution', () => {
    const v = evaluateItem(
      item({ macros: { carbs_g: 100 } }),
      profile({ limits: { carbs_per_meal_g: 60 }, limit_mode: 'soft' }),
    );
    expect(v.level).toBe('caution');
  });

  it('missing macro for active limit → caution (never silently safe)', () => {
    const v = evaluateItem(
      item({ macros: {} }),
      profile({ limits: { carbs_per_meal_g: 60 } }),
    );
    expect(v.level).toBe('caution');
    expect(v.reasons[0]).toMatchObject({ kind: 'limit_unknown', field: 'carbs_g' });
  });

  it('within limits → stays safe', () => {
    const v = evaluateItem(
      item({ macros: { carbs_g: 30 } }),
      profile({ limits: { carbs_per_meal_g: 60 } }),
    );
    expect(v.level).toBe('safe');
  });
});

describe('evaluateItem — source confidence', () => {
  it('user_submitted item that would be safe is capped at caution', () => {
    const v = evaluateItem(
      item({ confidence: 'user_submitted', allergens: [], allergens_declared: true }),
      profile(),
    );
    expect(v.level).toBe('caution');
    expect(v.reasons).toContainEqual({ kind: 'unverified_source', confidence: 'user_submitted' });
  });

  it('inferred item that would be safe is capped at caution', () => {
    const v = evaluateItem(item({ confidence: 'inferred', allergens_declared: true }), profile());
    expect(v.level).toBe('caution');
  });

  it('never downgrades unsafe to caution due to confidence', () => {
    const v = evaluateItem(
      item({ confidence: 'user_submitted', allergens: ['gluten'], allergens_declared: true }),
      profile({ allergens: ['gluten'] }),
    );
    expect(v.level).toBe('unsafe');
  });
});

describe('evaluateVenue', () => {
  it('empty menu → unknown', () => {
    const v = evaluateVenue([], profile({ allergens: ['gluten'] }));
    expect(v.level).toBe('unknown');
    expect(v.total).toBe(0);
  });

  it('at least one safe item → venue is safe', () => {
    const v = evaluateVenue(
      [
        item({ allergens: ['gluten'], allergens_declared: true }),
        item({ id: '22222222-2222-2222-2222-222222222222', allergens: [], allergens_declared: true }),
      ],
      profile({ allergens: ['gluten'] }),
    );
    expect(v.level).toBe('safe');
    expect(v.safe_count).toBe(1);
    expect(v.unsafe_count).toBe(1);
  });

  it('all unsafe → venue unsafe', () => {
    const v = evaluateVenue(
      [item({ allergens: ['gluten'], allergens_declared: true })],
      profile({ allergens: ['gluten'] }),
    );
    expect(v.level).toBe('unsafe');
  });
});
