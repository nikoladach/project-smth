# Dietary Companion

React Native mobile app for real-time venue awareness and dietary compatibility checking. Primary market: Greece . Launch city: Thessaloniki.


## Prerequisites

- Node 20 LTS
- pnpm 9
- Postgres 16 with the PostGIS extension, running locally (the CI uses a `postgis/postgis:16-3.4` container)
- Expo CLI (`pnpm dlx expo`) — for mobile development
- Xcode (iOS, macOS only) / Android Studio (Android)

## Layout

```
apps/
  mobile/    Expo React Native app
  api/       Node + Express + Postgres backend (parameterised SQL, no ORM)
packages/
  shared/    Diet enums, zod schemas, evaluate() match engine — used by both
```

## Quick start

```bash
pnpm install
# make sure a local Postgres 16 + PostGIS is running with a `dietary_companion`
# database, then point the api at it via apps/api/.env (see apps/api/.env.example)
pnpm db:migrate         # apply schema migrations
pnpm dev:api            # http://localhost:3000/healthz
pnpm dev:mobile         # opens Expo dev tools
```

## Scripts

| Command | Description |
|---|---|
| `pnpm build` | Build every workspace |
| `pnpm test` | Run all test suites |
| `pnpm typecheck` | Type-check every workspace |
| `pnpm lint` | Lint every workspace |
| `pnpm db:migrate` | Apply pending DB migrations |
| `pnpm --filter @app/api seed` | Seed Thessaloniki sample tavernas + menus |
| `pnpm --filter @app/api gdpr:finalize` | Hard-delete users past the 30-day GDPR grace window |


### Mobile features wired end-to-end

- Onboarding with versioned GDPR consent capture
- Diet profile editor (EU FIC 14 allergens + 6 conditions + per-meal limits + hard/soft mode)
- Map with OSM tiles, nearby venues from the curated catalogue
- Venue detail with per-item verdict (allergen overlap, declared-vs-unknown, limit breaches, source confidence)
- Crowd-sourced menu item form
- "I'm here" check-in (offline-queued) + history screen
- Push registration + caregiver push notifications on every check-in
- Sharing: invite caregivers, accept invites, view current state on a map with verdict
- Caregiver access log (every read is visible to the sharer)
- Settings: alert mode (reactive/proactive), publish-location toggle, data export, account deletion
- Foreground proactive alerts when entering range of an unsafe venue
