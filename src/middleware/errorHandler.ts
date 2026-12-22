// src/middleware/errorHandler.ts

import { FastifyInstance, FastifyError, FastifyReply } from 'fastify';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';

export class AppError extends Error {
  constructor(public code: string, message: string, public details?: object) {
    super(message);
    this.name = 'AppError';
  }
}

export function errorHandler(app: FastifyInstance) {
  app.setErrorHandler(async (err: FastifyError, req, reply: FastifyReply) => {
    req.log.error({ err }, 'Request error');

    if (err instanceof AppError) {
      const appErr = err as AppError;
      return reply.code(errorCodeToStatus(appErr.code)).send({
        error: appErr.code,
        message: appErr.message,
        details: appErr.details
      });
    }

    if (err instanceof ZodError) {
      return reply.code(400).send({
        error: 'VALIDATION_ERROR',
        message: err.errors.map(e => `${e.path.join('.')}: ${e.message}`).join('; ')
      });
    }

    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2002') {
        // Unique constraint violation - likely idempotency key
        return reply.code(409).send({
          error: 'IDEMPOTENCY_CONFLICT',
          message: 'Duplicate request detected'
        });
      }
    }

    // Generic server error
    return reply.code(500).send({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
  });
}

function errorCodeToStatus(code: string): number {
  const map: Record<string, number> = {
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    VALIDATION_ERROR: 400,
    INSUFFICIENT_BALANCE: 400,
    DAILY_LIMIT_EXCEEDED: 400,
    WALLET_FROZEN: 400,
    IDEMPOTENCY_CONFLICT: 409,
    INVALID_AMOUNT: 400,
    ZERO_AMOUNT: 400,
    INVALID_PIN: 400,
    OTP_EXPIRED: 400,
    OTP_INVALID: 400,
    RATE_LIMITED: 429,
    CATEGORY_BLOCKED: 400
  };
  return map[code] ?? 500;
}
