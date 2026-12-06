import { readFile } from 'node:fs/promises';
import path from 'node:path';
import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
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

export async function buildApp(env: AppEnv, options: BuildAppOptions = {}): Promise<AppContext> {
  const app = Fastify({
    logger: env.NODE_ENV !== 'test',
    bodyLimit: 25 * 1024 * 1024,
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(cors, {
    origin: parseCorsOrigin(env.CORS_ORIGINS),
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

  await ensureListingsSchema(db);

  const otpService = new OtpService(db, {
    hashSecret: env.JWT_SECRET,
    whatsappAccessToken: env.WHATSAPP_ACCESS_TOKEN,
    whatsappPhoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
    whatsappTemplateName: env.WHATSAPP_OTP_TEMPLATE,
    nodeEnv: env.NODE_ENV,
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
      const safeName = path.basename(request.params.filename);
      const filePath = path.join(uploadDir, safeName);
      try {
        const data = await readFile(filePath);
        const contentType = safeName.toLowerCase().endsWith('.png')
          ? 'image/png'
          : 'image/jpeg';
        return reply.type(contentType).send(data);
      } catch {
        return reply.code(404).send({ error: 'Photo not found' });
      }
    },
  );

  return { app, db, storage };
}
