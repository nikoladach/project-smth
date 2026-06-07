import type { MenuItem } from '@app/shared';
import type { FoodEntryDto, MenuItemDto } from './client';

// build a synthetic MenuItem from a logged food entry, used to reopen the "Add to today" modal pre-filled when a user wants to "Order again"
// macros stored on a food entry are already cooking-adjusted so cooking_method / cooking_medium are deliberately omitted to avoid double-counting
export function foodEntryToMenuItem(entry: FoodEntryDto): MenuItem {
  const macros: NonNullable<MenuItem['macros']> = {};
  if (entry.carbs_g !== null) macros.carbs_g = entry.carbs_g;
  if (entry.sodium_mg !== null) macros.sodium_mg = entry.sodium_mg;
  if (entry.kcal !== null) macros.kcal = entry.kcal;
  if (entry.sugar_g !== null) macros.sugar_g = entry.sugar_g;
  if (entry.fat_g !== null) macros.fat_g = entry.fat_g;
  if (entry.sat_fat_g !== null) macros.sat_fat_g = entry.sat_fat_g;
  if (entry.protein_g !== null) macros.protein_g = entry.protein_g;
  return {
    id: entry.menu_item_id ?? entry.id,
    name: { en: entry.name },
    ingredients: [],
    allergens: entry.allergens,
    allergens_declared: true,
    confidence: 'verified',
    ...(Object.keys(macros).length > 0 ? { macros } : {}),
    ...(entry.image_url ? { image_url: entry.image_url } : {}),
  };
}

// convert API DTO (null fields) into the engine-friendly shared MenuItem (optional fields)
export function toMenuItem(dto: MenuItemDto): MenuItem {
  const macros: NonNullable<MenuItem['macros']> = {};
  if (dto.carbs_g !== null) macros.carbs_g = dto.carbs_g;
  if (dto.sodium_mg !== null) macros.sodium_mg = dto.sodium_mg;
  if (dto.kcal !== null) macros.kcal = dto.kcal;
  if (dto.sugar_g !== null) macros.sugar_g = dto.sugar_g;
  if (dto.fat_g !== null) macros.fat_g = dto.fat_g;
  if (dto.sat_fat_g !== null) macros.sat_fat_g = dto.sat_fat_g;
  if (dto.protein_g !== null) macros.protein_g = dto.protein_g;

  return {
    id: dto.id,
    name: { en: dto.name_en },
    ingredients: dto.ingredients,
    allergens: dto.allergens,
    allergens_declared: dto.allergens_declared,
    confidence: dto.confidence,
    ...(Object.keys(macros).length > 0 ? { macros } : {}),
    ...(dto.cooking_method ? { cooking_method: dto.cooking_method } : {}),
    ...(dto.cooking_medium ? { cooking_medium: dto.cooking_medium } : {}),
    ...(dto.image_url ? { image_url: dto.image_url } : {}),
  };
}
