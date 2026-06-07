import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Slot, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef } from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import '../src/i18n';
import { startForegroundLocationPublish, stopForegroundLocationPublish } from '../src/locationPublish';
import { startProactiveAlerts, stopProactiveAlerts } from '../src/proactiveAlerts';
import { attachNotificationTapHandler, registerForPush } from '../src/push';
import { useAuth } from '../src/stores/auth';
import { useDietProfile } from '../src/stores/diet';
import { useSettings } from '../src/stores/settings';
import { triggerSync } from '../src/sync';

function AuthGate({ children }: { children: React.ReactNode }) {
  const status = useAuth((s) => s.status);
  const justRegistered = useAuth((s) => s.justRegistered);
  const init = useAuth((s) => s.init);
  const router = useRouter();
  const segments = useSegments();
  const queryClient = useQueryClient();
  const lastStatusRef = useRef<typeof status | null>(null);

  // when auth transitions back to unauthenticated (logout), nuke per-user server-cached query data so the next login starts clean
  useEffect(() => {
    if (lastStatusRef.current === 'authenticated' && status === 'unauthenticated') {
      queryClient.clear();
    }
    lastStatusRef.current = status;
  }, [status, queryClient]);

  useEffect(() => {
    void init();
  }, [init]);

  useEffect(() => {
    if (status === 'unknown') return;
    const inAuth = segments[0] === '(auth)';
    const inApp = segments[0] === '(app)';
    if (status === 'unauthenticated' && !inAuth) {
      router.replace('/(auth)/login');
    } else if (status === 'authenticated' && !inApp) {
      router.replace(justRegistered ? '/(app)/onboarding' : '/(app)');
    }
  }, [status, justRegistered, segments, router]);

  // flush pending offline writes + register for push when the user signs in or the app comes back to foreground
  useEffect(() => {
    if (status !== 'authenticated') return;
    void triggerSync();
    void registerForPush();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void triggerSync();
    });
    return () => sub.remove();
  }, [status]);

  // wire up notification-tap routing once on mount
  useEffect(() => attachNotificationTapHandler(), []);

  // hydrate settings + drive foreground location publishing
  const settingsLoaded = useSettings((s) => s.loaded);
  const loadSettings = useSettings((s) => s.load);
  const publishLocation = useSettings((s) => s.settings.publish_location);
  const alertMode = useSettings((s) => s.settings.alert_mode);
  const dietLoaded = useDietProfile((s) => s.loaded);
  const loadDiet = useDietProfile((s) => s.load);
  useEffect(() => {
    if (!settingsLoaded) void loadSettings();
  }, [settingsLoaded, loadSettings]);
  useEffect(() => {
    if (status === 'authenticated' && !dietLoaded) void loadDiet();
  }, [status, dietLoaded, loadDiet]);
  useEffect(() => {
    if (status !== 'authenticated') {
      stopForegroundLocationPublish();
      return;
    }
    if (publishLocation) {
      void startForegroundLocationPublish();
    } else {
      stopForegroundLocationPublish();
    }
    return () => stopForegroundLocationPublish();
  }, [status, publishLocation]);

  // proactive alerts: foreground only
  useEffect(() => {
    if (status !== 'authenticated' || alertMode !== 'proactive') {
      stopProactiveAlerts();
      return;
    }
    void startProactiveAlerts(() => useDietProfile.getState().profile);
    return () => stopProactiveAlerts();
  }, [status, alertMode]);

  return <>{children}</>;
}

export default function RootLayout() {
  const queryClient = useMemo(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: 1, staleTime: 30_000 },
        },
      }),
    [],
  );

  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <StatusBar style="auto" />
        <AuthGate>
          <Slot />
        </AuthGate>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}
