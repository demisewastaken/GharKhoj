# GharKhoj

**FIND YOUR PLACE. FIND YOUR HOME.**

GharKhoj is a Nepal property discovery and direct-owner verification platform built with PostgreSQL + PostGIS, Fastify, and Expo (Web & native Android). Every listing requires live camera capture with locked GPS coordinates and integer paisa (`BIGINT`) pricing.

- **Web App:** https://gharkhoj-client.vercel.app
- **API Service:** https://gharkhoj-tvvc.onrender.com
- **Android APK:** https://github.com/demisewastaken/GharKhoj/releases/latest/download/GharKhoj.apk

---

## Core Features

- **Property Categories & Pricing:** `Room / Flat`, `Hostel`, `House`, and `Land` supporting **For Rent** (`Rs. 12,500/mo`) and **For Sale** (`Rs. 2.85 Crore` / `Rs. 85 Lakh`), plus area (`4.5 Aana`, `10 Dhur`) and road-access metadata stored with integer paisa (`BIGINT`).
- **Live Camera + Anti-Fraud pHash + Locked GPS:** Captures 1–5 live photos via `expo-camera` (`<CameraView>` only; no gallery uploads), enforces 64-bit perceptual hashing (`pHash`) across accounts, and locks GPS coordinates at shutter time.
- **PostGIS Near Me & Inline 256px OSM Map:** Distance sorting (`ST_Distance`), `ST_DWithin` radius filters (`1 km`, `3 km`, `5 km`), college walk-time proximity, and an instant inline `256px` OpenStreetMap style on MapLibre (no API keys).
- **Nepal Rental Essentials:** Structured badges and filters for Water Supply (`24/7`, `Scheduled`, `Tanker`), Inverter / Solar Backup, Bike Parking, and Gate Curfew.
- **Saved Shortlist Sync:** One-tap favorite heart toggle persisted locally (`SecureStore` / `localStorage`) for guests and synced automatically to PostgreSQL on sign-in.
- **6-Box OTP Auth & Sandbox Fallback:** 6-digit WhatsApp OTP with normalized Nepali phone cooldowns, 5-attempt lockout, 5-minute auto-expiry with live countdown, sandbox demo OTP notice when WhatsApp Cloud API keys are unset, and inline Profile name editing.
- **Direct Contact & Share:** Rate-limited contact reveal (`GET /api/v1/listings/:id/contact`), one-tap `tel:` call, prefilled WhatsApp (`wa.me`) inquiry, and cross-platform listing share links.
- **Owner Management:** Toggle `Available` / `Rented Out` status and edit title, price, essentials, area, or road access while GPS coordinates and live photos remain locked.
- **Pull-to-Refresh, New-Listing Banner & Lightbox:** Native `RefreshControl`, 25s foreground polling with floating `"New listings added"` + `Show` banner, cross-platform pinch/pan/double-tap photo lightbox, and a cold-start Render wake-up screen.

---

## Tech Stack & Monorepo Structure

| Workspace | Stack | Purpose |
| :--- | :--- | :--- |
| `apps/client` | Expo SDK 58, Expo Router, React Native, NativeWind, MapLibre (`maplibre-gl` / `@maplibre/maplibre-react-native`), `expo-camera`, `expo-location`, `expo-secure-store` | Cross-platform Web PWA & native Android mobile app |
| `apps/api` | Node.js, Fastify, `fastify-type-provider-zod`, Zod, `pg`, `sharp`, TypeScript | Zod-validated REST API, OTP auth, pHash verification & media storage |
| `infra` | Docker Compose, PostgreSQL + PostGIS (`BIGINT` paisa schema) | Database initialization (`init.sql`), local stack & load tests |

```text
GharKhoj/
├── apps/
│   ├── api/        # @gharkhoj/api Fastify HTTP API & tests
│   └── client/     # Expo Router web + Android app & EAS config
├── infra/          # docker-compose.yml, init.sql, loadtest.js
├── AGENTS.md       # Non-negotiable architecture & verification rules
└── .env.example    # Reference environment variables
```

---

## API Endpoints

| Group | Method & Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| **Health & Media** | `GET /health` | Public | Service, PostgreSQL, and PostGIS readiness check |
| | `GET /uploads/:filename` | Public | Serves persisted compressed listing photos |
| **Auth** | `POST /api/v1/auth/request-otp` | Public | Request 6-digit WhatsApp/sandbox OTP (60s cooldown) |
| | `POST /api/v1/auth/verify-otp` | Public | Verify 6-digit OTP (5-min expiry, 5-attempt limit) & issue JWT |
| | `GET /api/v1/auth/me` | JWT | Fetch authenticated user profile |
| | `PATCH /api/v1/auth/me` | JWT | Update user display name |
| | `DELETE /api/v1/auth/me` | JWT | Permanently delete account, listings, and photos |
| **Listings** | `GET /api/v1/listings` | Public | Filter by category, purpose, city, essentials, budget, campus, or `lat`/`lng`/`radiusKm` |
| | `GET /api/v1/listings/:id` | Public | Fetch single listing details with masked owner phone |
| | `GET /api/v1/listings/mine` | JWT | List all properties posted by the signed-in owner |
| | `POST /api/v1/listings` | JWT | Publish live-camera listing (1–5 photos, locked GPS, `pHash` verified) |
| | `PATCH /api/v1/listings/:id` | JWT | Owner edit of details, price, essentials, or `isRented` status |
| | `DELETE /api/v1/listings/:id` | JWT | Owner deletion of listing and stored photos |
| **Spatial & Meta** | `GET /api/v1/listings/latest-meta` | Public | Returns `{ totalCount, latestCreatedAt, latestId, newCount }` for `?since=` polling |
| **Shortlist** | `GET /api/v1/listings/saved` | JWT | Fetch user's saved shortlist & `savedIds` |
| | `POST /api/v1/listings/:id/save` | JWT | Save a listing to shortlist |
| | `DELETE /api/v1/listings/:id/save` | JWT | Remove a listing from shortlist |
| | `POST /api/v1/listings/saved/sync` | JWT | Merge guest `savedIds` into PostgreSQL on login |
| **Contact** | `GET /api/v1/listings/:id/contact` | JWT | Rate-limited reveal of verified owner phone & name |
| | `POST /api/v1/listings/:id/call` | JWT | Log call initiation & return `tel:` URI |

---

## Local Setup & Environment

1. Copy `.env.example` to `.env` (and configure values as needed):

   ```bash
   cp .env.example .env
   ```

   Key variables defined in `.env.example`: `NODE_ENV`, `HOST`, `PORT`, `DATABASE_URL`, `DATABASE_SSL`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `JWT_SECRET`, `CORS_ORIGINS`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_OTP_TEMPLATE`, `S3_*` (optional object storage), and `EXPO_PUBLIC_API_URL`.

2. Start PostgreSQL + PostGIS and install workspace dependencies:

   ```bash
   npm install
   npm run infra:up
   ```

3. Run the API and Client in development:

   ```bash
   npm run dev:api
   npm run dev:client
   ```

## Verification & EAS Android Build

Run the full verification suite from the repository root:

```bash
npx --workspace=client expo-doctor
npm run typecheck
npm --workspace=@gharkhoj/api test
npm --workspace=client run export:web
npx --workspace=client expo export --platform android --output-dir /tmp/gharkhoj-android-check
```

Build a standalone installable Android `.apk` using the `preview` profile in `apps/client/eas.json`:

```bash
cd apps/client
npx eas build --platform android --profile preview
```
