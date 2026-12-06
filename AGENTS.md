# AGENTS.md — GharKhoj Engineering Rules

All AI agents and contributors working in the GharKhoj monorepo **must** strictly enforce the following non-negotiable architectural and security rules.

## Monorepo Structure

- `apps/client` — Mobile & web client (Expo + Expo Router + NativeWind + TypeScript)
- `apps/api` — Backend HTTP API (`@gharkhoj/api`: Node.js + Fastify + Zod + `pg` + TypeScript)
- `infra` — Local & deployment infrastructure (Docker Compose, PostgreSQL + PostGIS init/schema)

---

## Rule 1: Store All Money as Integer Paisa (`BIGINT`)

- **Never** use floating-point types (`FLOAT`, `DOUBLE PRECISION`, `REAL`, JavaScript `number` for decimal currency, or `NUMERIC`/`DECIMAL`) to store or compute monetary amounts.
- Every monetary column in PostgreSQL **must** be `BIGINT` (integer paisa, where `100 paisa = 1 NPR`).
- In TypeScript/API payloads and domain logic, represent monetary values as integer paisa (`number` validated with `.int().nonnegative()` in Zod, or `bigint`/integer string when exceeding `Number.MAX_SAFE_INTEGER` from `pg` `BIGINT` results).
- Format to Nepali Rupees (`Rs.`) **only** at the UI presentation layer.

## Rule 2: Camera-Only Media Capture (`expo-camera` `<CameraView>`)

- **Never** import, install, or use `expo-image-picker` anywhere in the codebase.
- **Never** allow gallery/photo-library uploads or file-picker image uploads.
- All photo/media capture in `apps/client` **must** use `expo-camera`'s `<CameraView>` component exclusively for live camera capture.

## Rule 3: MapLibre with OpenStreetMap Tiles Only

- **Never** install, import, or configure Google Maps (`react-native-maps` Google provider, `@react-google-maps/api`, Google Maps SDKs, or Google Places/Maps API keys).
- All maps and geospatial views in `apps/client` **must** use **MapLibre** (`@maplibre/maplibre-react-native` on native and `maplibre-gl` on web) configured with **OpenStreetMap** raster/vector tile sources (e.g., `https://tile.openstreetmap.org/{z}/{x}/{y}.png`).

## Rule 4: Validate Every API Request with Zod

- Every endpoint in `apps/api` **must** validate its `params`, `querystring`, `headers` (when applicable), and `body` using **Zod** schemas before executing business logic or database queries.
- Use Fastify + `fastify-type-provider-zod` (or explicit Zod schema validation middleware/hooks) so request validation is strictly enforced at the route boundary and invalid requests fail fast with structured `400 Bad Request` responses.
- Never trust unvalidated `req.body`, `req.query`, or `req.params`.

---

## Verification Expectations

- Keep `tsconfig.json` strict across the monorepo (`tsc --noEmit` must pass with zero TypeScript errors).
- `apps/api` must expose `GET /health` checking service & PostgreSQL + PostGIS readiness.
- `apps/client` must boot cleanly on web via `npx expo start --web` with zero TypeScript errors.
