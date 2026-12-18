import Fastify from 'fastify'
import { verifyToken, requireRole } from '../middleware/auth'
import {
  executeDeposit as adminExecuteDeposit,
} from '../services/ledgerService'

const adminRoutes = Fastify()

// RBAC: ADMIN only middleware
const adminOnly = async (request: any, reply: any) => {
  await verifyToken(request, reply)
  const payload = (request as any).jwtPayload
  if (payload.role !== 'ADMIN') {
    reply.code(403).send({
      error: 'FORBIDDEN',
      message: 'Admin access required',
    })
    return
  }
}

// POST /admin/users
adminRoutes.post(
  '/users',
  { preHandler: [adminOnly] },
  async (request, reply) => {
    const { name, phone, role, studentRollNo, parentPhone } = request.body as {
      name: string
      phone: string
      role: string
      studentRollNo?: string
      parentPhone?: string
    }

    if (!name || !phone || !role) {
      reply.code(400).send({
        error: 'VALIDATION_ERROR',
        message: 'Name, phone, and role are required',
      })
      return
    }

    // In production, create user + wallet in database
    // For now, return mock response
    const mockUser = {
      id: `user-mock-${Date.now()}`,
      name,
      phone,
      role,
      studentRollNo,
      parentPhone,
    }

    reply.code(201).send({
      ...mockUser,
      wallet_id: `wallet-mock-${Date.now()}`,
    })
  },
)

// POST /admin/merchants
adminRoutes.post(
  '/merchants',
  { preHandler: [adminOnly] },
  async (request, reply) => {
    const { shopName, category, ownerPhone } = request.body as {
      shopName: string
      category: string
      ownerPhone: string
    }

    if (!shopName || !category || !ownerPhone) {
      reply.code(400).send({
        error: 'VALIDATION_ERROR',
        message: 'shopName, category, and ownerPhone are required',
      })
      return
    }

    // Validate merchant category
    const validCategories = ['CANTEEN', 'STATIONERY', 'FEST', 'MESS']
    if (!validCategories.includes(category)) {
      reply.code(400).send({
        error: 'VALIDATION_ERROR',
        message: `Invalid category. Must be one of: ${validCategories.join(', ')}`,
      })
      return
    }

    // In production, create merchant + user + QR code in database
    // For now, return mock response
    const mockMerchant = {
      id: `merchant-mock-${Date.now()}`,
      shopName,
      category,
      ownerPhone,
      qr_code_id: `qr-mock-${Date.now()}`,
    }

    reply.code(201).send(mockMerchant)
  },
)

// POST /admin/cash-in
adminRoutes.post(
  '/cash-in',
  { preHandler: [adminOnly] },
  async (request, reply) => {
    const { walletId, amount, note } = request.body as {
      walletId: string
      amount: string | number
      note?: string
    }

    // RBAC: Only ADMIN can cash in
    if (!request.jwtPayload || request.jwtPayload.role !== 'ADMIN') {
      reply.code(403).send({
        error: 'FORBIDDEN',
        message: 'Only ADMIN can perform cash-in',
      })
      return
    }

    const idempotencyKey = request.headers['idempotency-key'] as string
    const transaction = await adminExecuteDeposit(
      walletId,
      amount,
      'ADMIN_CASH',
      note,
      idempotencyKey,
    )

    reply.send(transaction)
  },
)

// GET /admin/settlement
adminRoutes.get(
  '/settlement',
  { preHandler: [adminOnly] },
  async (request, reply) => {
    const { from, to, format } = request.query as {
      from?: string
      to?: string
      format?: 'csv' | 'json'
    }

    // In production, export settlement report
    // For now, return mock data
    const mockReport = {
      format: format || 'json',
      from: from || '2026-12-01',
      to: to || new Date().toISOString().split('T')[0],
      total_transactions: 125,
      total_amount: 567890,
      transactions: [],
    }

    if (format === 'csv') {
      // Return CSV string
      reply.type('text/csv').send(`
Transaction ID,From Wallet,To Wallet,Amount (paise),Type,Status,Created At
${mockReport.transactions
        .map((t: any) => `${t.id},${t.fromWalletId},${t.toWalletId},${t.amount},${t.type},${t.status},${t.createdAt}`)
        .join('\n')}`)
    } else {
      reply.send(mockReport)
    }
  },
)

export default adminRoutes