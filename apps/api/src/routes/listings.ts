import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { createRequireAuth } from '../plugins/auth.js';
import {
  CallListingResponseSchema,
  CreateListingBodySchema,
  DeleteListingResponseSchema,
  ListingDetailQuerySchema,
  ListingDetailsSchema,
  ListListingsQuerySchema,
  ListingParamsSchema,
  ListingSchema,
  type Listing,
  type ListingCategory,
  type ListingDetails,
  type Municipality,
} from '../schemas/listing.js';
import type { QueryableDb } from '../services/otp.js';
import type { MediaStorageService } from '../services/storage.js';
import {
  CAMPUSES,
  computePriceSignal,
  estimateWalkMinutesFromMeters,
  maxStraightLineMetersForWalk,
} from '../utils/campuses.js';
import { computeImagePHash } from '../utils/phash.js';
import { maskPhone } from '../utils/phone.js';

interface ListingRow {
  id: string;
  owner_id: string;
  category: ListingCategory;
  title: string;
  municipality: Municipality;
  tole_landmark: string;
  description: string;
  rent_paisa: string;
  latitude: number;
  longitude: number;
  capture_source: 'camera';
  photo_path: string | null;
  details?: unknown;
  owner_phone_e164: string;
  median_rent_paisa?: string | number | null;
  distance_meters?: number | string | null;
  created_at: Date | string;
}

function normalizeListingDetails(raw: unknown): ListingDetails {
  const parsed = ListingDetailsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : { amenities: [] };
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

  return {
    id: row.id,
    ownerId: row.owner_id,
    category: row.category,
    title: row.title,
    municipality: row.municipality,
    toleLandmark: row.tole_landmark,
    description: row.description,
    rentPaisa,
    latitude: row.latitude,
    longitude: row.longitude,
    captureSource: row.capture_source,
    photoUrl: storage.resolvePublicUrl(row.photo_path),
    maskedPhone: maskPhone(row.owner_phone_e164),
    priceSignal: computePriceSignal(rentPaisa, medianParsed),
    estimatedWalkMinutes:
      distanceParsed !== null && Number.isFinite(distanceParsed)
        ? estimateWalkMinutesFromMeters(distanceParsed)
        : null,
    details: normalizeListingDetails(row.details),
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

const ErrorResponseSchema = z.object({
  error: z.string(),
});

function decodeBase64Photo(rawBase64: string): Buffer {
  const cleaned = rawBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
  const buffer = Buffer.from(cleaned, 'base64');
  if (buffer.byteLength === 0) {
    throw new Error('Empty image payload');
  }
  return buffer;
}

interface TransactionalDb extends QueryableDb {
  connect?: () => Promise<QueryableDb & { release: () => void }>;
}

export interface ListingsRoutesDeps {
  db: TransactionalDb;
  storage: MediaStorageService;
  jwtSecret: string;
}

export function createListingsRoutes(deps: ListingsRoutesDeps): FastifyPluginAsync {
  const requireAuth = createRequireAuth(deps.jwtSecret);

  return async (fastify) => {
    const app = fastify.withTypeProvider<ZodTypeProvider>();

    app.get(
      '/listings',
      {
        schema: {
          querystring: ListListingsQuerySchema,
          response: {
            200: z.object({
              items: z.array(ListingSchema),
            }),
          },
        },
      },
      async (request) => {
        const { category, municipality, maxRentPaisa, q, campus, maxWalkMinutes, limit, offset } =
          request.query;
        const conditions: string[] = [];
        const params: unknown[] = [];

        let distanceSelect = 'NULL::double precision AS distance_meters';
        let orderByClause = 'l.created_at DESC';

        if (campus) {
          const coords = CAMPUSES[campus];
          params.push(coords.longitude, coords.latitude);
          const lngParam = params.length - 1;
          const latParam = params.length;
          distanceSelect = `ST_Distance(l.geom, ST_SetSRID(ST_MakePoint($${lngParam}, $${latParam}), 4326)::geography) AS distance_meters`;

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
             GROUP BY municipality, category
           )
           SELECT l.id, l.owner_id, l.category, l.title, l.municipality, l.tole_landmark,
                  l.description, l.rent_paisa, l.latitude, l.longitude,
                  l.capture_source, l.photo_path, l.details, u.phone_e164 AS owner_phone_e164,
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
      '/listings/mine',
      {
        preHandler: requireAuth,
        schema: {
          response: {
            200: z.object({
              items: z.array(ListingSchema),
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
             GROUP BY municipality, category
           )
           SELECT l.id, l.owner_id, l.category, l.title, l.municipality, l.tole_landmark,
                  l.description, l.rent_paisa, l.latitude, l.longitude,
                  l.capture_source, l.photo_path, l.details, u.phone_e164 AS owner_phone_e164,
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
      '/listings/:id',
      {
        schema: {
          params: ListingParamsSchema,
          querystring: ListingDetailQuerySchema,
          response: {
            200: ListingSchema,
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
             GROUP BY municipality, category
           )
           SELECT l.id, l.owner_id, l.category, l.title, l.municipality, l.tole_landmark,
                  l.description, l.rent_paisa, l.latitude, l.longitude,
                  l.capture_source, l.photo_path, l.details, u.phone_e164 AS owner_phone_e164,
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
            201: ListingSchema,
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
        let photoBuffer: Buffer | null = null;
        let phashBits: string | null = null;
        let phashPopcount: number | null = null;

        if (body.photoBase64) {
          try {
            photoBuffer = decodeBase64Photo(body.photoBase64);
            const hash = await computeImagePHash(photoBuffer);
            phashBits = hash.bitString;
            phashPopcount = hash.popcount;
          } catch {
            return reply.code(400).send({ error: 'Invalid image data' });
          }

          const duplicateCheck = await deps.db.query<{ id: string }>(
            `SELECT id
             FROM listings
             WHERE owner_id <> $1
               AND phash IS NOT NULL
               AND bit_count(phash # $2::bit(64)) <= 8
             LIMIT 1`,
            [authUser.id, phashBits],
          );

          if (duplicateCheck.rows.length > 0) {
            return reply.code(409).send({
              error: 'Duplicate room photo detected across another account',
            });
          }
        }

        const storedPhoto = photoBuffer ? await deps.storage.savePhoto(photoBuffer, 'jpg') : null;

        const resolvedToleLandmark =
          body.toleLandmark?.trim() ||
          body.landmark?.trim() ||
          body.details.secondaryAddress?.trim() ||
          `${body.municipality} (GPS Verified)`;

        const insertResult = await deps.db.query<Omit<ListingRow, 'owner_phone_e164'>>(
          `INSERT INTO listings (
             owner_id,
             category,
             title,
             municipality,
             tole_landmark,
             description,
             rent_paisa,
             latitude,
             longitude,
             capture_source,
             photo_path,
             phash,
             phash_popcount,
             details
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::bit(64), $13, $14::jsonb)
           RETURNING id, owner_id, category, title, municipality, tole_landmark,
                     description, rent_paisa, latitude, longitude,
                     capture_source, photo_path, details, created_at`,
          [
            authUser.id,
            body.category,
            body.title,
            body.municipality,
            resolvedToleLandmark,
            body.description,
            body.rentPaisa,
            body.latitude,
            body.longitude,
            body.captureSource,
            storedPhoto ? storedPhoto.storageKey : null,
            phashBits,
            phashPopcount,
            JSON.stringify(body.details),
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
        }>(
          `SELECT id, owner_id, photo_path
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

        await deps.storage.deletePhoto(existing.photo_path);

        return {
          deleted: true as const,
          id,
        };
      },
    );
  };
}
