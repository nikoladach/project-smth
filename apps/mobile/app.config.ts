import type { ExpoConfig } from 'expo/config';

// `newArchEnabled` is a valid Expo config key but is absent from this SDK's ExpoConfig types.
const config: ExpoConfig & { newArchEnabled?: boolean } = {
  name: 'Dietary Companion',
  slug: 'dietary-companion',
  scheme: 'dietarycompanion',
  version: '0.0.1',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  newArchEnabled: true,
  splash: {
    backgroundColor: '#ffffff',
    resizeMode: 'contain',
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.dietarycompanion.app',
    infoPlist: {
      // Surfaced to the user in the permission prompt — keep specific & honest.
      NSLocationWhenInUseUsageDescription:
        'We use your location to show nearby restaurants and check whether their menu items match your dietary needs.',
      NSLocationAlwaysAndWhenInUseUsageDescription:
        'Background location lets us warn you before you enter a restaurant that does not match your dietary needs. You can turn this off in Settings at any time.',
      UIBackgroundModes: ['location', 'fetch'],
    },
  },
  android: {
    package: 'com.dietarycompanion.app',
    adaptiveIcon: { backgroundColor: '#ffffff' },
    permissions: [
      'ACCESS_FINE_LOCATION',
      'ACCESS_COARSE_LOCATION',
      'ACCESS_BACKGROUND_LOCATION',
      'FOREGROUND_SERVICE',
      'FOREGROUND_SERVICE_LOCATION',
    ],
  },
  plugins: [
    'expo-router',
    'expo-localization',
    [
      'expo-location',
      {
        locationAlwaysAndWhenInUsePermission:
          'We use your location to warn you before you enter a restaurant that does not match your dietary needs.',
      },
    ],
    [
      'expo-notifications',
      {
        // Default icon and colour can be set when assets are added.
      },
    ],
  ],
  experiments: { typedRoutes: true },
  extra: {
    apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:3000',
  },
};

export default config;
