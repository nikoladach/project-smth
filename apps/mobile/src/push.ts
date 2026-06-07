import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { api } from './api/client';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

let registered = false;

// register this device for push, then upload the Expo push token, no-op if called repeatedly within the same app session
export async function registerForPush(): Promise<void> {
  if (registered) return;
  if (!Device.isDevice) return; // simulators cant receive push

  const existing = await Notifications.getPermissionsAsync();
  let status = existing.status;
  if (status !== 'granted') {
    const req = await Notifications.requestPermissionsAsync();
    status = req.status;
  }
  if (status !== 'granted') return;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('alerts', {
      name: 'Alerts',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#2b6cb0',
    });
  }

  let token: string;
  try {
    const t = await Notifications.getExpoPushTokenAsync();
    token = t.data;
  } catch {
    return;
  }

  try {
    await api.registerPushToken({
      expo_token: token,
      platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web',
    });
    registered = true;
  } catch {
    /* will retry on next launch */
  }
}

export function resetPushRegistration() {
  registered = false;
}

// unregister this device on logout: look up the current Expo token and tell the server to forget it
// must run while the user is still authenticated (the delete endpoint is under /v1/me), so call it before clearing the tokens
// best-effort cuz a failure here should never block logging out
export async function unregisterForPush(): Promise<void> {
  if (!Device.isDevice) return; // nothing was ever registered on a simulator
  try {
    const t = await Notifications.getExpoPushTokenAsync();
    await api.deletePushToken(t.data);
  } catch {
    // device might have revoked permission, or we are offline, leave it cuz the token expires on its own and the server prunes dead ones on send
  }
  registered = false;
}

let tapSubscription: Notifications.Subscription | null = null;

// wire up the routing reaction for notification taps, idempotent so call once on mount and the listener stays for the app's lifetime
export function attachNotificationTapHandler(): () => void {
  if (tapSubscription) return () => undefined;
  tapSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data as
      | { kind?: string; venue_id?: string; sharer_id?: string }
      | undefined;
    if (!data?.kind) return;
    switch (data.kind) {
      case 'check_in':
        // caregiver tapped an alert about their shared individual
        router.push('/(app)/sharing');
        return;
      case 'proactive_unsafe':
        if (data.venue_id) {
          router.push({ pathname: '/(app)/venues/[id]', params: { id: data.venue_id } });
        }
        return;
      default:
        return;
    }
  });
  return () => {
    tapSubscription?.remove();
    tapSubscription = null;
  };
}
