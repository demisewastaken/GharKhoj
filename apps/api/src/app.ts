import path from 'node:path';
import cors from '@fastify/cors';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { z } from 'zod';

import { createPool, ensureListingsSchema } from './db/pool.js';
import type { AppEnv } from './env.js';
import { createAuthRoutes } from './routes/auth.js';
import { createHealthRoute } from './routes/health.js';
import { createListingsRoutes } from './routes/listings.js';
import { OtpService, type QueryableDb } from './services/otp.js';
import { MediaStorageService } from './services/storage.js';
import type { SlidingWindowRateLimiter } from './utils/rate-limit.js';

export interface AppContext {
  app: FastifyInstance;
  db: QueryableDb;
  storage: MediaStorageService;
}

export interface BuildAppOptions {
  db?: QueryableDb;
  storage?: MediaStorageService;
  otpRateLimiter?: SlidingWindowRateLimiter;
}

const UploadParamsSchema = z.object({
  filename: z.string().regex(/^[a-f0-9-]+\.(jpg|jpeg|png)$/i),
});

const DEFAULT_ALLOWED_ORIGINS = ['https://gharkhoj-client.vercel.app'] as const;
const LOCALHOST_ORIGIN_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

export function parseCorsOrigin(rawOrigins?: string): true | string[] {
  const trimmed = rawOrigins?.trim() ?? '';
  if (!trimmed || trimmed === '*') {
    return true;
  }
  const origins = trimmed
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return origins.length > 0 ? origins : true;
}

export function isAllowedOrigin(
  origin: string | undefined,
  rawOrigins: string | undefined,
  nodeEnv: AppEnv['NODE_ENV'],
): boolean {
  // Native mobile clients (Android .apk, iOS), curl, and health probes omit Origin
  if (!origin) {
    return true;
  }

  if (LOCALHOST_ORIGIN_REGEX.test(origin)) {
    return true;
  }

  const parsed = parseCorsOrigin(rawOrigins);
  if (parsed === true) {
    if (nodeEnv !== 'production') {
      return true;
    }
    return (DEFAULT_ALLOWED_ORIGINS as readonly string[]).includes(origin);
  }

  return parsed.includes(origin) || (DEFAULT_ALLOWED_ORIGINS as readonly string[]).includes(origin);
}

export async function buildApp(env: AppEnv, options: BuildAppOptions = {}): Promise<AppContext> {
  const app = Fastify({
    logger: env.NODE_ENV !== 'test',
    bodyLimit: 25 * 1024 * 1024,
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error.validation) {
      return reply.code(400).send({
        error: 'Validation error',
        message: error.message,
      });
    }

    const status = error.statusCode ?? 500;
    if (status < 500) {
      return reply.code(status).send({
        error: error.message,
      });
    }

    request.log.error(error);
    return reply.code(500).send({
      error: 'Internal server error',
    });
  });

  await app.register(cors, {
    origin: (origin, callback) => {
      callback(null, isAllowedOrigin(origin, env.CORS_ORIGINS, env.NODE_ENV));
    },
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  const ownedPool = options.db
    ? null
    : createPool(env.DATABASE_URL, env.DATABASE_SSL === 'true');
  const db: QueryableDb = options.db ?? ownedPool!;
  const uploadDir = path.resolve(env.UPLOAD_DIR);

  const storage =
    options.storage ??
    new MediaStorageService({
      uploadDir,
      db,
      s3: {
        bucket: env.S3_BUCKET,
        endpoint: env.S3_ENDPOINT,
        region: env.S3_REGION,
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
        publicBaseUrl: env.S3_PUBLIC_BASE_URL,
      },
    });

  if (ownedPool) {
    app.addHook('onClose', async () => {
      await ownedPool.end();
    });
  }

  await ensureListingsSchema(db, { seedDefaults: env.NODE_ENV !== 'test' });

  const otpService = new OtpService(db, {
    hashSecret: env.JWT_SECRET,
    whatsappAccessToken: env.WHATSAPP_ACCESS_TOKEN,
    whatsappPhoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
    whatsappTemplateName: env.WHATSAPP_OTP_TEMPLATE,
    nodeEnv: env.NODE_ENV,
  });

  const otpCleanupInterval = setInterval(() => {
    void otpService.purgeExpiredOtps().catch(() => {
      // Non-fatal periodic cleanup of expired OTP rows
    });
  }, 60_000);
  otpCleanupInterval.unref();

  app.addHook('onClose', async () => {
    clearInterval(otpCleanupInterval);
  });

  await app.register(createHealthRoute(db));
  await app.register(
    createAuthRoutes({
      db,
      otpService,
      storage,
      jwtSecret: env.JWT_SECRET,
      otpRateLimiter: options.otpRateLimiter,
    }),
    { prefix: '/api/v1' },
  );
  await app.register(
    createListingsRoutes({
      db,
      storage,
      jwtSecret: env.JWT_SECRET,
    }),
    { prefix: '/api/v1' },
  );

  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  typedApp.get(
    '/uploads/:filename',
    {
      schema: {
        params: UploadParamsSchema,
      },
    },
    async (request, reply) => {
      const loaded = await storage.loadPhoto(request.params.filename);
      if (!loaded) {
        return reply.code(404).send({ error: 'Photo not found' });
      }
      reply.header('Cache-Control', 'public, max-age=31536000, immutable');
      return reply.type(loaded.contentType).send(loaded.data);
    },
  );

  return { app, db, storage };
}
