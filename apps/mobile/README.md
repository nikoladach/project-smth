# @app/mobile

Expo React Native app (iOS + Android).

## Dev

```bash
cp ../api/.env.example ../api/.env       # if not already done
pnpm install                              # from repo root
pnpm dev:api                              # in one terminal
pnpm dev:mobile                           # in another — opens Expo dev tools
```

Then scan the QR code with the **Expo Go** app on your phone (or press `a` for Android emulator / `i` for iOS simulator).

### API base URL on a real device

Expo Go on your phone cannot reach `http://localhost:3000` on your laptop. Set the LAN URL before starting:

```bash
EXPO_PUBLIC_API_BASE_URL=http://192.168.1.42:3000 pnpm dev:mobile
```

## Status

Phase 0 skeleton: i18n (en), TanStack Query, a single home screen that pings the API.
Next: onboarding + diet profile editor (Phase 1).
