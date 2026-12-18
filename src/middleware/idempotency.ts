// src/middleware/idempotency.ts
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import type { JwtPayload } from './auth'

declare global {
  namespace FastifyRequest {
    interface IdempotencyKey {
      key: string
    }
  }
}

/**
 * Setup idempotency middleware for mutating endpoints
 */
export async function setupIdempotency(app: FastifyInstance) {
  app.addHook('onRequest', async (request, reply) => {
    // Only check idempotency on POST routes that have the header
    if (request.method !== 'POST') {
      return
    }

    const idempotencyKey = request.headers['idempotency-key'] as string
    if (!idempotencyKey) {
      // Not a mutating endpoint without idempotency key - continue
      return
    }

    // Validate UUID format
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    if (!uuidPattern.test(idempotencyKey)) {
      reply.code(400).send({
        error: 'VALIDATION_ERROR',
        message: 'Invalid idempotency key format',
      })
      return
    }

    // Store the key in request for use in route handlers
    request.idempotencyKey = idempotencyKey
  })
}

/**
 * Idempotency check hook - should be called inside transaction
 * Checks if the idempotency key was already used with a different payload
 */
export function idempotencyCheck(
  storedResponse: {
    responseBody: any
    statusCode: number
    requestHash: string
  }
) {
  return async function idempotencyHook(request: any, reply: any) {
    const { idempotencyKey } = request

    // In a full implementation, we'd check the database for existing key
    // For now, we'll mark it as needing implementation
    reply.code(501).send({
      error: 'NOT_IMPLEMENTED',
      message: 'Idempotency check requires database-backed storage',
    })
  }
}

export default setupIdempotency