import type { DietProfile } from '@app/shared';
import { DietProfileSchema } from '@app/shared';
import { create } from 'zustand';
import { apiCached } from '../api/cached';

interface DietState {
  profile: DietProfile | null;
  // stored IDs so the profile editor knows which customs are currently linked
  custom_condition_ids: string[];
  custom_allergen_ids: string[];
  loaded: boolean;
  load: () => Promise<void>;
  set: (p: DietProfile, ids?: { custom_condition_ids?: string[]; custom_allergen_ids?: string[] }) => void;
  reset: () => void;
}

const EMPTY: DietProfile = DietProfileSchema.parse({});

export const useDietProfile = create<DietState>((set) => ({
  profile: null,
  custom_condition_ids: [],
  custom_allergen_ids: [],
  loaded: false,
  async load() {
    try {
      const dto = await apiCached.getDiet();
      if (!dto) {
        set({ profile: EMPTY, custom_condition_ids: [], custom_allergen_ids: [], loaded: true });
        return;
      }
      const profile = DietProfileSchema.parse({
        allergens: dto.allergens,
        conditions: dto.conditions,
        limits: dto.limits,
        limit_mode: dto.limit_mode,
        custom_conditions: dto.custom_conditions ?? [],
        custom_allergens: dto.custom_allergens ?? [],
      });
      set({
        profile,
        custom_condition_ids: dto.custom_condition_ids ?? [],
        custom_allergen_ids: dto.custom_allergen_ids ?? [],
        loaded: true,
      });
    } catch {
      set({ profile: EMPTY, custom_condition_ids: [], custom_allergen_ids: [], loaded: true });
    }
  },
  set(profile, ids) {
    set({
      profile,
      loaded: true,
      ...(ids?.custom_condition_ids !== undefined
        ? { custom_condition_ids: ids.custom_condition_ids }
        : {}),
      ...(ids?.custom_allergen_ids !== undefined
        ? { custom_allergen_ids: ids.custom_allergen_ids }
        : {}),
    });
  },
  reset() {
    // called on logout to make sure the next user starts from a clean slate
    set({
      profile: null,
      custom_condition_ids: [],
      custom_allergen_ids: [],
      loaded: false,
    });
  },
}));
