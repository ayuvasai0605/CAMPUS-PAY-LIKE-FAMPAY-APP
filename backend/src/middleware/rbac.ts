import { FastifyRequest, FastifyReply } from 'fastify';
import { TokenPayload } from '../config/jwt';

declare module 'fastify' {
  interface FastifyRequest {
    user?: TokenPayload;
  }
}

/**
 * Role-based access control middleware factory.
 * Returns a Fastify preHandler that allows only the listed roles.
 */
export function requireRole(...roles: string[]) {
  return (req: FastifyRequest, reply: FastifyReply, done: () => void) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return reply.code(403).send({ error: 'FORBIDDEN', message: 'Insufficient permissions' });
    }
    done();
  };
}
