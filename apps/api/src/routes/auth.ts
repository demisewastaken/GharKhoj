import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { createRequireAuth } from '../plugins/auth.js';
import {
  RequestOtpBodySchema,
  RequestOtpResponseSchema,
  UpdateProfileBodySchema,
  UpdateProfileResponseSchema,
  UserProfileSchema,
  VerifyOtpBodySchema,
  VerifyOtpResponseSchema,
} from '../schemas/auth.js';
import {
  type OtpService,
  OtpVerificationError,
  type QueryableDb,
  type UserRecord,
} from '../services/otp.js';
import type { MediaStorageService } from '../services/storage.js';
import { signAccessToken } from '../utils/jwt.js';
import { maskPhone } from '../utils/phone.js';
import { SlidingWindowRateLimiter } from '../utils/rate-limit.js';

const OTP_COOLDOWN_SECONDS = 60;

const ErrorResponseSchema = z.object({
  error: z.string(),
  code: z.string().optional(),
  message: z.string().optional(),
  retryAfterSeconds: z.number().int().positive().optional(),
});

const DeleteAccountResponseSchema = z.object({
  deleted: z.literal(true),
  userId: z.string().uuid(),
});

function serializeUserProfile(user: UserRecord) {
  const masked = maskPhone(user.phone_e164);
  return {
    id: user.id,
    phoneE164: user.phone_e164,
    maskedPhone: masked,
    phoneMasked: masked,
    fullName: user.full_name,
    createdAt:
      user.created_at instanceof Date ? user.created_at.toISOString() : String(user.created_at),
  };
}

export interface OtpCooldownRedisClient {
  ttl: (key: string) => Promise<number>;
  set: (key: string, value: string, options?: { EX?: number }) => Promise<unknown>;
}

class OtpCooldownStore {
  private readonly memoryExpiresAt = new Map<string, number>();

  constructor(
    private readonly redis?: OtpCooldownRedisClient,
    private readonly cooldownSeconds = OTP_COOLDOWN_SECONDS,
  ) {}

  private key(phoneE164: string): string {
    return `otp:cooldown:${phoneE164}`;
  }

  async getRemainingSeconds(phoneE164: string): Promise<number> {
    const cacheKey = this.key(phoneE164);

    if (this.redis) {
      try {
        const ttl = await this.redis.ttl(cacheKey);
        if (ttl > 0) {
          return ttl;
        }
      } catch {
        // Fall back to in-memory map if Redis is unavailable
      }
    }

    const expiresAt = this.memoryExpiresAt.get(cacheKey);
    if (!expiresAt) {
      return 0;
    }

    const remainingMs = expiresAt - Date.now();
    if (remainingMs <= 0) {
      this.memoryExpiresAt.delete(cacheKey);
      return 0;
    }

    return Math.ceil(remainingMs / 1000);
  }

  async startCooldown(phoneE164: string): Promise<number> {
    const cacheKey = this.key(phoneE164);
    this.memoryExpiresAt.set(cacheKey, Date.now() + this.cooldownSeconds * 1000);

    if (this.redis) {
      try {
        await this.redis.set(cacheKey, '1', { EX: this.cooldownSeconds });
      } catch {
        // In-memory cooldown remains active even if Redis is unavailable
      }
    }

    return this.cooldownSeconds;
  }
}

interface TransactionalDb extends QueryableDb {
  connect?: () => Promise<QueryableDb & { release: () => void }>;
}

export interface AuthRoutesDeps {
  db: TransactionalDb;
  otpService: OtpService;
  storage: MediaStorageService;
  jwtSecret: string;
  otpRateLimiter?: SlidingWindowRateLimiter;
  otpCooldownRedis?: OtpCooldownRedisClient;
}

export function createAuthRoutes(deps: AuthRoutesDeps): FastifyPluginAsync {
  const phoneLimiter = deps.otpRateLimiter ?? new SlidingWindowRateLimiter(5, 10 * 60 * 1000);
  const ipLimiter = new SlidingWindowRateLimiter(30, 10 * 60 * 1000);
  const cooldownStore = new OtpCooldownStore(deps.otpCooldownRedis, OTP_COOLDOWN_SECONDS);
  const requireAuth = createRequireAuth(deps.jwtSecret);

  return async (fastify) => {
    const app = fastify.withTypeProvider<ZodTypeProvider>();

    for (const otpPath of ['/auth/request-otp', '/auth/otp/request'] as const) {
      app.post(
        otpPath,
        {
          schema: {
            body: RequestOtpBodySchema,
            response: {
              200: RequestOtpResponseSchema,
              429: ErrorResponseSchema,
            },
          },
        },
        async (request, reply) => {
          const { phoneE164 } = request.body;

          const remaining = await cooldownStore.getRemainingSeconds(phoneE164);
          if (remaining > 0) {
            reply.header('Retry-After', String(remaining));
            return reply.code(429).send({
              error: 'OTP_COOLDOWN',
              message: `Please wait ${remaining} seconds before requesting another OTP.`,
              retryAfterSeconds: remaining,
            });
          }

          const phoneCheck = phoneLimiter.consume(`phone:${phoneE164}`);
          const ipCheck = ipLimiter.consume(`ip:${request.ip}`);

          if (!phoneCheck.allowed || !ipCheck.allowed) {
            const retryAfter = Math.max(phoneCheck.retryAfterSeconds, ipCheck.retryAfterSeconds);
            reply.header('Retry-After', String(retryAfter));
            return reply.code(429).send({
              error: 'RATE_LIMITED',
              message: `Too many OTP requests. Retry in ${retryAfter}s.`,
              retryAfterSeconds: retryAfter,
            });
          }

          const result = await deps.otpService.requestOtp(phoneE164);
          const retryAfterSeconds = await cooldownStore.startCooldown(phoneE164);

          return {
            ok: true as const,
            ...result,
            retryAfterSeconds,
          };
        },
      );
    }

    app.post(
      '/auth/verify-otp',
      {
        schema: {
          body: VerifyOtpBodySchema,
          response: {
            200: VerifyOtpResponseSchema,
            400: ErrorResponseSchema,
            401: ErrorResponseSchema,
            410: ErrorResponseSchema,
            429: ErrorResponseSchema,
          },
        },
      },
      async (request, reply) => {
        const { phoneE164, code, fullName } = request.body;

        try {
          const user = await deps.otpService.verifyOtp(phoneE164, code, fullName);

          const token = await signAccessToken(
            { id: user.id, phoneE164: user.phone_e164 },
            deps.jwtSecret,
          );

          return {
            token,
            user: serializeUserProfile(user),
          };
        } catch (err) {
          if (err instanceof OtpVerificationError) {
            const payload = {
              error: err.message,
              ...(err.code ? { code: err.code } : {}),
            };
            if (err.statusCode === 429) {
              return reply.code(429).send(payload);
            }
            if (err.statusCode === 410) {
              return reply.code(410).send(payload);
            }
            if (err.statusCode === 400) {
              return reply.code(400).send(payload);
            }
            return reply.code(401).send(payload);
          }
          throw err;
        }
      },
    );

    app.get(
      '/auth/me',
      {
        preHandler: requireAuth,
        schema: {
          response: {
            200: UserProfileSchema,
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

        const result = await deps.db.query<UserRecord>(
          `SELECT id, phone_e164, full_name, created_at
           FROM users
           WHERE id = $1`,
          [authUser.id],
        );

        const user = result.rows[0];
        if (!user) {
          return reply.code(404).send({ error: 'User not found' });
        }

        return serializeUserProfile(user);
      },
    );

    app.patch(
      '/auth/me',
      {
        preHandler: requireAuth,
        schema: {
          body: UpdateProfileBodySchema,
          response: {
            200: UpdateProfileResponseSchema,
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

        const { fullName } = request.body;
        const result = await deps.db.query<UserRecord>(
          `UPDATE users
           SET full_name = $1
           WHERE id = $2
           RETURNING id, phone_e164, full_name, created_at`,
          [fullName, authUser.id],
        );

        const updated = result.rows[0];
        if (!updated) {
          return reply.code(404).send({ error: 'User not found' });
        }

        return {
          user: serializeUserProfile(updated),
        };
      },
    );

    app.delete(
      '/auth/me',
      {
        preHandler: requireAuth,
        schema: {
          response: {
            200: DeleteAccountResponseSchema,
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

        const client = deps.db.connect ? await deps.db.connect() : deps.db;
        const release = 'release' in client && typeof client.release === 'function' ? () => client.release() : undefined;

        let photoPaths: string[] = [];
        try {
          await client.query('BEGIN');

          const userCheck = await client.query<{ id: string; phone_e164: string }>(
            `SELECT id, phone_e164 FROM users WHERE id = $1`,
            [authUser.id],
          );
          const existingUser = userCheck.rows[0];
          if (!existingUser) {
            await client.query('ROLLBACK');
            return reply.code(404).send({ error: 'User not found' });
          }

          const photosResult = await client.query<{
            photo_path: string | null;
            photo_urls: unknown;
          }>(
            `SELECT photo_path, photo_urls FROM listings WHERE owner_id = $1`,
            [authUser.id],
          );
          const uniquePhotoPaths = new Set<string>();
          for (const row of photosResult.rows) {
            if (row.photo_path) {
              uniquePhotoPaths.add(row.photo_path);
            }
            if (Array.isArray(row.photo_urls)) {
              for (const entry of row.photo_urls) {
                if (typeof entry === 'string' && entry.trim()) {
                  uniquePhotoPaths.add(entry);
                }
              }
            }
          }
          photoPaths = [...uniquePhotoPaths];

          await client.query(
            `DELETE FROM call_logs
             WHERE caller_id = $1
                OR listing_id IN (SELECT id FROM listings WHERE owner_id = $1)`,
            [authUser.id],
          );

          await client.query(`DELETE FROM listings WHERE owner_id = $1`, [authUser.id]);
          await client.query(`DELETE FROM otp_codes WHERE phone_e164 = $1`, [
            existingUser.phone_e164,
          ]);
          await client.query(`DELETE FROM users WHERE id = $1`, [authUser.id]);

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

        await Promise.all(photoPaths.map((photoPath) => deps.storage.deletePhoto(photoPath)));

        return {
          deleted: true as const,
          userId: authUser.id,
        };
      },
    );
  };
}
