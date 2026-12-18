import Fastify from 'fastify'
import { verifyToken, requireRole } from '../middleware/auth'

const merchantRoutes = Fastify()

// GET /merchants/{id}/qr
merchantRoutes.get(
  '/:merchantId/qr',
  { preHandler: [verifyToken] },
  async (request, reply) => {
    const { merchantId } = request.params as { merchantId: string }
    const payload = (request as any).jwtPayload

    // RBAC: MERCHANT (own), ADMIN (all)
    if (payload.role !== 'MERCHANT' && payload.role !== 'ADMIN') {
      reply.code(403).send({
        error: 'FORBIDDEN',
        message: 'Only MERCHANTS and ADMIN can view merchant QR',
      })
      return
    }

    // Mock QR data
    const qrData = {
      merchant_id: merchantId,
      qr_code_id: `qr-${merchantId}-uuid`,
      qr_image_url: `https://cdn.campuspay.local/qr/${merchantId}.png`,
      qr_payload: `campuspay://pay?merchant_id=${merchantId}&amount=`,
      shop_name: 'Campus Canteen',
      category: 'CANTEEN',
    }

    reply.send(qrData)
  },
)

// GET /merchants/{id}/sales
merchantRoutes.get(
  '/:merchantId/sales',
  { preHandler: [verifyToken] },
  async (request, reply) => {
    const { merchantId } = request.params as { merchantId: string }
    const payload = (request as any).jwtPayload
    const { date } = request.query as { date?: string }

    // RBAC: MERCHANT (own), ADMIN (all)
    if (payload.role !== 'MERCHANT' && payload.role !== 'ADMIN') {
      reply.code(403).send({
        error: 'FORBIDDEN',
        message: 'Only MERCHANTS and ADMIN can view merchant sales',
      })
      return
    }

    // Mock sales data
    const mockSales = {
      date: date || new Date().toISOString().split('T')[0],
      total_transactions: 47,
      total_amount: 234500,
      by_category: {
        CANTEEN: 180000,
        STATIONERY: 54500,
      },
      transactions: [
        {
          transaction_id: 'tx-mock-1',
          student_name: 'Rahul K.',
          amount: 4500,
          status: 'SUCCESS',
          created_at: new Date().toISOString(),
        },
      ],
    }

    reply.send(mockSales)
  },
)

// GET /merchants/{id}/transactions
merchantRoutes.get(
  '/:merchantId/transactions',
  { preHandler: [verifyToken] },
  async (request, reply) => {
    const { merchantId } = request.params as { merchantId: string }
    const payload = (request as any).jwtPayload
    const { limit = '20', status } = request.query as {
      limit?: string
      status?: string
    }

    // RBAC: MERCHANT (own), ADMIN (all)
    if (payload.role !== 'MERCHANT' && payload.role !== 'ADMIN') {
      reply.code(403).send({
        error: 'FORBIDDEN',
        message: 'Only MERCHANTS and ADMIN can view merchant transactions',
      })
      return
    }

    // Mock transactions data
    const mockTransactions = [
      {
        transaction_id: 'tx-mock-1',
        student_name: 'Rahul K.',
        amount: 4500,
        status: 'SUCCESS',
        created_at: new Date().toISOString(),
      },
    ]

    reply.send({
      transactions: mockTransactions,
      next_cursor: null,
    })
  },
)

export default merchantRoutes