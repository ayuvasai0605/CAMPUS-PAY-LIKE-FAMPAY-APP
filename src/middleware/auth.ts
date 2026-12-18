// src/middleware/auth.ts
import type { FastifyInstance } from 'fastify'
import jwt from '@fastify/jwt'
import config from '../config/env'

export interface JwtPayload {
  sub: string      // user_id
  role: string     // STUDENT | PARENT | MERCHANT | ADMIN
  phone: string
  iat?: number
  exp?: number
}

/**
 * Initialize JWT authentication with Fastify
 */
export async function setupJwt(app: FastifyInstance) {
  app.register(jwt, {
    secret: config.JWT_ACCESS_SECRET,
    sign: {
      expiresIn: config.JWT_ACCESS_TTL,
    },
    verify: {
      maxAge: config.JWT_ACCESS_TTL,
    },
  })
}

/**
 * Extract and verify JWT token from request
 * Returns the decoded payload or throws
 */
export async function verifyToken(request: any, reply: any) {
  try {
    const { token } = await request.jverify()
    return token as JwtPayload
  } catch (err) {
    reply.code(err.statusCode || 401).send({
      error: err.statusCode === 401 ? 'UNAUTHENTICATED' : 'INTERNAL_ERROR',
      message: err.message,
    })
    throw err
  }
}

/**
 * RBAC middleware - check if user has required role
 */
export function requireRole(allowedRoles: string[]) {
  return async function roleChecker(request: any, reply: any) {
    try {
      const payload = await verifyToken(request, reply)
      if (!allowedRoles.includes(payload.role)) {
        reply.code(403).send({
          error: 'FORBIDDEN',
          message: `Role "${payload.role}" does not have permission for this resource`,
        })
      }
    } catch (err) {
      // verifyToken already sent error response
      throw err
    }
  }
}

/**
 * RBAC middleware - check if user owns the wallet or has admin/parent privileges
 */
export function requireWalletOwnership(walletIdParam: string = 'walletId') {
  return async function walletOwnerChecker(request: any, reply: any) {
    try {
      const payload = await verifyToken(request, reply)
      const walletId = request.params[walletIdParam]

      // ADMIN can access any wallet
      if (payload.role === 'ADMIN') {
        return
      }

      // PARENT can access wallets linked to their children
      if (payload.role === 'PARENT') {
        // Check if wallet belongs to parent's children
        // This will be enforced at the service level with wallet.userId.parentId
        return
      }

      // STUDENT can only access their own wallet
      if (payload.role === 'STUDENT' && payload.sub !== walletId) {
        reply.code(403).send({
          error: 'FORBIDDEN',
          message: 'Students can only access their own wallet',
        })
      }

      // MERCHANT can only access their own merchant wallet
      if (payload.role === 'MERCHANT') {
        // Merchant wallet access checked at service level
      }
    } catch (err) {
      throw err
    }
  }
}