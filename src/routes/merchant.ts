// src/routes/merchant.ts

import { FastifyInstance } from 'fastify';
import { QrService } from '../services/qr.service';

export async function merchantRoutes(app: FastifyInstance) {
  const qr = new QrService();

  // GET /merchant/me/qr
  app.get('/me/qr', { preHandler: [app.authenticate, app.requireRole('MERCHANT')] }, async (req, reply) => {
    const merchant = await app.prisma.merchant.findUnique({
      where: { userId: req.user!.id },
      select: { qrCodeId: true, shopName: true, category: true, isActive: true }
    });
    if (!merchant) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Merchant not found' });
    return { qrCodeId: merchant.qrCodeId, shopName: merchant.shopName, category: merchant.category, isActive: merchant.isActive };
  });

  // GET /merchant/me/sales
  app.get<{ Querystring: { page?: string; limit?: string } }>('/me/sales', { preHandler: [app.authenticate, app.requireRole('MERCHANT')] }, async (req, reply) => {
    const merchant = await app.prisma.merchant.findUnique({
      where: { userId: req.user!.id },
      include: { wallet: true }
    });
    if (!merchant) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Merchant not found' });

    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || 20, 50);

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [transactions, total, dailySales] = await Promise.all([
      app.prisma.transaction.findMany({
        where: { toWalletId: merchant.wallet.id },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          fromWallet: { include: { user: { select: { name: true } } } }
        }
      }),
      app.prisma.transaction.count({ where: { toWalletId: merchant.wallet.id } }),
      app.prisma.transaction.aggregate({
        where: {
          toWalletId: merchant.wallet.id,
          status: 'SUCCESS',
          createdAt: { gte: todayStart }
        },
        _sum: { amount: true }
      })
    ]);

    return {
      merchantName: merchant.shopName,
      dailySales: dailySales._sum.amount?.toString() ?? '0',
      walletBalance: merchant.wallet.balance.toString(),
      transactions: transactions.map(t => ({
        id: t.id,
        amount: t.amount.toString(),
        type: t.type,
        status: t.status,
        note: t.note,
        studentName: t.fromWallet?.user.name ?? 'Unknown',
        createdAt: t.createdAt.toISOString(),
        completedAt: t.completedAt?.toISOString() ?? null
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
    };
  });
}
