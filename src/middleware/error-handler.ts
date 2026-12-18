// src/middleware/error-handler.ts
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'

export default function errorHandler(app: FastifyInstance) {
  app.setErrorHandler((error: any, request: FastifyRequest, reply: FastifyReply) => {
    const statusCode = error.statusCode || 500
    const errorCode = error.error || 'INTERNAL_ERROR'

    // Don't leak sensitive info in production
    const message = process.env.NODE_ENV === 'production'
      ? 'An unexpected error occurred'
      : error.message

    reply.code(statusCode).send({
      error: errorCode,
      message,
      ...(process.env.NODE_ENV !== 'production' && { stack: error.stack }),
    })
  })
}