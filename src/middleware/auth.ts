// src/middleware/auth.ts

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { AuthService } from '../services/auth.service';
import { TokenPayload } from '../config/jwt';

declare module 'fastify' {
  interface FastifyRequest {
    user?: TokenPayload;
    authService?: AuthService;
  }
}

export async function authMiddleware(app: FastifyInstance) {
  const authService = new AuthService();
  app.decorate('authService', authService);

  app.addHook('preHandler', async (req, reply) => {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) return;

    try {
      req.user = authService.verifyToken(authHeader.slice(7));
    } catch {
      // Invalid token treated as unauthenticated
    }
  });
}

export function requireAuth(req: FastifyRequest, reply: FastifyReply, done: () => void) {
  if (!req.user) {
    return reply.code(401).send({ error: 'UNAUTHORIZED', message: 'Authentication required' });
  }
  done();
}

export function requireRole(...roles: string[]) {
  return (req: FastifyRequest, reply: FastifyReply, done: () => void) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return reply.code(403).send({ error: 'FORBIDDEN', message: 'Insufficient permissions' });
    }
    done();
  };
}
