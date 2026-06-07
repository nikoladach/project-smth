import { describe, expect, it } from 'vitest';
import { recommendDailyTargets } from './recommend.js';

const base = {
  weight_kg: 80,
  height_cm: 180,
  age: 30,
  sex: 'male' as const,
  activity_level: 'moderate' as const,
};

describe('recommendDailyTargets', () => {
  it('returns null when stats are incomplete', () => {
    expect(recommendDailyTargets({ weight_kg: 80, goal: 'maintain' })).toBeNull();
  });

  it('computes Mifflin-St Jeor maintenance for a known input', () => {
    // BMR = 10*80 + 6.25*180 - 5*30 + 5 = 1780, TDEE = 1780*1.55 = 2759 → 2760
    const r = recommendDailyTargets({ ...base, goal: 'maintain' })!;
    expect(r.kcal_per_day).toBe(2760);
    expect(r.protein_per_day_g).toBe(128); // 80 * 1.6
    expect(r.fat_per_day_g).toBeGreaterThan(0);
    expect(r.carbs_per_day_g).toBeGreaterThan(0);
  });

  it('orders calories: lose < maintain < gain', () => {
    const lose = recommendDailyTargets({ ...base, goal: 'lose_weight' })!;
    const maintain = recommendDailyTargets({ ...base, goal: 'maintain' })!;
    const gain = recommendDailyTargets({ ...base, goal: 'gain_muscle' })!;
    expect(lose.kcal_per_day).toBeLessThan(maintain.kcal_per_day);
    expect(maintain.kcal_per_day).toBeLessThan(gain.kcal_per_day);
    // muscle-building pushes the most protein
    expect(gain.protein_per_day_g).toBeGreaterThan(maintain.protein_per_day_g);
  });
});
