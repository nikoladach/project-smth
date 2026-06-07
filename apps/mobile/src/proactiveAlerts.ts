import { evaluateVenue, type DietProfile } from '@app/shared';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import i18n from './i18n';
import { apiCached } from './api/cached';
import { toMenuItem } from './api/adapters';

const PROXIMITY_M = 150; // alert when within 150m of an unsafe venue
const REFETCH_VENUES_M = 250; // re-query venues only after the user moves this far
const ALERT_COOLDOWN_MS = 60 * 60 * 1000; // one alert per venue per hour

let subscription: Location.LocationSubscription | null = null;
let starting = false;
let lastFetchAt: { lat: number; lng: number } | null = null;
let nearbyVenues: Array<{ id: string; name: string; lat: number; lng: number }> = [];
const recentAlerts = new Map<string, number>();

// rough metres-per-degree at Thessaloniki latitude (~40.6°), good enough at this scale
const M_PER_DEG_LAT = 111_320;
const M_PER_DEG_LNG = 84_700;

function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = (a.lat - b.lat) * M_PER_DEG_LAT;
  const dLng = (a.lng - b.lng) * M_PER_DEG_LNG;
  return Math.sqrt(dLat * dLat + dLng * dLng);
}

function bboxAround(point: { lat: number; lng: number }, radiusM: number) {
  const dLat = radiusM / M_PER_DEG_LAT;
  const dLng = radiusM / M_PER_DEG_LNG;
  return {
    south: point.lat - dLat,
    north: point.lat + dLat,
    west: point.lng - dLng,
    east: point.lng + dLng,
  };
}

async function refreshNearbyVenues(point: { lat: number; lng: number }) {
  try {
    const res = await apiCached.listVenues(bboxAround(point, 1000));
    nearbyVenues = res.venues.map((v) => ({
      id: v.id,
      name: v.name,
      lat: v.lat,
      lng: v.lng,
    }));
    lastFetchAt = point;
  } catch {
    /* keep old list */
  }
}

async function checkVenue(
  venue: { id: string; name: string },
  profile: DietProfile,
) {
  const now = Date.now();
  const last = recentAlerts.get(venue.id);
  if (last && now - last < ALERT_COOLDOWN_MS) return;

  const menu = await apiCached.listMenuItems(venue.id);
  if (menu.items.length === 0) return;
  const items = menu.items.map(toMenuItem);
  const verdict = evaluateVenue(items, profile);
  if (verdict.level !== 'unsafe') return;

  recentAlerts.set(venue.id, now);
  await Notifications.scheduleNotificationAsync({
    content: {
      title: i18n.t('proactive.unsafeNearby'),
      body: i18n.t('proactive.unsafeNearbyBody', { venue: venue.name }),
      data: { kind: 'proactive_unsafe', venue_id: venue.id },
    },
    trigger: null,
  });
}

// watches the user's position while the app is foregrounded and fires a local notification when they approach a venue whose menu is incompatible with their diet profile
//
// background geofencing (alerts when the app is closed) requires a custom dev client and is tracked separately
export async function startProactiveAlerts(getProfile: () => DietProfile | null): Promise<void> {
  if (subscription || starting) return;
  starting = true;
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return;
    subscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.Balanced,
        distanceInterval: 50,
        timeInterval: 20_000,
      },
      async (loc) => {
        const profile = getProfile();
        if (!profile) return;
        const point = { lat: loc.coords.latitude, lng: loc.coords.longitude };

        if (!lastFetchAt || distanceMeters(lastFetchAt, point) > REFETCH_VENUES_M) {
          await refreshNearbyVenues(point);
        }

        for (const v of nearbyVenues) {
          if (distanceMeters(point, v) <= PROXIMITY_M) {
            void checkVenue(v, profile);
          }
        }
      },
    );
  } finally {
    starting = false;
  }
}

export function stopProactiveAlerts(): void {
  if (subscription) {
    subscription.remove();
    subscription = null;
  }
  lastFetchAt = null;
  nearbyVenues = [];
  recentAlerts.clear();
}
