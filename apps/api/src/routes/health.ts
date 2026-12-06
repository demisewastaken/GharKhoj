import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { checkDatabaseHealth } from '../db/pool.js';
import type { QueryableDb } from '../services/otp.js';

const HealthQuerySchema = z.object({
  includeDb: z.enum(['true', 'false']).optional(),
});

const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  service: z.literal('gharkhoj-api'),
  database: z.enum(['connected', 'disconnected']),
  postgisVersion: z.string().nullable(),
  timestamp: z.string(),
});

export function createHealthRoute(db: QueryableDb): FastifyPluginAsync {
  return async (fastify) => {
    const app = fastify.withTypeProvider<ZodTypeProvider>();

    app.get(
      '/health',
      {
        schema: {
          querystring: HealthQuerySchema,
          response: {
            200: HealthResponseSchema,
          },
        },
      },
      async () => {
        const dbHealth = await checkDatabaseHealth(db);
        return {
          status: dbHealth.connected ? ('ok' as const) : ('degraded' as const),
          service: 'gharkhoj-api' as const,
          database: dbHealth.connected ? ('connected' as const) : ('disconnected' as const),
          postgisVersion: dbHealth.postgisVersion,
          timestamp: new Date().toISOString(),
        };
      },
    );
  };
}
