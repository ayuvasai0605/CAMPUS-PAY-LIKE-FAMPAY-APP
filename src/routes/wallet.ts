import Fastify from 'fastify'
import { verifyToken, requireRole } from '../middleware/auth'
import {
  executeDeposit,
  executePayment,
  getWalletBalance,
  incrementSpentToday,
} from '../services/ledgerService'
import config from '../config/env'

const walletRoutes = Fastify()

// GET /wallets/{id}
walletRoutes.get(
  '/:walletId',
  { preHandler: [verifyToken] },
  async (request, reply) => {
    const { walletId } = request.params as { walletId: string }
    const payload = (request as any).jwtPayload

    // RBAC: STUDENT can only access own wallet, PARENT/ADMIN can access linked
    if (payload.role === 'STUDENT' && payload.sub !== walletId) {
      reply.code(403).send({
        error: 'FORBIDDEN',
        message: 'Students can only access their own wallet',
      })
      return
    }

    const balance = await getWalletBalance(walletId)
    reply.send(balance)
  },
)

// POST /wallets/{id}/deposit
walletRoutes.post(
  '/:walletId/deposit',
  { preHandler: [verifyToken] },
  async (request, reply) => {
    const { walletId } = request.params as { walletId: string }
    const { amount, note, source } = request.body as {
      amount: string | number
      note?: string
      source: 'PARENT_UPI' | 'ADMIN_CASH'
    }

    // RBAC: Only PARENT or ADMIN can deposit
    if (!['PARENT', 'ADMIN'].includes(payload.role)) {
      reply.code(403).send({
        error: 'FORBIDDEN',
        message: 'Only PARENT or ADMIN can deposit funds',
      })
      return
    }

    const idempotencyKey = request.headers['idempotency-key'] as string
    const transaction = await executeDeposit(
      walletId,
      amount,
      source || 'PARENT_UPI',
      note,
      idempotencyKey,
    )

    reply.send(transaction)
  },
)

// POST /wallets/{id}/pay
walletRoutes.post(
  '/:walletId/pay',
  { preHandler: [verifyToken] },
  async (request, reply) => {
    const { walletId } = request.params as { walletId: string }
    const { merchantId, amount, pin, note } = request.body as {
      merchantId: string
      amount: string | number
      pin: string
      note?: string
    }

    // RBAC: Only STUDENT can pay
    if (payload.role !== 'STUDENT') {
      reply.code(403).send({
        error: 'FORBIDDEN',
        message: 'Only STUDENTS can make payments',
      })
      return
    }

    // Idempotency key required
    const idempotencyKey = request.headers['idempotency-key'] as string
    if (!idempotencyKey) {
      reply.code(400).send({
        error: 'VALIDATION_ERROR',
        message: 'Idempotency key is required for payments',
      })
      return
    }

    const transaction = await executePayment({
      walletId,
      merchantWalletId: merchantId,
      amount,
      pin,
      note,
      idempotencyKey,
    })

    reply.send(transaction)
  },
)

// POST /wallets/{id}/freeze
walletRoutes.post(
  '/:walletId/freeze',
  { preHandler: [verifyToken] },
  async (request, reply) => {
    const { walletId } = request.params as { walletId: string }
    const { reason } = request.body as { reason: string }
    const payload = (request as any).jwtPayload

    // RBAC: PARENT (linked), STUDENT (own), ADMIN
    if (payload.role === 'STUDENT' && payload.sub !== walletId) {
      reply.code(403).send({
        error: 'FORBIDDEN',
        message: 'Students can only freeze their own wallet',
      })
      return
    }

    // In production, this would update the wallet is_frozen flag
    // For now, return mock response
    reply.send({
      wallet_id: walletId,
      is_frozen: true,
      frozen_at: new Date().toISOString(),
      frozen_by: payload.role,
      reason,
    })
  },
)

// POST /wallets/{id}/unfreeze
walletRoutes.post(
  '/:walletId/unfreeze',
  { preHandler: [verifyToken] },
  async (request, reply) => {
    const { walletId } = request.params as { walletId: string }
    const { reason } = request.body as { reason: string }
    const payload = (request as any).jwtPayload

    // RBAC: PARENT (linked), ADMIN
    if (payload.role !== 'PARENT' && payload.role !== 'ADMIN') {
      reply.code(403).send({
        error: 'FORBIDDEN',
        message: 'Only PARENT or ADMIN can unfreeze wallets',
      })
      return
    }

    // In production, this would update the wallet is_frozen flag
    // For now, return mock response
    reply.send({
      wallet_id: walletId,
      is_frozen: false,
      unfrozen_at: new Date().toISOString(),
      unfrozen_by: payload.role,
      reason,
    })
  },
)

// GET /wallets/{id}/transactions
walletRoutes.get(
  '/:walletId/transactions',
  { preHandler: [verifyToken] },
  async (request, reply) => {
    const { walletId } = request.params as { walletId: string }
    const payload = (request as any).jwtPayload
    const { limit = '20', type, from, to } = request.query as {
      limit?: string
      type?: string
      from?: string
      to?: string
    }

    // RBAC: STUDENT (own), PARENT (linked), ADMIN (all)
    if (payload.role === 'STUDENT' && payload.sub !== walletId) {
      reply.code(403).send({
        error: 'FORBIDDEN',
        message: 'Students can only access their own transaction history',
      })
      return
    }

    // In production, fetch transactions from database with filters
    // For now, return mock data
    const mockTransactions = []

    reply.send({
      transactions: mockTransactions,
      next_cursor: null,
    })
  },
)

export default walletRoutes