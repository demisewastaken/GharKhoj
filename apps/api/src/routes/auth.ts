import crypto from 'node:crypto';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { createRequireAuth } from '../plugins/auth.js';
import {
  RequestOtpBodySchema,
  RequestOtpResponseSchema,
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

const ErrorResponseSchema = z.object({
  error: z.string(),
});

const DeleteAccountResponseSchema = z.object({
  deleted: z.literal(true),
  userId: z.string().uuid(),
});

interface TransactionalDb extends QueryableDb {
  connect?: () => Promise<QueryableDb & { release: () => void }>;
}

export interface AuthRoutesDeps {
  db: TransactionalDb;
  otpService: OtpService;
  storage: MediaStorageService;
  jwtSecret: string;
  demoReviewerPhone?: string;
  demoReviewerOtp?: string;
  otpRateLimiter?: SlidingWindowRateLimiter;
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createAuthRoutes(deps: AuthRoutesDeps): FastifyPluginAsync {
  const phoneLimiter = deps.otpRateLimiter ?? new SlidingWindowRateLimiter(5, 10 * 60 * 1000);
  const ipLimiter = new SlidingWindowRateLimiter(30, 10 * 60 * 1000);
  const requireAuth = createRequireAuth(deps.jwtSecret);

  const demoPhone = deps.demoReviewerPhone?.trim() ?? '';
  const demoOtp = deps.demoReviewerOtp?.trim() ?? '';
  const isDemoReviewerConfigured = Boolean(demoPhone && demoOtp);

  return async (fastify) => {
    const app = fastify.withTypeProvider<ZodTypeProvider>();

    app.post(
      '/auth/request-otp',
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
        const phoneCheck = phoneLimiter.consume(`phone:${phoneE164}`);
        const ipCheck = ipLimiter.consume(`ip:${request.ip}`);

        if (!phoneCheck.allowed || !ipCheck.allowed) {
          const retryAfter = Math.max(phoneCheck.retryAfterSeconds, ipCheck.retryAfterSeconds);
          reply.header('Retry-After', String(retryAfter));
          return reply.code(429).send({
            error: `Too many OTP requests. Retry in ${retryAfter}s.`,
          });
        }

        if (isDemoReviewerConfigured && phoneE164 === demoPhone) {
          return {
            ok: true as const,
            delivery: 'dev' as const,
            expiresInSeconds: 300,
          };
        }

        const result = await deps.otpService.requestOtp(phoneE164);
        return {
          ok: true as const,
          ...result,
        };
      },
    );

    app.post(
      '/auth/verify-otp',
      {
        schema: {
          body: VerifyOtpBodySchema,
          response: {
            200: VerifyOtpResponseSchema,
            401: ErrorResponseSchema,
            429: ErrorResponseSchema,
          },
        },
      },
      async (request, reply) => {
        const { phoneE164, code, fullName } = request.body;

        try {
          let user: UserRecord;

          if (isDemoReviewerConfigured && phoneE164 === demoPhone) {
            if (!safeEqualStrings(code, demoOtp)) {
              return reply.code(401).send({ error: 'Invalid OTP code' });
            }
            const trimmedName = fullName?.trim() ? fullName.trim() : 'Play Store Reviewer';
            const userResult = await deps.db.query<UserRecord>(
              `INSERT INTO users (phone_e164, full_name)
               VALUES ($1, $2)
               ON CONFLICT (phone_e164)
               DO UPDATE SET full_name = COALESCE(EXCLUDED.full_name, users.full_name)
               RETURNING id, phone_e164, full_name, created_at`,
              [phoneE164, trimmedName],
            );
            const demoUser = userResult.rows[0];
            if (!demoUser) {
              throw new Error('Failed to create or load demo reviewer user');
            }
            user = demoUser;
          } else {
            user = await deps.otpService.verifyOtp(phoneE164, code, fullName);
          }

          const token = await signAccessToken(
            { id: user.id, phoneE164: user.phone_e164 },
            deps.jwtSecret,
          );

          return {
            token,
            user: {
              id: user.id,
              phoneE164: user.phone_e164,
              maskedPhone: maskPhone(user.phone_e164),
              fullName: user.full_name,
              createdAt:
                user.created_at instanceof Date
                  ? user.created_at.toISOString()
                  : String(user.created_at),
            },
          };
        } catch (err) {
          if (err instanceof OtpVerificationError) {
            if (err.statusCode === 429) {
              return reply.code(429).send({ error: err.message });
            }
            return reply.code(401).send({ error: err.message });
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

        return {
          id: user.id,
          phoneE164: user.phone_e164,
          maskedPhone: maskPhone(user.phone_e164),
          fullName: user.full_name,
          createdAt:
            user.created_at instanceof Date ? user.created_at.toISOString() : String(user.created_at),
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

          const photosResult = await client.query<{ photo_path: string | null }>(
            `SELECT photo_path FROM listings WHERE owner_id = $1`,
            [authUser.id],
          );
          photoPaths = photosResult.rows
            .map((r) => r.photo_path)
            .filter((p): p is string => Boolean(p));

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
