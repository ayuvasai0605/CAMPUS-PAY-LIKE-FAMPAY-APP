// src/routes/wallet.student.ts

import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { LedgerService } from '../services/ledger.service';
import { LimitService } from '../services/limit.service';
import { QrService } from '../services/qr.service';

const paySchema = z.object({
  merchantQrCodeId: z.string().min(1),
  amount: z.string().regex(/^\d+$/, 'Amount must be positive integer paise'),
  idempotencyKey: z.string().min(1).max(100),
  pinToken: z.string().min(1)
});

export async function studentWalletRoutes(app: FastifyInstance) {
  const ledger = new LedgerService();
  const limits = new LimitService();
  const qr = new QrService();

  // GET /wallet/me
  app.get('/me', { preHandler: [app.authenticate, app.requireRole('STUDENT')] }, async (req, reply) => {
    const wallet = await app.prisma.wallet.findUnique({
      where: { userId: req.user!.id },
      select: { id: true, balance: true, dailyLimit: true, isFrozen: true }
    });
    if (!wallet) {
      return reply.code(404).send({ error: 'NOT_FOUND', message: 'Wallet not found' });
    }
    const { spentToday, dailyLimit, remaining } = await limits.getSpendSummary(wallet.id);

    return {
      balance: wallet.balance.toString(),
      dailyLimit: dailyLimit.toString(),
      spentToday: spentToday.toString(),
      remaining: remaining.toString(),
      isFrozen: wallet.isFrozen
    };
  });

  // POST /wallet/me/pay
  app.post('/me/pay', { preHandler: [app.authenticate, app.requireRole('STUDENT')] }, async (req, reply) => {
    const parse = paySchema.safeParse(req.body);
    if (!parse.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', message: parse.error.message });
    }

    const { merchantQrCodeId, amount: amountStr, idempotencyKey, pinToken } = parse.data;
    const amount = BigInt(amountStr);

    // Verify PIN token (short-lived)
    let pinPayload: any;
    try {
      pinPayload = app.authService.verifyToken(pinToken);
    } catch {
      return reply.code(401).send({ error: 'UNAUTHORIZED', message: 'Invalid or expired PIN token' });
    }
    if (pinPayload.id !== req.user!.id) {
      return reply.code(403).send({ error: 'FORBIDDEN', message: 'PIN token user mismatch' });
    }

    // Validate merchant QR
    const merchant = await qr.validateMerchantQr(merchantQrCodeId);
    if (!merchant) {
      return reply.code(404).send({ error: 'NOT_FOUND', message: 'Invalid merchant QR code' });
    }

    // Check wallet not frozen
    const wallet = await app.prisma.wallet.findUnique({ where: { userId: req.user!.id } });
    if (!wallet) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Wallet not found' });
    if (wallet.isFrozen) {
      return reply.code(400).send({ error: 'WALLET_FROZEN', message: 'Wallet is frozen' });
    }

    // Enforce blocked merchant categories (if configured)
    const walletWithControls = await app.prisma.wallet.findUnique({
      where: { id: wallet.id },
      include: { spendControls: { select: { blockedCategories: true } } }
    });
    const blockedCategories = walletWithControls?.spendControls[0]?.blockedCategories ?? [];
    if (blockedCategories.includes(merchant.category)) {
      return reply.code(400).send({
        error: 'CATEGORY_BLOCKED',
        message: `Payments to ${merchant.category} are blocked for this wallet`
      });
    }

    // Check balance before the daily limit so an over-balance payment reports INSUFFICIENT_BALANCE
    if (wallet.balance < amount) {
      return reply.code(400).send({ error: 'INSUFFICIENT_BALANCE', message: 'Insufficient balance' });
    }

    // Check daily limit
    const limitCheck = await limits.checkDailyLimit(wallet.id, amount);
    if (!limitCheck.allowed) {
      return reply.code(400).send({
        error: 'DAILY_LIMIT_EXCEEDED',
        message: `Spent today ${limitCheck.spentToday} + ${amount} > limit ${limitCheck.dailyLimit}`
      });
    }

    // Execute payment via ledger
    try {
      const result = await ledger.transfer({
        fromWalletId: wallet.id,
        toWalletId: merchant.walletId,
        amount,
        type: 'PAYMENT',
        idempotencyKey,
        note: `${merchant.shopName} payment`
      });

      // Fetch updated wallet for response
      const updatedWallet = await app.prisma.wallet.findUnique({ where: { id: wallet.id } });
      const { spentToday } = await limits.getSpendSummary(wallet.id);

      return {
        transaction: {
          id: result.transaction.id,
          amount: result.transaction.amount.toString(),
          type: result.transaction.type,
          status: result.transaction.status,
          note: result.transaction.note,
          counterpartyName: merchant.shopName,
          createdAt: result.transaction.createdAt.toISOString(),
          completedAt: result.transaction.completedAt?.toISOString() ?? null
        },
        wallet: {
          balance: updatedWallet!.balance.toString(),
          dailyLimit: limitCheck.dailyLimit.toString(),
          spentToday: spentToday.toString(),
          isFrozen: updatedWallet!.isFrozen
        }
      };
    } catch (err: any) {
      if (err instanceof Error && err.name === 'AppError') {
        return reply.code(400).send({ error: (err as any).code, message: err.message });
      }
      throw err;
    }
  });

  // GET /wallet/me/transactions
  app.get<{ Querystring: { page?: string; limit?: string } }>('/me/transactions', { preHandler: [app.authenticate, app.requireRole('STUDENT')] }, async (req, reply) => {
    const wallet = await app.prisma.wallet.findUnique({ where: { userId: req.user!.id } });
    if (!wallet) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Wallet not found' });

    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || 20, 50);

    const [transactions, total] = await Promise.all([
      app.prisma.transaction.findMany({
        where: { OR: [{ fromWalletId: wallet.id }, { toWalletId: wallet.id }] },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          fromWallet: { include: { user: { select: { name: true } } } },
          toWallet: { include: { user: { select: { name: true } } } }
        }
      }),
      app.prisma.transaction.count({ where: { OR: [{ fromWalletId: wallet.id }, { toWalletId: wallet.id }] } })
    ]);

    return {
      transactions: transactions.map(t => ({
        id: t.id,
        amount: t.amount.toString(),
        type: t.type,
        status: t.status,
        note: t.note,
        counterpartyName: t.fromWalletId === wallet.id ? t.toWallet.user.name : t.fromWallet?.user.name ?? 'Deposit',
        createdAt: t.createdAt.toISOString(),
        completedAt: t.completedAt?.toISOString() ?? null
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
    };
  });
}
