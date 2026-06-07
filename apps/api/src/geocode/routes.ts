import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';

// OSM Nominatim, free and no API key which matches the no-Google-key stack
// the policy wants a descriptive User-Agent and modest request rates
// results are cached in-memory and the only caller is the single admin so volume is tiny anyway
const NOMINATIM = 'https://nominatim.openstreetmap.org';
const UA = 'DietaryCompanion/1.0 (venue admin geocoding)';

const cache = new Map<string, unknown>();
function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (cache.has(key)) return Promise.resolve(cache.get(key) as T);
  return fn().then((v) => {
    if (cache.size > 500) cache.clear();
    cache.set(key, v);
    return v;
  });
}

export const geocodeRouter = Router();
geocodeRouter.use(requireAuth);

const SearchQuery = z.object({ q: z.string().min(1).max(200) }).strict();
const ReverseQuery = z
  .object({
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
  })
  .strict();

interface NominatimResult {
  lat: string;
  lon: string;
  display_name: string;
}

geocodeRouter.get('/', validate(SearchQuery, 'query'), async (req, res, next) => {
  try {
    const { q } = req.query as unknown as ReturnType<typeof SearchQuery.parse>;
    const items = await cached(`s:${q.toLowerCase()}`, async () => {
      const url = `${NOMINATIM}/search?format=jsonv2&limit=5&countrycodes=gr,cy&q=${encodeURIComponent(q)}`;
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
      if (!r.ok) return [];
      const data = (await r.json()) as NominatimResult[];
      return data.map((d) => ({ label: d.display_name, lat: Number(d.lat), lng: Number(d.lon) }));
    });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

geocodeRouter.get('/reverse', validate(ReverseQuery, 'query'), async (req, res, next) => {
  try {
    const { lat, lng } = req.query as unknown as ReturnType<typeof ReverseQuery.parse>;
    const label = await cached(`r:${lat.toFixed(5)},${lng.toFixed(5)}`, async () => {
      const url = `${NOMINATIM}/reverse?format=jsonv2&lat=${lat}&lon=${lng}`;
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
      if (!r.ok) return null;
      const data = (await r.json()) as { display_name?: string };
      return data.display_name ?? null;
    });
    res.json({ label });
  } catch (err) {
    next(err);
  }
});
