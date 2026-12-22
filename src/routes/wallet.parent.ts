// src/routes/wallet.parent.ts

import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { LedgerService } from '../services/ledger.service';
import { LimitService } from '../services/limit.service';

const depositSchema = z.object({
  amount: z.string().regex(/^\d+$/, 'Amount must be positive integer paise'),
  idempotencyKey: z.string().min(1).max(100),
  note: z.string().max(200).optional()
});

const limitSchema = z.object({
  dailyLimit: z.string().regex(/^\d+$/, 'Daily limit must be positive integer paise')
});

export async function parentWalletRoutes(app: FastifyInstance) {
  const ledger = new LedgerService();
  const limits = new LimitService();

  // GET /wallet/:studentId
  app.get<{ Params: { studentId: string } }>('/:studentId', { preHandler: [app.authenticate, app.requireRole('PARENT')] }, async (req, reply) => {
    const student = await app.prisma.user.findUnique({
      where: { id: req.params.studentId, parentId: req.user!.id, role: 'STUDENT' },
      include: { wallet: true }
    });
    if (!student) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Student not found' });

    const limits = new LimitService();
    const { spentToday, dailyLimit, remaining } = await limits.getSpendSummary(student.wallet!.id);

    return {
      studentName: student.name,
      balance: student.wallet!.balance.toString(),
      dailyLimit: dailyLimit.toString(),
      spentToday: spentToday.toString(),
      remaining: remaining.toString(),
      isFrozen: student.wallet!.isFrozen
    };
  });

  // POST /wallet/:studentId/deposit
  app.post<{ Params: { studentId: string } }>('/:studentId/deposit', { preHandler: [app.authenticate, app.requireRole('PARENT')] }, async (req, reply) => {
    const parse = depositSchema.safeParse(req.body);
    if (!parse.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', message: parse.error.message });
    }

    const { amount: amountStr, idempotencyKey, note } = parse.data;
    const amount = BigInt(amountStr);

    const student = await app.prisma.user.findUnique({
      where: { id: req.params.studentId, parentId: req.user!.id, role: 'STUDENT' },
      include: { wallet: true }
    });
    if (!student) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Student not found' });

    const result = await ledger.transfer({
      fromWalletId: null,  // Deposit: no source wallet
      toWalletId: student.wallet!.id,
      amount,
      type: 'DEPOSIT',
      idempotencyKey,
      note: note ?? 'Parent deposit'
    });

    const updatedWallet = await app.prisma.wallet.findUnique({ where: { id: student.wallet!.id } });
    const { spentToday, dailyLimit } = await limits.getSpendSummary(student.wallet!.id);

    return {
      transaction: {
        id: result.transaction.id,
        amount: result.transaction.amount.toString(),
        type: result.transaction.type,
        status: result.transaction.status,
        note: result.transaction.note,
        counterpartyName: 'Parent Deposit',
        createdAt: result.transaction.createdAt.toISOString(),
        completedAt: result.transaction.completedAt?.toISOString() ?? null
      },
      wallet: {
        balance: updatedWallet!.balance.toString(),
        dailyLimit: dailyLimit.toString(),
        spentToday: spentToday.toString(),
        isFrozen: updatedWallet!.isFrozen
      }
    };
  });

  // PATCH /wallet/:studentId/limit
  app.patch<{ Params: { studentId: string } }>('/:studentId/limit', { preHandler: [app.authenticate, app.requireRole('PARENT')] }, async (req, reply) => {
    const parse = limitSchema.safeParse(req.body);
    if (!parse.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', message: parse.error.message });
    }

    const { dailyLimit: dailyLimitStr } = parse.data;
    const dailyLimit = BigInt(dailyLimitStr);

    const student = await app.prisma.user.findUnique({
      where: { id: req.params.studentId, parentId: req.user!.id, role: 'STUDENT' },
      include: { wallet: { include: { spendControls: true } } }
    });
    if (!student) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Student not found' });

    await app.prisma.spendControl.upsert({
      where: { walletId: student.wallet!.id },
      update: { dailyLimit, updatedBy: req.user!.id },
      create: { walletId: student.wallet!.id, dailyLimit, updatedBy: req.user!.id }
    });

    return { success: true, dailyLimit: dailyLimitStr };
  });

  // POST /wallet/:studentId/freeze
  app.post<{ Params: { studentId: string } }>('/:studentId/freeze', { preHandler: [app.authenticate, app.requireRole('PARENT')] }, async (req, reply) => {
    const student = await app.prisma.user.findUnique({
      where: { id: req.params.studentId, parentId: req.user!.id, role: 'STUDENT' },
      include: { wallet: true }
    });
    if (!student) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Student not found' });

    await app.prisma.wallet.update({ where: { id: student.wallet!.id }, data: { isFrozen: true } });
    return { success: true, isFrozen: true };
  });

  // POST /wallet/:studentId/unfreeze
  app.post<{ Params: { studentId: string } }>('/:studentId/unfreeze', { preHandler: [app.authenticate, app.requireRole('PARENT')] }, async (req, reply) => {
    const student = await app.prisma.user.findUnique({
      where: { id: req.params.studentId, parentId: req.user!.id, role: 'STUDENT' },
      include: { wallet: true }
    });
    if (!student) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Student not found' });

    await app.prisma.wallet.update({ where: { id: student.wallet!.id }, data: { isFrozen: false } });
    return { success: true, isFrozen: false };
  });

  // GET /wallet/:studentId/transactions
  app.get<{ Params: { studentId: string }; Querystring: { page?: string; limit?: string } }>('/:studentId/transactions', { preHandler: [app.authenticate, app.requireRole('PARENT')] }, async (req, reply) => {
    const student = await app.prisma.user.findUnique({
      where: { id: req.params.studentId, parentId: req.user!.id, role: 'STUDENT' },
      include: { wallet: true }
    });
    if (!student) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Student not found' });

    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || 20, 50);

    const [transactions, total] = await Promise.all([
      app.prisma.transaction.findMany({
        where: { OR: [{ fromWalletId: student.wallet!.id }, { toWalletId: student.wallet!.id }] },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          fromWallet: { include: { user: { select: { name: true } } } },
          toWallet: { include: { user: { select: { name: true } } } }
        }
      }),
      app.prisma.transaction.count({ where: { OR: [{ fromWalletId: student.wallet!.id }, { toWalletId: student.wallet!.id }] } })
    ]);

    return {
      transactions: transactions.map(t => ({
        id: t.id,
        amount: t.amount.toString(),
        type: t.type,
        status: t.status,
        note: t.note,
        counterpartyName: t.fromWalletId === student.wallet!.id ? t.toWallet.user.name : t.fromWallet?.user.name ?? 'Deposit',
        createdAt: t.createdAt.toISOString(),
        completedAt: t.completedAt?.toISOString() ?? null
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
    };
  });
}
