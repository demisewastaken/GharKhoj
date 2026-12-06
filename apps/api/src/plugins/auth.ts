import type { FastifyReply, FastifyRequest } from 'fastify';

import { verifyAccessToken } from '../utils/jwt.js';

export interface AuthUser {
  id: string;
  phoneE164: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    user?: AuthUser;
  }
}

export function createRequireAuth(jwtSecret: string) {
  return async function requireAuth(request: FastifyRequest, reply: FastifyReply) {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return reply.code(401).send({ error: 'Missing or invalid Authorization header' });
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      return reply.code(401).send({ error: 'Missing Bearer token' });
    }

    try {
      const payload = await verifyAccessToken(token, jwtSecret);
      request.user = {
        id: payload.sub,
        phoneE164: payload.phoneE164,
      };
    } catch {
      return reply.code(401).send({ error: 'Invalid or expired access token' });
    }
  };
}
