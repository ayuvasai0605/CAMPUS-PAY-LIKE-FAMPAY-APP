// src/middleware/validation.ts

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { ZodError } from 'zod';

export function validationMiddleware(app: FastifyInstance) {
  app.addHook('preHandler', async (req, reply) => {
    // Placeholder for global validation hook if needed
  });
}

export function validateBody(schema: any) {
  return async (req: FastifyRequest, reply: FastifyReply, done: (err?: Error) => void) => {
    try {
      req.body = schema.parse(req.body);
      done();
    } catch (err) {
      if (err instanceof ZodError) {
        return reply.code(400).send({
          error: 'VALIDATION_ERROR',
          message: err.errors.map(e => `${e.path.join('.')}: ${e.message}`).join('; ')
        });
      }
      done(err as Error);
    }
  };
}
