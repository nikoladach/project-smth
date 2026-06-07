// the 14 declarable food allergens from EU FIC Regulation (EU) No 1169/2011, Annex II, order and identifiers must remain stable, only additive changes allowed
export const ALLERGENS = [
  'gluten', // cereals containing gluten like wheat, rye, barley, oats, spelt, kamut
  'crustaceans',
  'eggs',
  'fish',
  'peanuts',
  'soybeans',
  'milk', // includes lactose
  'nuts', // tree nuts like almond, hazelnut, walnut, cashew, pecan, brazil, pistachio, macadamia
  'celery',
  'mustard',
  'sesame',
  'sulphites', // sulphur dioxide and sulphites at >10 mg/kg or 10 mg/L
  'lupin',
  'molluscs',
] as const;

export type Allergen = (typeof ALLERGENS)[number];

export const ALLERGEN_LABELS: Record<Allergen, { en: string; el: string }> = {
  gluten: { en: 'Gluten', el: 'Γλουτένη' },
  crustaceans: { en: 'Crustaceans', el: 'Καρκινοειδή' },
  eggs: { en: 'Eggs', el: 'Αυγά' },
  fish: { en: 'Fish', el: 'Ψάρι' },
  peanuts: { en: 'Peanuts', el: 'Φιστίκια αράπικα' },
  soybeans: { en: 'Soybeans', el: 'Σόγια' },
  milk: { en: 'Milk', el: 'Γάλα' },
  nuts: { en: 'Tree nuts', el: 'Ξηροί καρποί' },
  celery: { en: 'Celery', el: 'Σέλινο' },
  mustard: { en: 'Mustard', el: 'Μουστάρδα' },
  sesame: { en: 'Sesame', el: 'Σουσάμι' },
  sulphites: { en: 'Sulphites', el: 'Θειώδη' },
  lupin: { en: 'Lupin', el: 'Λούπινο' },
  molluscs: { en: 'Molluscs', el: 'Μαλάκια' },
};
