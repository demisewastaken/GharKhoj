# GharKhoj Monorepo

**FIND YOUR PLACE. FIND YOUR HOME.**

GharKhoj is a TypeScript monorepo consisting of:

- `apps/client` — Expo SDK 58 + Expo Router + NativeWind + MapLibre (OpenStreetMap tiles) + `expo-camera` (`<CameraView>` only)
- `apps/api` (`@gharkhoj/api`) — Node.js + Fastify + Zod (`fastify-type-provider-zod`) + `pg` + `sharp`
- `infra` — Docker Compose + PostgreSQL + PostGIS schema (`BIGINT` paisa monetary columns)

## Engineering Rules

See [AGENTS.md](./AGENTS.md) for the enforced architecture rules:
1. All money stored as integer paisa (`BIGINT`).
2. Camera-only photo capture via `expo-camera` `<CameraView>` (no `expo-image-picker` or gallery uploads).
3. MapLibre + OpenStreetMap tiles only (no Google Maps).
4. Every API route validated with Zod.

## Quick Start

```bash
# 1. Start PostgreSQL (PostGIS) and API via Docker Compose
docker compose -f infra/docker-compose.yml up -d --build

# 2. Verify API health
curl http://localhost:3001/health

# 3. Start Expo web client
npm --workspace=client run web

# 4. Run TypeScript checks and API tests
npm run typecheck
npm --workspace=@gharkhoj/api test

# 5. Seed realistic Nepal listings into PostgreSQL + PostGIS
npm --workspace=@gharkhoj/api run seed

# 6. Run k6 200-VU load benchmark (requires k6 installed)
k6 run -e API_URL=http://localhost:3001 infra/loadtest.js
```

## Installing on Mobile (PWA & Standalone `.apk`)

### Browser "Add to Home Screen" (PWA)
GharKhoj is configured as a standalone mobile web app (`display: standalone`) and can be installed directly from a mobile browser:
- **Android Chrome:** Open the web app, tap the **"Install App"** button in the banner (or open the browser menu `⋮` → **"Add to Home screen"** / **"Install app"**).
- **iOS Safari:** Open the web app, tap **Share (`⍐`)** in the browser bar → **"Add to Home Screen"**.

### Standalone Android `.apk` via EAS Preview
To build a standalone `.apk` for direct Android installation (`apps/client/eas.json` `preview` profile):

```bash
cd apps/client
npx eas build -p android --profile preview
```
