import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import sharp from 'sharp';
import { z } from 'zod';

import { createRequireAuth } from '../plugins/auth.js';
import {
  CallListingResponseSchema,
  CreateListingBodySchema,
  DeleteListingResponseSchema,
  LatestListingMetaQuerySchema,
  LatestListingMetaResponseSchema,
  ListingContactResponseSchema,
  ListingDetailQuerySchema,
  ListingDetailsSchema,
  ListListingsQuerySchema,
  ListingParamsSchema,
  ListingResponseSchema,
  SavedListingsResponseSchema,
  SaveToggleResponseSchema,
  SyncSavedListingsBodySchema,
  SyncSavedListingsResponseSchema,
  UpdateListingBodySchema,
  type Listing,
  type ListingCategory,
  type ListingDetails,
  type ListingPurpose,
  type Municipality,
  type WaterSupply,
} from '../schemas/listing.js';
import type { QueryableDb } from '../services/otp.js';
import type { MediaStorageService } from '../services/storage.js';
import {
  CAMPUSES,
  computePriceSignal,
  estimateWalkMinutesFromMeters,
  maxStraightLineMetersForWalk,
} from '../utils/campuses.js';
import { computeImagePHash, hammingDistance, type PerceptualHashResult } from '../utils/phash.js';
import { formatPhoneDisplay, maskPhone } from '../utils/phone.js';
import { SlidingWindowRateLimiter } from '../utils/rate-limit.js';

const PHASH_DUPLICATE_THRESHOLD = 5;

interface ListingRow {
  id: string;
  owner_id: string;
  category: ListingCategory;
  listing_purpose?: ListingPurpose;
  area_label?: string | null;
  road_access?: string | null;
  title: string;
  municipality: Municipality;
  tole_landmark: string;
  description: string;
  rent_paisa: string;
  latitude: number;
  longitude: number;
  capture_source: 'camera';
  photo_path: string | null;
  photo_urls?: unknown;
  details?: unknown;
  water_supply?: WaterSupply;
  has_inverter?: boolean;
  has_bike_parking?: boolean;
  curfew_time?: string | null;
  is_rented?: boolean;
  owner_phone_e164: string;
  median_rent_paisa?: string | number | null;
  distance_meters?: number | string | null;
  created_at: Date | string;
}

function normalizeListingDetails(raw: unknown): ListingDetails {
  const parsed = ListingDetailsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : { amenities: [] };
}

function extractRawPhotoList(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

function resolveRowPhotoUrls(
  row: Pick<ListingRow, 'photo_path' | 'photo_urls'>,
  storage: MediaStorageService,
): string[] {
  const rawList = extractRawPhotoList(row.photo_urls);
  const resolved = rawList
    .map((item) => storage.resolvePublicUrl(item))
    .filter((url): url is string => Boolean(url));

  if (resolved.length === 0 && row.photo_path) {
    const single = storage.resolvePublicUrl(row.photo_path);
    if (single) {
      resolved.push(single);
    }
  }
  return resolved;
}

function mapListingRow(row: ListingRow, storage: MediaStorageService): Listing {
  const rentPaisa = Number.parseInt(row.rent_paisa, 10);

  if (!Number.isSafeInteger(rentPaisa)) {
    throw new Error('Monetary BIGINT column exceeds Number.MAX_SAFE_INTEGER');
  }

  const medianParsed =
    row.median_rent_paisa !== undefined && row.median_rent_paisa !== null
      ? Number(row.median_rent_paisa)
      : null;
  const distanceParsed =
    row.distance_meters !== undefined && row.distance_meters !== null
      ? Number(row.distance_meters)
      : null;

  const photoUrls = resolveRowPhotoUrls(row, storage);
  const listingPurpose: ListingPurpose =
    row.listing_purpose ?? (row.category === 'land' ? 'sale' : 'rent');
  const benchmarkMedian =
    listingPurpose === 'sale' || row.category === 'land' || row.category === 'house'
      ? null
      : medianParsed;

  return {
    id: row.id,
    ownerId: row.owner_id,
    category: row.category,
    listingPurpose,
    areaLabel: row.area_label ?? null,
    roadAccess: row.road_access ?? null,
    title: row.title,
    municipality: row.municipality,
    toleLandmark: row.tole_landmark,
    description: row.description,
    rentPaisa,
    latitude: row.latitude,
    longitude: row.longitude,
    captureSource: row.capture_source,
    photoUrl: photoUrls[0] ?? null,
    photoUrls,
    maskedPhone: maskPhone(row.owner_phone_e164),
    priceSignal: computePriceSignal(rentPaisa, benchmarkMedian),
    distanceMeters:
      distanceParsed !== null && Number.isFinite(distanceParsed)
        ? Math.round(distanceParsed)
        : null,
    estimatedWalkMinutes:
      distanceParsed !== null && Number.isFinite(distanceParsed)
        ? estimateWalkMinutesFromMeters(distanceParsed)
        : null,
    details: normalizeListingDetails(row.details),
    waterSupply: row.water_supply ?? '24_7',
    hasInverter: Boolean(row.has_inverter),
    hasBikeParking: Boolean(row.has_bike_parking),
    curfewTime: row.curfew_time ?? null,
    isRented: Boolean(row.is_rented),
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

const ErrorResponseSchema = z.object({
  error: z.string(),
});

function isExternalUrl(value: string): boolean {
  return value.startsWith('http://') || value.startsWith('https://');
}

function decodeBase64Photo(rawBase64: string): Buffer {
  const trimmed = rawBase64.trim();
  const dataUrlMatch = /^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/s.exec(trimmed);
  const cleaned = dataUrlMatch ? dataUrlMatch[2]! : trimmed;

  if (!cleaned || !/^[A-Za-z0-9+/=\s]+$/.test(cleaned)) {
    throw new Error('Malformed base64 image payload');
  }

  const buffer = Buffer.from(cleaned.replace(/\s+/g, ''), 'base64');
  if (buffer.byteLength === 0 || buffer.byteLength > 8 * 1024 * 1024) {
    throw new Error('Empty or oversized image payload');
  }
  return buffer;
}

async function validateAndOptimizePhoto(rawBase64: string): Promise<Buffer> {
  const rawBuffer = decodeBase64Photo(rawBase64);
  const metadata = await sharp(rawBuffer).metadata();
  if (!metadata.width || !metadata.height) {
    throw new Error('Invalid image dimensions');
  }

  return sharp(rawBuffer)
    .rotate()
    .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 78, mozjpeg: true })
    .toBuffer();
}

interface TransactionalDb extends QueryableDb {
  connect?: () => Promise<QueryableDb & { release: () => void }>;
}

export interface ListingsRoutesDeps {
  db: TransactionalDb;
  storage: MediaStorageService;
  jwtSecret: string;
  contactRateLimiter?: SlidingWindowRateLimiter;
}

export function createListingsRoutes(deps: ListingsRoutesDeps): FastifyPluginAsync {
  const requireAuth = createRequireAuth(deps.jwtSecret);
  const contactLimiter =
    deps.contactRateLimiter ?? new SlidingWindowRateLimiter(30, 60 * 60 * 1000);

  return async (fastify) => {
    const app = fastify.withTypeProvider<ZodTypeProvider>();

    app.get(
      '/listings',
      {
        schema: {
          querystring: ListListingsQuerySchema,
          response: {
            200: z.object({
              items: z.array(ListingResponseSchema),
            }),
          },
        },
      },
      async (request) => {
        const {
          category,
          listingPurpose,
          municipality,
          maxRentPaisa,
          q,
          campus,
          maxWalkMinutes,
          lat,
          lng,
          radiusKm,
          includeRented,
          waterSupply,
          hasInverter,
          hasBikeParking,
          noCurfew,
          limit,
          offset,
        } = request.query;
        const conditions: string[] = [];
        const params: unknown[] = [];

        if (!includeRented) {
          conditions.push(`l.is_rented = FALSE`);
        }
        if (waterSupply) {
          params.push(waterSupply);
          conditions.push(`l.water_supply = $${params.length}`);
        }
        if (hasInverter) {
          conditions.push(`l.has_inverter = TRUE`);
        }
        if (hasBikeParking) {
          conditions.push(`l.has_bike_parking = TRUE`);
        }
        if (noCurfew) {
          conditions.push(`(l.curfew_time IS NULL OR LOWER(l.curfew_time) = 'no curfew')`);
        }

        let distanceSelect = 'NULL::double precision AS distance_meters';
        let orderByClause = 'l.created_at DESC';

        if (lat !== undefined && lng !== undefined) {
          params.push(lng, lat);
          const lngParam = params.length - 1;
          const latParam = params.length;
          distanceSelect = `ROUND(ST_Distance(l.geom, ST_SetSRID(ST_MakePoint($${lngParam}, $${latParam}), 4326)::geography))::int AS distance_meters`;
          orderByClause = 'distance_meters ASC, l.created_at DESC';

          if (radiusKm !== undefined) {
            params.push(Math.round(radiusKm * 1000));
            conditions.push(
              `ST_DWithin(l.geom, ST_SetSRID(ST_MakePoint($${lngParam}, $${latParam}), 4326)::geography, $${params.length})`,
            );
          }

          if (campus && maxWalkMinutes) {
            const campusCoords = CAMPUSES[campus];
            params.push(campusCoords.longitude, campusCoords.latitude);
            const campusLngParam = params.length - 1;
            const campusLatParam = params.length;
            params.push(maxStraightLineMetersForWalk(maxWalkMinutes));
            conditions.push(
              `ST_DWithin(l.geom, ST_SetSRID(ST_MakePoint($${campusLngParam}, $${campusLatParam}), 4326)::geography, $${params.length})`,
            );
          }
        } else if (campus) {
          const coords = CAMPUSES[campus];
          params.push(coords.longitude, coords.latitude);
          const lngParam = params.length - 1;
          const latParam = params.length;
          distanceSelect = `ROUND(ST_Distance(l.geom, ST_SetSRID(ST_MakePoint($${lngParam}, $${latParam}), 4326)::geography))::int AS distance_meters`;

          if (maxWalkMinutes) {
            params.push(maxStraightLineMetersForWalk(maxWalkMinutes));
            conditions.push(
              `ST_DWithin(l.geom, ST_SetSRID(ST_MakePoint($${lngParam}, $${latParam}), 4326)::geography, $${params.length})`,
            );
            orderByClause = 'distance_meters ASC, l.created_at DESC';
          }
        }

        if (category) {
          params.push(category);
          conditions.push(`l.category = $${params.length}`);
        }
        if (listingPurpose) {
          params.push(listingPurpose);
          conditions.push(`l.listing_purpose = $${params.length}`);
        }
        if (municipality) {
          params.push(municipality);
          conditions.push(`l.municipality = $${params.length}`);
        }
        if (maxRentPaisa !== undefined) {
          params.push(maxRentPaisa);
          conditions.push(`l.rent_paisa <= $${params.length}`);
        }
        if (q) {
          params.push(`%${q}%`);
          conditions.push(`(l.title ILIKE $${params.length} OR l.tole_landmark ILIKE $${params.length})`);
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        params.push(limit, offset);

        const result = await deps.db.query<ListingRow>(
          `WITH benchmarks AS (
             SELECT municipality, category,
                    PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY rent_paisa) AS median_rent_paisa
             FROM listings
             WHERE listing_purpose = 'rent'
               AND category IN ('room_flat', 'hostel')
             GROUP BY municipality, category
           )
           SELECT l.id, l.owner_id, l.category, l.listing_purpose, l.area_label, l.road_access,
                  l.title, l.municipality, l.tole_landmark,
                  l.description, l.rent_paisa, l.latitude, l.longitude,
                  l.capture_source, l.photo_path, l.photo_urls, l.details,
                  l.water_supply, l.has_inverter, l.has_bike_parking, l.curfew_time, l.is_rented,
                  u.phone_e164 AS owner_phone_e164,
                  b.median_rent_paisa,
                  ${distanceSelect},
                  l.created_at
           FROM listings l
           JOIN users u ON u.id = l.owner_id
           LEFT JOIN benchmarks b ON b.municipality = l.municipality AND b.category = l.category
           ${whereClause}
           ORDER BY ${orderByClause}
           LIMIT $${params.length - 1} OFFSET $${params.length}`,
          params,
        );

        return {
          items: result.rows.map((row) => mapListingRow(row, deps.storage)),
        };
      },
    );

    app.get(
      '/listings/latest-meta',
      {
        schema: {
          querystring: LatestListingMetaQuerySchema,
          response: {
            200: LatestListingMetaResponseSchema,
          },
        },
      },
      async (request) => {
        const { since } = request.query;
        const summaryRes = await deps.db.query<{
          total_count: number | string;
          latest_created_at: Date | string | null;
          latest_id: string | null;
        }>(
          `SELECT
             (SELECT COUNT(*)::int FROM listings WHERE is_rented = FALSE) AS total_count,
             (SELECT created_at FROM listings WHERE is_rented = FALSE ORDER BY created_at DESC LIMIT 1) AS latest_created_at,
             (SELECT id FROM listings WHERE is_rented = FALSE ORDER BY created_at DESC LIMIT 1) AS latest_id`,
        );

        const row = summaryRes.rows[0];
        const totalCount = Number(row?.total_count ?? 0);
        const latestCreatedAt = row?.latest_created_at
          ? row.latest_created_at instanceof Date
            ? row.latest_created_at.toISOString()
            : String(row.latest_created_at)
          : null;
        const latestId = row?.latest_id ?? null;

        let newCount = 0;
        if (since) {
          const sinceRes = await deps.db.query<{ new_count: number | string }>(
            `SELECT COUNT(*)::int AS new_count
             FROM listings
             WHERE is_rented = FALSE AND created_at > $1::timestamptz`,
            [since],
          );
          newCount = Number(sinceRes.rows[0]?.new_count ?? 0);
        }

        return {
          totalCount,
          latestCreatedAt,
          latestId,
          newCount,
        };
      },
    );

    app.get(
      '/listings/mine',
      {
        preHandler: requireAuth,
        schema: {
          response: {
            200: z.object({
              items: z.array(ListingResponseSchema),
            }),
            401: ErrorResponseSchema,
          },
        },
      },
      async (request, reply) => {
        const authUser = request.user;
        if (!authUser) {
          return reply.code(401).send({ error: 'Unauthorized' });
        }

        const result = await deps.db.query<ListingRow>(
          `WITH benchmarks AS (
             SELECT municipality, category,
                    PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY rent_paisa) AS median_rent_paisa
             FROM listings
             WHERE listing_purpose = 'rent'
               AND category IN ('room_flat', 'hostel')
             GROUP BY municipality, category
           )
           SELECT l.id, l.owner_id, l.category, l.listing_purpose, l.area_label, l.road_access,
                  l.title, l.municipality, l.tole_landmark,
                  l.description, l.rent_paisa, l.latitude, l.longitude,
                  l.capture_source, l.photo_path, l.photo_urls, l.details,
                  l.water_supply, l.has_inverter, l.has_bike_parking, l.curfew_time, l.is_rented,
                  u.phone_e164 AS owner_phone_e164,
                  b.median_rent_paisa,
                  NULL::double precision AS distance_meters,
                  l.created_at
           FROM listings l
           JOIN users u ON u.id = l.owner_id
           LEFT JOIN benchmarks b ON b.municipality = l.municipality AND b.category = l.category
           WHERE l.owner_id = $1
           ORDER BY l.created_at DESC`,
          [authUser.id],
        );

        return {
          items: result.rows.map((row) => mapListingRow(row, deps.storage)),
        };
      },
    );

    app.get(
      '/listings/saved',
      {
        preHandler: requireAuth,
        schema: {
          response: {
            200: SavedListingsResponseSchema,
            401: ErrorResponseSchema,
          },
        },
      },
      async (request, reply) => {
        const authUser = request.user;
        if (!authUser) {
          return reply.code(401).send({ error: 'Unauthorized' });
        }

        const result = await deps.db.query<ListingRow>(
          `WITH benchmarks AS (
             SELECT municipality, category,
                    PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY rent_paisa) AS median_rent_paisa
             FROM listings
             WHERE listing_purpose = 'rent'
               AND category IN ('room_flat', 'hostel')
             GROUP BY municipality, category
           )
           SELECT l.id, l.owner_id, l.category, l.listing_purpose, l.area_label, l.road_access,
                  l.title, l.municipality, l.tole_landmark,
                  l.description, l.rent_paisa, l.latitude, l.longitude,
                  l.capture_source, l.photo_path, l.photo_urls, l.details,
                  l.water_supply, l.has_inverter, l.has_bike_parking, l.curfew_time, l.is_rented,
                  u.phone_e164 AS owner_phone_e164,
                  b.median_rent_paisa,
                  NULL::double precision AS distance_meters,
                  l.created_at
           FROM saved_listings s
           JOIN listings l ON l.id = s.listing_id
           JOIN users u ON u.id = l.owner_id
           LEFT JOIN benchmarks b ON b.municipality = l.municipality AND b.category = l.category
           WHERE s.user_id = $1
           ORDER BY s.created_at DESC`,
          [authUser.id],
        );

        const listings = result.rows.map((row) => mapListingRow(row, deps.storage));
        return {
          listings,
          savedIds: listings.map((item) => item.id),
        };
      },
    );

    app.post(
      '/listings/saved/sync',
      {
        preHandler: requireAuth,
        schema: {
          body: SyncSavedListingsBodySchema,
          response: {
            200: SyncSavedListingsResponseSchema,
            401: ErrorResponseSchema,
          },
        },
      },
      async (request, reply) => {
        const authUser = request.user;
        if (!authUser) {
          return reply.code(401).send({ error: 'Unauthorized' });
        }

        const uniqueIds = Array.from(new Set(request.body.listingIds));
        if (uniqueIds.length > 0) {
          await deps.db.query(
            `INSERT INTO saved_listings (user_id, listing_id)
             SELECT $1, l.id
             FROM listings l
             WHERE l.id = ANY($2::uuid[])
             ON CONFLICT (user_id, listing_id) DO NOTHING`,
            [authUser.id, uniqueIds],
          );
        }

        const merged = await deps.db.query<{ listing_id: string }>(
          `SELECT listing_id
           FROM saved_listings
           WHERE user_id = $1
           ORDER BY created_at DESC`,
          [authUser.id],
        );

        return {
          savedIds: merged.rows.map((row) => row.listing_id),
        };
      },
    );

    app.post(
      '/listings/:id/save',
      {
        preHandler: requireAuth,
        schema: {
          params: ListingParamsSchema,
          response: {
            200: SaveToggleResponseSchema,
            401: ErrorResponseSchema,
            404: ErrorResponseSchema,
          },
        },
      },
      async (request, reply) => {
        const authUser = request.user;
        if (!authUser) {
          return reply.code(401).send({ error: 'Unauthorized' });
        }

        const { id } = request.params;
        const existing = await deps.db.query<{ id: string }>(
          `SELECT id FROM listings WHERE id = $1`,
          [id],
        );
        if (existing.rows.length === 0) {
          return reply.code(404).send({ error: 'Listing not found' });
        }

        await deps.db.query(
          `INSERT INTO saved_listings (user_id, listing_id)
           VALUES ($1, $2)
           ON CONFLICT (user_id, listing_id) DO NOTHING`,
          [authUser.id, id],
        );

        return {
          saved: true,
          listingId: id,
        };
      },
    );

    app.delete(
      '/listings/:id/save',
      {
        preHandler: requireAuth,
        schema: {
          params: ListingParamsSchema,
          response: {
            200: SaveToggleResponseSchema,
            401: ErrorResponseSchema,
          },
        },
      },
      async (request, reply) => {
        const authUser = request.user;
        if (!authUser) {
          return reply.code(401).send({ error: 'Unauthorized' });
        }

        const { id } = request.params;
        await deps.db.query(
          `DELETE FROM saved_listings
           WHERE user_id = $1 AND listing_id = $2`,
          [authUser.id, id],
        );

        return {
          saved: false,
          listingId: id,
        };
      },
    );

    app.get(
      '/listings/:id',
      {
        schema: {
          params: ListingParamsSchema,
          querystring: ListingDetailQuerySchema,
          response: {
            200: ListingResponseSchema,
            404: ErrorResponseSchema,
          },
        },
      },
      async (request, reply) => {
        const { id } = request.params;
        const { campus } = request.query;

        const params: unknown[] = [id];
        let distanceSelect = 'NULL::double precision AS distance_meters';
        if (campus) {
          const coords = CAMPUSES[campus];
          params.push(coords.longitude, coords.latitude);
          distanceSelect = `ST_Distance(l.geom, ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography) AS distance_meters`;
        }

        const result = await deps.db.query<ListingRow>(
          `WITH benchmarks AS (
             SELECT municipality, category,
                    PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY rent_paisa) AS median_rent_paisa
             FROM listings
             WHERE listing_purpose = 'rent'
               AND category IN ('room_flat', 'hostel')
             GROUP BY municipality, category
           )
           SELECT l.id, l.owner_id, l.category, l.listing_purpose, l.area_label, l.road_access,
                  l.title, l.municipality, l.tole_landmark,
                  l.description, l.rent_paisa, l.latitude, l.longitude,
                  l.capture_source, l.photo_path, l.photo_urls, l.details,
                  l.water_supply, l.has_inverter, l.has_bike_parking, l.curfew_time, l.is_rented,
                  u.phone_e164 AS owner_phone_e164,
                  b.median_rent_paisa,
                  ${distanceSelect},
                  l.created_at
           FROM listings l
           JOIN users u ON u.id = l.owner_id
           LEFT JOIN benchmarks b ON b.municipality = l.municipality AND b.category = l.category
           WHERE l.id = $1`,
          params,
        );

        const row = result.rows[0];
        if (!row) {
          return reply.code(404).send({ error: 'Listing not found' });
        }

        return mapListingRow(row, deps.storage);
      },
    );

    app.post(
      '/listings',
      {
        preHandler: requireAuth,
        schema: {
          body: CreateListingBodySchema,
          response: {
            201: ListingResponseSchema,
            400: ErrorResponseSchema,
            401: ErrorResponseSchema,
            409: ErrorResponseSchema,
          },
        },
      },
      async (request, reply) => {
        const authUser = request.user;
        if (!authUser) {
          return reply.code(401).send({ error: 'Unauthorized' });
        }

        const body = request.body;
        const rawPhotoInputs =
          body.photoUrls ??
          body.photosBase64 ??
          (body.photoUrl ? [body.photoUrl] : body.photoBase64 ? [body.photoBase64] : []);

        if (rawPhotoInputs.length > 5) {
          return reply.code(400).send({ error: 'A maximum of 5 photos is allowed per listing.' });
        }

        interface PreparedPhoto {
          buffer: Buffer;
          hash: PerceptualHashResult;
        }

        const preparedPhotos: PreparedPhoto[] = [];

        for (const rawItem of rawPhotoInputs) {
          if (isExternalUrl(rawItem) || rawItem.startsWith('/uploads/')) {
            return reply.code(400).send({
              error: 'Photos must be captured live and uploaded as valid image data.',
            });
          }

          try {
            const optimizedBuffer = await validateAndOptimizePhoto(rawItem);
            const hash = await computeImagePHash(optimizedBuffer);
            preparedPhotos.push({ buffer: optimizedBuffer, hash });
          } catch {
            return reply.code(400).send({ error: 'Invalid image data' });
          }
        }

        const computedHashes = preparedPhotos.map((p) => p.hash);

        // Reject intra-listing duplicate photos (two identical/near-identical shots in one post)
        for (let i = 0; i < computedHashes.length; i++) {
          for (let j = i + 1; j < computedHashes.length; j++) {
            const hA = computedHashes[i]!;
            const hB = computedHashes[j]!;
            if (hammingDistance(hA.bitString, hB.bitString) <= PHASH_DUPLICATE_THRESHOLD) {
              return reply.code(400).send({
                error: 'Duplicate photos detected in the same listing. Please capture distinct angles.',
              });
            }
          }
        }

        // Cross-account anti-fraud pHash check across every submitted photo (#1..#5)
        if (computedHashes.length > 0) {
          const existingHashesRes = await deps.db.query<{
            id: string;
            phash_text: string | null;
            image_phashes: unknown;
          }>(
            `SELECT id, phash::text AS phash_text, image_phashes
             FROM listings
             WHERE owner_id <> $1
               AND (phash IS NOT NULL OR jsonb_array_length(image_phashes) > 0)`,
            [authUser.id],
          );

          for (const existingRow of existingHashesRes.rows) {
            const existingHashes = new Set<string>();
            if (existingRow.phash_text) {
              existingHashes.add(existingRow.phash_text);
            }
            for (const h of extractRawPhotoList(existingRow.image_phashes)) {
              existingHashes.add(h);
            }

            for (const submitted of computedHashes) {
              for (const existingHash of existingHashes) {
                if (hammingDistance(submitted.bitString, existingHash) <= PHASH_DUPLICATE_THRESHOLD) {
                  return reply.code(409).send({
                    error: 'Duplicate room photo detected across another account',
                  });
                }
              }
            }
          }
        }

        const storedPhotoKeys: string[] = [];
        for (const item of preparedPhotos) {
          const saved = await deps.storage.savePhoto(item.buffer, 'jpg');
          storedPhotoKeys.push(saved.storageKey);
        }

        const resolvedToleLandmark =
          body.toleLandmark?.trim() ||
          body.landmark?.trim() ||
          body.details.secondaryAddress?.trim() ||
          `${body.municipality} (GPS Verified)`;

        const primaryPhotoPath = storedPhotoKeys[0] ?? null;
        const primaryHash = computedHashes[0] ?? null;
        const allHashStrings = computedHashes.map((h) => h.bitString);

        const resolvedListingPurpose: ListingPurpose =
          body.listingPurpose ?? (body.category === 'land' ? 'sale' : 'rent');
        const resolvedAreaLabel = body.areaLabel?.trim() || null;
        const resolvedRoadAccess = body.roadAccess?.trim() || null;

        const insertResult = await deps.db.query<Omit<ListingRow, 'owner_phone_e164'>>(
          `INSERT INTO listings (
             owner_id,
             category,
             listing_purpose,
             area_label,
             road_access,
             title,
             municipality,
             tole_landmark,
             description,
             rent_paisa,
             latitude,
             longitude,
             capture_source,
             photo_path,
             photo_urls,
             phash,
              phash_popcount,
              image_phashes,
              details,
              water_supply,
              has_inverter,
              has_bike_parking,
              curfew_time
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb, $16::bit(64), $17, $18::jsonb, $19::jsonb, $20, $21, $22, $23)
            RETURNING id, owner_id, category, listing_purpose, area_label, road_access,
                      title, municipality, tole_landmark,
                      description, rent_paisa, latitude, longitude,
                      capture_source, photo_path, photo_urls, details,
                      water_supply, has_inverter, has_bike_parking, curfew_time, is_rented, created_at`,
          [
            authUser.id,
            body.category,
            resolvedListingPurpose,
            resolvedAreaLabel,
            resolvedRoadAccess,
            body.title,
            body.municipality,
            resolvedToleLandmark,
            body.description,
            body.rentPaisa,
            body.latitude,
            body.longitude,
            body.captureSource,
            primaryPhotoPath,
            JSON.stringify(storedPhotoKeys),
            primaryHash ? primaryHash.bitString : null,
            primaryHash ? primaryHash.popcount : null,
            JSON.stringify(allHashStrings),
            JSON.stringify(body.details),
            body.waterSupply,
            body.hasInverter,
            body.hasBikeParking,
            body.curfewTime ?? null,
          ],
        );

        const row = insertResult.rows[0];
        if (!row) {
          throw new Error('Failed to insert listing');
        }

        const medianRes = await deps.db.query<{ median_rent_paisa: string | number | null }>(
          `SELECT PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY rent_paisa) AS median_rent_paisa
           FROM listings
           WHERE municipality = $1 AND category = $2`,
          [body.municipality, body.category],
        );

        return reply.code(201).send(
          mapListingRow(
            {
              ...row,
              owner_phone_e164: authUser.phoneE164,
              median_rent_paisa: medianRes.rows[0]?.median_rent_paisa ?? body.rentPaisa,
              distance_meters: null,
            },
            deps.storage,
          ),
        );
      },
    );

    app.post(
      '/listings/:id/call',
      {
        preHandler: requireAuth,
        schema: {
          params: ListingParamsSchema,
          response: {
            200: CallListingResponseSchema,
            401: ErrorResponseSchema,
            404: ErrorResponseSchema,
          },
        },
      },
      async (request, reply) => {
        const authUser = request.user;
        if (!authUser) {
          return reply.code(401).send({ error: 'Unauthorized' });
        }

        const { id } = request.params;
        const result = await deps.db.query<{ id: string; phone_e164: string }>(
          `SELECT l.id, u.phone_e164
           FROM listings l
           JOIN users u ON u.id = l.owner_id
           WHERE l.id = $1`,
          [id],
        );

        const row = result.rows[0];
        if (!row) {
          return reply.code(404).send({ error: 'Listing not found' });
        }

        await deps.db.query(
          `INSERT INTO call_logs (listing_id, caller_id)
           VALUES ($1, $2)`,
          [row.id, authUser.id],
        );

        return {
          dialUri: `tel:${row.phone_e164}`,
          maskedPhone: maskPhone(row.phone_e164),
        };
      },
    );

    app.get(
      '/listings/:id/contact',
      {
        preHandler: requireAuth,
        schema: {
          params: ListingParamsSchema,
          response: {
            200: ListingContactResponseSchema,
            401: ErrorResponseSchema,
            404: ErrorResponseSchema,
            429: z.object({
              error: z.string(),
              message: z.string(),
              retryAfterSeconds: z.number().int().positive(),
            }),
          },
        },
      },
      async (request, reply) => {
        const authUser = request.user;
        if (!authUser) {
          return reply.code(401).send({ error: 'Unauthorized' });
        }

        const limit = contactLimiter.consume(authUser.id);
        if (!limit.allowed) {
          reply.header('Retry-After', String(limit.retryAfterSeconds));
          return reply.code(429).send({
            error: 'RATE_LIMIT_EXCEEDED',
            message: 'Too many contact reveals. Please try again later.',
            retryAfterSeconds: limit.retryAfterSeconds,
          });
        }

        const { id } = request.params;
        const result = await deps.db.query<{
          id: string;
          phone_e164: string;
          full_name: string | null;
        }>(
          `SELECT l.id, u.phone_e164, u.full_name
           FROM listings l
           JOIN users u ON l.owner_id = u.id
           WHERE l.id = $1`,
          [id],
        );

        const row = result.rows[0];
        if (!row) {
          return reply.code(404).send({ error: 'Listing not found' });
        }

        return {
          listingId: row.id,
          ownerName: row.full_name ?? null,
          phoneE164: row.phone_e164,
          phoneDisplay: formatPhoneDisplay(row.phone_e164),
        };
      },
    );

    app.patch(
      '/listings/:id',
      {
        preHandler: requireAuth,
        schema: {
          params: ListingParamsSchema,
          body: UpdateListingBodySchema,
          response: {
            200: ListingResponseSchema,
            400: ErrorResponseSchema,
            401: ErrorResponseSchema,
            403: ErrorResponseSchema,
            404: ErrorResponseSchema,
          },
        },
      },
      async (request, reply) => {
        const authUser = request.user;
        if (!authUser) {
          return reply.code(401).send({ error: 'Unauthorized' });
        }

        const { id } = request.params;
        const body = request.body;

        const existingResult = await deps.db.query<{
          id: string;
          owner_id: string;
          municipality: Municipality;
          category: ListingCategory;
          tole_landmark: string;
          details: unknown;
        }>(
          `SELECT id, owner_id, municipality, category, tole_landmark, details
           FROM listings
           WHERE id = $1`,
          [id],
        );

        const existing = existingResult.rows[0];
        if (!existing) {
          return reply.code(404).send({ error: 'Listing not found' });
        }

        if (existing.owner_id !== authUser.id) {
          return reply.code(403).send({ error: 'Only the listing owner can edit this listing' });
        }

        const sets: string[] = [];
        const params: unknown[] = [];

        if (body.title !== undefined) {
          params.push(body.title);
          sets.push(`title = $${params.length}`);
        }
        if (body.listingPurpose !== undefined) {
          params.push(body.listingPurpose);
          sets.push(`listing_purpose = $${params.length}`);
        }
        if (body.areaLabel !== undefined) {
          params.push(body.areaLabel?.trim() || null);
          sets.push(`area_label = $${params.length}`);
        }
        if (body.roadAccess !== undefined) {
          params.push(body.roadAccess?.trim() || null);
          sets.push(`road_access = $${params.length}`);
        }

        const resolvedRentPaisa =
          body.rentPaisa !== undefined
            ? body.rentPaisa
            : body.price !== undefined
              ? body.price * 100
              : undefined;
        if (resolvedRentPaisa !== undefined) {
          params.push(resolvedRentPaisa);
          sets.push(`rent_paisa = $${params.length}`);
        }

        if (body.description !== undefined) {
          params.push(body.description);
          sets.push(`description = $${params.length}`);
        }

        if (body.secondaryAddress !== undefined) {
          const trimmedAddr = body.secondaryAddress.trim();
          const currentDetails = normalizeListingDetails(existing.details);
          const nextDetails: ListingDetails = {
            ...currentDetails,
            secondaryAddress: trimmedAddr.length > 0 ? trimmedAddr : undefined,
          };
          params.push(JSON.stringify(nextDetails));
          sets.push(`details = $${params.length}::jsonb`);

          if (trimmedAddr.length >= 2) {
            params.push(trimmedAddr);
            sets.push(`tole_landmark = $${params.length}`);
          }
        }

        if (body.isRented !== undefined) {
          params.push(body.isRented);
          sets.push(`is_rented = $${params.length}`);
        }
        if (body.waterSupply !== undefined) {
          params.push(body.waterSupply);
          sets.push(`water_supply = $${params.length}`);
        }
        if (body.hasInverter !== undefined) {
          params.push(body.hasInverter);
          sets.push(`has_inverter = $${params.length}`);
        }
        if (body.hasBikeParking !== undefined) {
          params.push(body.hasBikeParking);
          sets.push(`has_bike_parking = $${params.length}`);
        }
        if (body.curfewTime !== undefined) {
          params.push(body.curfewTime);
          sets.push(`curfew_time = $${params.length}`);
        }

        sets.push(`updated_at = NOW()`);
        params.push(id, authUser.id);
        const idParam = params.length - 1;
        const ownerParam = params.length;

        const updatedRes = await deps.db.query<Omit<ListingRow, 'owner_phone_e164'>>(
          `UPDATE listings
           SET ${sets.join(', ')}
           WHERE id = $${idParam} AND owner_id = $${ownerParam}
           RETURNING id, owner_id, category, listing_purpose, area_label, road_access,
                     title, municipality, tole_landmark,
                     description, rent_paisa, latitude, longitude,
                     capture_source, photo_path, photo_urls, details,
                     water_supply, has_inverter, has_bike_parking, curfew_time, is_rented, created_at`,
          params,
        );

        const updatedRow = updatedRes.rows[0];
        if (!updatedRow) {
          return reply.code(404).send({ error: 'Listing not found' });
        }

        const medianRes = await deps.db.query<{ median_rent_paisa: string | number | null }>(
          `SELECT PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY rent_paisa) AS median_rent_paisa
           FROM listings
           WHERE municipality = $1 AND category = $2`,
          [existing.municipality, existing.category],
        );

        return mapListingRow(
          {
            ...updatedRow,
            owner_phone_e164: authUser.phoneE164,
            median_rent_paisa: medianRes.rows[0]?.median_rent_paisa ?? updatedRow.rent_paisa,
            distance_meters: null,
          },
          deps.storage,
        );
      },
    );

    app.delete(
      '/listings/:id',
      {
        preHandler: requireAuth,
        schema: {
          params: ListingParamsSchema,
          response: {
            200: DeleteListingResponseSchema,
            401: ErrorResponseSchema,
            403: ErrorResponseSchema,
            404: ErrorResponseSchema,
          },
        },
      },
      async (request, reply) => {
        const authUser = request.user;
        if (!authUser) {
          return reply.code(401).send({ error: 'Unauthorized' });
        }

        const { id } = request.params;
        const existingResult = await deps.db.query<{
          id: string;
          owner_id: string;
          photo_path: string | null;
          photo_urls: unknown;
        }>(
          `SELECT id, owner_id, photo_path, photo_urls
           FROM listings
           WHERE id = $1`,
          [id],
        );

        const existing = existingResult.rows[0];
        if (!existing) {
          return reply.code(404).send({ error: 'Listing not found' });
        }

        if (existing.owner_id !== authUser.id) {
          return reply.code(403).send({ error: 'Only the listing owner can delete this listing' });
        }

        const client = deps.db.connect ? await deps.db.connect() : deps.db;
        const release =
          'release' in client && typeof client.release === 'function'
            ? () => client.release()
            : undefined;

        try {
          await client.query('BEGIN');
          await client.query(`DELETE FROM call_logs WHERE listing_id = $1`, [id]);
          await client.query(`DELETE FROM listings WHERE id = $1 AND owner_id = $2`, [
            id,
            authUser.id,
          ]);
          await client.query('COMMIT');
        } catch (err) {
          try {
            await client.query('ROLLBACK');
          } catch {
            // Ignore rollback errors
          }
          throw err;
        } finally {
          release?.();
        }

        const photoKeys = new Set<string>(extractRawPhotoList(existing.photo_urls));
        if (existing.photo_path) {
          photoKeys.add(existing.photo_path);
        }
        await Promise.all([...photoKeys].map((key) => deps.storage.deletePhoto(key)));

        return {
          deleted: true as const,
          id,
        };
      },
    );
  };
}
