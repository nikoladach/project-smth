import * as Location from 'expo-location';
import { api } from './api/client';

let subscription: Location.LocationSubscription | null = null;
let starting = false;

// start a foreground location subscription that publishes the user's location to the API, cheap to call repeatedly and idempotent
//
// background geofence-style alerts are out of scope for v1 and are tracked in the roadmap as Phase 5 work
export async function startForegroundLocationPublish(): Promise<void> {
  if (subscription || starting) return;
  starting = true;
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return;
    subscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.Balanced,
        distanceInterval: 50, // metres
        timeInterval: 30_000, // floor between updates
      },
      (loc) => {
        void api
          .publishLocation({
            lat: loc.coords.latitude,
            lng: loc.coords.longitude,
            ...(loc.coords.accuracy !== null && loc.coords.accuracy !== undefined
              ? { accuracy_m: loc.coords.accuracy }
              : {}),
            recorded_at: new Date(loc.timestamp).toISOString(),
          })
          .catch(() => {
            /* best-effort */
          });
      },
    );
  } finally {
    starting = false;
  }
}

export function stopForegroundLocationPublish(): void {
  if (subscription) {
    subscription.remove();
    subscription = null;
  }
}
