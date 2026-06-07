/* eslint-disable no-console */
// idempotent seed, a handful of real-ish tavernas + restaurants around Thessaloniki centre with English-only menu items, allergens, RAW macros, and cooking method/medium
// the engine adds the cooking adjustment on top
//
// usage: `pnpm --filter @app/api seed`
import 'dotenv/config';
import { pool } from '../src/db.js';

type CookingMethod =
  | 'raw'
  | 'boiled'
  | 'steamed'
  | 'baked'
  | 'grilled'
  | 'pan_fried'
  | 'deep_fried'
  | 'roasted';
type CookingMedium = 'none' | 'olive_oil' | 'sunflower_oil' | 'butter' | 'lard';

interface SeedItem {
  name_en: string;
  ingredients: string[];
  allergens: string[];
  allergens_declared: boolean;
  carbs_g?: number;
  sodium_mg?: number;
  kcal?: number;
  sugar_g?: number;
  fat_g?: number;
  sat_fat_g?: number;
  protein_g?: number;
  cooking_method?: CookingMethod;
  cooking_medium?: CookingMedium;
  image_url?: string;
}

// Wikimedia Commons Special:FilePath URLs, a stable redirector that serves the underlying file (any current version)
// if a specific dish photo isnt on Commons the image just wont load and the UI falls back to its icon row
const wm = (file: string) => `https://commons.wikimedia.org/wiki/Special:FilePath/${file}`;

interface SeedVenue {
  slug: string;
  name: string;
  kind: 'taverna' | 'restaurant' | 'fast_food' | 'cafe' | 'bar' | 'pub';
  lat: number;
  lng: number;
  address?: string;
  menu: SeedItem[];
}

const VENUES: SeedVenue[] = [
  {
    slug: 'seed:ladadika-taverna',
    name: 'Ladadika Taverna',
    kind: 'taverna',
    lat: 40.6403,
    lng: 22.9356,
    address: 'Ladadika, Thessaloniki',
    menu: [
      {
        name_en: 'Greek salad',
        ingredients: ['tomato', 'cucumber', 'feta', 'olives', 'olive oil'],
        allergens: ['milk'],
        allergens_declared: true,
        carbs_g: 18, sodium_mg: 900, kcal: 280, sugar_g: 8,
        fat_g: 18, sat_fat_g: 6, protein_g: 9,
        cooking_method: 'raw', cooking_medium: 'olive_oil',
        image_url: wm('Greek_salad.jpg'),
      },
      {
        name_en: 'Pork souvlaki',
        ingredients: ['pork', 'lemon', 'oregano', 'olive oil'],
        allergens: [],
        allergens_declared: true,
        carbs_g: 2, sodium_mg: 600, kcal: 320, sugar_g: 0,
        fat_g: 12, sat_fat_g: 4, protein_g: 38,
        cooking_method: 'grilled', cooking_medium: 'olive_oil',
        image_url: wm('Souvlaki.jpg'),
      },
      {
        name_en: 'Tzatziki',
        ingredients: ['yogurt', 'cucumber', 'garlic', 'olive oil'],
        allergens: ['milk'],
        allergens_declared: true,
        carbs_g: 6, sodium_mg: 380, kcal: 130, sugar_g: 4,
        fat_g: 8, sat_fat_g: 4, protein_g: 5,
        cooking_method: 'raw', cooking_medium: 'olive_oil',
        image_url: wm('Tzatziki.jpg'),
      },
      {
        name_en: 'Gyros pita',
        image_url: wm('Gyros_001.jpg'),
        ingredients: ['wheat pita', 'pork', 'tomato', 'onion', 'tzatziki', 'fries'],
        allergens: ['gluten', 'milk'],
        allergens_declared: true,
        carbs_g: 65, sodium_mg: 1200, kcal: 480, sugar_g: 5,
        fat_g: 18, sat_fat_g: 6, protein_g: 24,
        cooking_method: 'deep_fried', cooking_medium: 'sunflower_oil',
      },
      {
        name_en: 'Fresh fruit plate',
        image_url: wm('Sliced_watermelon_(1).jpg'),
        ingredients: ['watermelon', 'melon', 'grapes'],
        allergens: [],
        allergens_declared: true,
        carbs_g: 32, sodium_mg: 10, kcal: 130, sugar_g: 28,
        fat_g: 0.5, sat_fat_g: 0, protein_g: 2,
        cooking_method: 'raw', cooking_medium: 'none',
      },
    ],
  },
  {
    slug: 'seed:nautilus-modiano',
    name: 'Nautilus Seafood',
    kind: 'restaurant',
    lat: 40.6376,
    lng: 22.9398,
    address: 'Modiano Market area, Thessaloniki',
    menu: [
      {
        name_en: 'Shrimp saganaki',
        image_url: wm('Garides_Saganaki.jpg'),
        ingredients: ['shrimp', 'tomato', 'feta', 'olive oil', 'ouzo'],
        allergens: ['crustaceans', 'milk', 'sulphites'],
        allergens_declared: true,
        carbs_g: 12, sodium_mg: 980, kcal: 330, sugar_g: 6,
        fat_g: 16, sat_fat_g: 7, protein_g: 28,
        cooking_method: 'pan_fried', cooking_medium: 'olive_oil',
      },
      {
        name_en: 'Fried calamari',
        image_url: wm('Fried_calamari.jpg'),
        ingredients: ['squid', 'wheat flour', 'sunflower oil'],
        allergens: ['molluscs', 'gluten'],
        allergens_declared: true,
        carbs_g: 28, sodium_mg: 720, kcal: 320, sugar_g: 0,
        fat_g: 8, sat_fat_g: 1, protein_g: 20,
        cooking_method: 'deep_fried', cooking_medium: 'sunflower_oil',
      },
      {
        name_en: 'Taramosalata',
        image_url: wm('Taramosalata.jpg'),
        ingredients: ['fish roe', 'bread', 'lemon', 'olive oil'],
        allergens: ['fish', 'gluten'],
        allergens_declared: true,
        carbs_g: 14, sodium_mg: 1100, kcal: 230, sugar_g: 0,
        fat_g: 16, sat_fat_g: 3, protein_g: 6,
        cooking_method: 'raw', cooking_medium: 'olive_oil',
      },
    ],
  },
  {
    slug: 'seed:aristotelous-cafe',
    name: 'Aristotelous Café',
    kind: 'cafe',
    lat: 40.6336,
    lng: 22.941,
    address: 'Aristotelous Sq., Thessaloniki',
    menu: [
      {
        name_en: 'Frappé',
        image_url: wm('Frappe_coffee.jpg'),
        ingredients: ['instant coffee', 'milk', 'sugar'],
        allergens: ['milk'],
        allergens_declared: true,
        carbs_g: 12, sodium_mg: 60, kcal: 90, sugar_g: 11,
        fat_g: 2, sat_fat_g: 1, protein_g: 3,
        cooking_method: 'raw', cooking_medium: 'none',
      },
      {
        name_en: 'Cheese pie',
        image_url: wm('Tiropita.jpg'),
        ingredients: ['phyllo', 'feta', 'egg', 'milk'],
        allergens: ['gluten', 'milk', 'eggs'],
        allergens_declared: true,
        carbs_g: 35, sodium_mg: 780, kcal: 380, sugar_g: 2,
        fat_g: 22, sat_fat_g: 11, protein_g: 12,
        cooking_method: 'baked', cooking_medium: 'butter',
      },
      {
        name_en: 'Spinach pie',
        image_url: wm('Spanakopita.jpg'),
        ingredients: ['phyllo', 'spinach', 'feta', 'egg'],
        allergens: ['gluten', 'milk', 'eggs'],
        allergens_declared: true,
        carbs_g: 30, sodium_mg: 680, kcal: 340, sugar_g: 2,
        fat_g: 20, sat_fat_g: 9, protein_g: 10,
        cooking_method: 'baked', cooking_medium: 'olive_oil',
      },
    ],
  },
  {
    slug: 'seed:bougatsa-bantis',
    name: 'Bougatsa Bantis',
    kind: 'fast_food',
    lat: 40.6395,
    lng: 22.9275,
    address: 'Panagias Faneromenis 33, Thessaloniki',
    menu: [
      {
        name_en: 'Cream bougatsa',
        image_url: wm('Bougatsa.jpg'),
        ingredients: ['phyllo', 'semolina', 'milk', 'sugar', 'butter'],
        allergens: ['gluten', 'milk'],
        allergens_declared: true,
        carbs_g: 58, sodium_mg: 350, kcal: 410, sugar_g: 32,
        fat_g: 12, sat_fat_g: 7, protein_g: 8,
        cooking_method: 'baked', cooking_medium: 'butter',
      },
      {
        name_en: 'Cheese bougatsa',
        image_url: wm('Bougatsa_with_cheese.jpg'),
        ingredients: ['phyllo', 'feta', 'butter'],
        allergens: ['gluten', 'milk'],
        allergens_declared: true,
        carbs_g: 42, sodium_mg: 820, kcal: 390, sugar_g: 2,
        fat_g: 18, sat_fat_g: 10, protein_g: 11,
        cooking_method: 'baked', cooking_medium: 'butter',
      },
    ],
  },
  {
    slug: 'seed:gluten-free-corner',
    name: 'Gluten-Free Corner',
    kind: 'restaurant',
    lat: 40.625,
    lng: 22.948,
    address: 'Kalamaria, Thessaloniki',
    menu: [
      {
        name_en: 'Mushroom risotto',
        image_url: wm('Mushroom_risotto.jpg'),
        ingredients: ['arborio rice', 'mushrooms', 'parmesan', 'butter'],
        allergens: ['milk'],
        allergens_declared: true,
        carbs_g: 55, sodium_mg: 540, kcal: 420, sugar_g: 3,
        fat_g: 14, sat_fat_g: 8, protein_g: 12,
        cooking_method: 'pan_fried', cooking_medium: 'butter',
      },
      {
        name_en: 'Quinoa salad',
        image_url: wm('Quinoa_salad.jpg'),
        ingredients: ['quinoa', 'tomato', 'cucumber', 'lemon', 'parsley'],
        allergens: [],
        allergens_declared: true,
        carbs_g: 40, sodium_mg: 220, kcal: 280, sugar_g: 4,
        fat_g: 6, sat_fat_g: 1, protein_g: 8,
        cooking_method: 'boiled', cooking_medium: 'none',
      },
      {
        name_en: 'Grilled chicken breast',
        image_url: wm('Grilled_chicken_breast.jpg'),
        ingredients: ['chicken', 'lemon', 'olive oil', 'thyme'],
        allergens: [],
        allergens_declared: true,
        carbs_g: 1, sodium_mg: 380, kcal: 250, sugar_g: 0,
        fat_g: 6, sat_fat_g: 1.5, protein_g: 42,
        cooking_method: 'grilled', cooking_medium: 'olive_oil',
      },
    ],
  },
  {
    slug: 'seed:tsipouradiko-vlali',
    name: 'Tsipouradiko Vlali',
    kind: 'taverna',
    lat: 40.6378,
    lng: 22.9385,
    address: 'Vlali Market, Thessaloniki',
    menu: [
      {
        name_en: 'Steamed mussels',
        image_url: wm('Steamed_mussels.jpg'),
        ingredients: ['mussels', 'lemon', 'olive oil'],
        allergens: ['molluscs'],
        allergens_declared: true,
        carbs_g: 8, sodium_mg: 620, kcal: 200, sugar_g: 1,
        fat_g: 6, sat_fat_g: 1, protein_g: 24,
        cooking_method: 'steamed', cooking_medium: 'none',
      },
      {
        name_en: 'Salted sardines',
        image_url: wm('Sardines.jpg'),
        ingredients: ['sardines', 'olive oil', 'oregano'],
        allergens: ['fish'],
        allergens_declared: true,
        carbs_g: 0, sodium_mg: 1400, kcal: 250, sugar_g: 0,
        fat_g: 14, sat_fat_g: 3, protein_g: 24,
        cooking_method: 'raw', cooking_medium: 'olive_oil',
      },
    ],
  },
];

async function ensureSeedUser(): Promise<string> {
  // demo venues are owned by the admin account so the catalog looks first-party
  // ON CONFLICT keeps an existing admin password (set by `seed:admin`)
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO users (email, password_hash, role)
     VALUES ('admin@gmail.com', 'x', 'admin')
     ON CONFLICT (email) DO UPDATE SET role = 'admin'
     RETURNING id`,
  );
  if (!rows[0]) throw new Error('seed owner');
  return rows[0].id;
}

async function upsertVenue(v: SeedVenue, submitter: string): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO venues (slug, name, kind, geom, address, submitted_by, moderation_status)
     VALUES ($1, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography, $6, $7, 'approved')
     ON CONFLICT (slug) DO UPDATE
       SET name = EXCLUDED.name,
           kind = EXCLUDED.kind,
           geom = EXCLUDED.geom,
           address = EXCLUDED.address,
           updated_at = now()
     RETURNING id`,
    [v.slug, v.name, v.kind, v.lng, v.lat, v.address ?? null, submitter],
  );
  if (!rows[0]) throw new Error('venue upsert');
  return rows[0].id;
}

async function replaceMenu(venue_id: string, items: SeedItem[], submitter: string) {
  await pool.query('DELETE FROM menu_items WHERE venue_id = $1 AND submitted_by = $2', [
    venue_id,
    submitter,
  ]);
  for (const item of items) {
    await pool.query(
      `INSERT INTO menu_items
        (venue_id, name_en, ingredients, allergens, allergens_declared,
         carbs_g, sodium_mg, kcal, sugar_g, fat_g, sat_fat_g, protein_g,
         cooking_method, cooking_medium, image_url, confidence, submitted_by, moderation_status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'verified', $16, 'approved')`,
      [
        venue_id,
        item.name_en,
        item.ingredients,
        item.allergens,
        item.allergens_declared,
        item.carbs_g ?? null,
        item.sodium_mg ?? null,
        item.kcal ?? null,
        item.sugar_g ?? null,
        item.fat_g ?? null,
        item.sat_fat_g ?? null,
        item.protein_g ?? null,
        item.cooking_method ?? null,
        item.cooking_medium ?? null,
        item.image_url ?? null,
        submitter,
      ],
    );
  }
}

async function main() {
  console.log('Seeding Thessaloniki venues + menus…');
  const submitter = await ensureSeedUser();
  for (const v of VENUES) {
    const id = await upsertVenue(v, submitter);
    await replaceMenu(id, v.menu, submitter);
    console.log(`  ✓ ${v.name} (${v.menu.length} items)`);
  }
  console.log('Done.');
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
