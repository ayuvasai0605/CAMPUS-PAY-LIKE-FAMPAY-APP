// src/routes/admin.ts

import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { Role, MerchantCategory } from '@prisma/client';
import { ReportService } from '../services/report.service';

const studentSchema = z.object({
  phone: z.string().min(10),
  name: z.string(),
  studentRollNo: z.string().optional(),
  pin: z.string().length(4).default('0000')
});

const parentSchema = z.object({
  phone: z.string().min(10),
  name: z.string(),
  studentId: z.string(),
  pin: z.string().length(4).default('0000')
});

const merchantSchema = z.object({
  phone: z.string().min(10),
  name: z.string(),
  shopName: z.string(),
  category: z.enum(['CANTEEN', 'STATIONERY', 'FEST', 'MESS']),
  qrCodeId: z.string().min(1),
  pin: z.string().length(4).default('0000')
});

const cashInSchema = z.object({
  studentId: z.string(),
  amount: z.string().regex(/^\d+$/, 'Amount must be positive integer paise'),
  idempotencyKey: z.string().min(1).max(100),
  note: z.string().max(200).optional()
});

export async function adminRoutes(app: FastifyInstance) {
  const reportService = new ReportService();

  // POST /admin/students
  app.post('/students', { preHandler: [app.authenticate, app.requireRole('ADMIN')] }, async (req, reply) => {
    const parse = studentSchema.safeParse(req.body);
    if (!parse.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', message: parse.error.message });
    }
    const { phone, name, studentRollNo, pin } = parse.data;

    const { hash } = await import('bcryptjs');
    const pinHash = await hash(pin, 10);

    const user = await app.prisma.user.create({
      data: {
        phone,
        name,
        role: Role.STUDENT,
        studentRollNo,
        pinHash,
        wallet: { create: { balance: 0n, dailyLimit: 50000n } }
      },
      include: { wallet: true }
    });

    return { success: true, user };
  });

  // POST /admin/parents
  app.post('/parents', { preHandler: [app.authenticate, app.requireRole('ADMIN')] }, async (req, reply) => {
    const parse = parentSchema.safeParse(req.body);
    if (!parse.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', message: parse.error.message });
    }
    const { phone, name, studentId, pin } = parse.data;

    const student = await app.prisma.user.findUnique({ where: { id: studentId, role: Role.STUDENT } });
    if (!student) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Student not found' });

    const { hash } = await import('bcryptjs');
    const pinHash = await hash(pin, 10);

    const user = await app.prisma.user.create({
      data: {
        phone,
        name,
        role: Role.PARENT,
        pinHash,
        parentId: studentId,
        wallet: { create: { balance: 0n, dailyLimit: 0n } }
      }
    });

    return { success: true, user };
  });

  // POST /admin/merchants
  app.post('/merchants', { preHandler: [app.authenticate, app.requireRole('ADMIN')] }, async (req, reply) => {
    const parse = merchantSchema.safeParse(req.body);
    if (!parse.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', message: parse.error.message });
    }
    const { phone, name, shopName, category, qrCodeId, pin } = parse.data;

    const { hash } = await import('bcryptjs');
    const pinHash = await hash(pin, 10);

    const user = await app.prisma.user.create({
      data: {
        phone,
        name,
        role: Role.MERCHANT,
        pinHash,
        wallet: { create: { balance: 0n, dailyLimit: 0n } }
      },
      include: { wallet: true }
    });

    const merchant = await app.prisma.merchant.create({
      data: {
        userId: user.id,
        shopName,
        category: category as MerchantCategory,
        qrCodeId,
        isActive: true
      }
    });

    return { success: true, merchant };
  });

  // POST /admin/cash-in
  app.post('/cash-in', { preHandler: [app.authenticate, app.requireRole('ADMIN')] }, async (req, reply) => {
    const parse = cashInSchema.safeParse(req.body);
    if (!parse.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', message: parse.error.message });
    }

    const { studentId, amount: amountStr, idempotencyKey, note } = parse.data;
    const amount = BigInt(amountStr);

    const student = await app.prisma.user.findUnique({
      where: { id: studentId, role: Role.STUDENT },
      include: { wallet: true }
    });
    if (!student) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Student not found' });

    const result = await app.ledger.transfer({
      fromWalletId: null,
      toWalletId: student.wallet!.id,
      amount,
      type: 'DEPOSIT',
      idempotencyKey,
      note: note ?? 'Admin cash-in deposit'
    });

    const updatedWallet = await app.prisma.wallet.findUnique({ where: { id: student.wallet!.id } });

    return {
      transaction: {
        id: result.transaction.id,
        amount: result.transaction.amount.toString(),
        type: result.transaction.type,
        status: result.transaction.status,
        note: result.transaction.note,
        counterpartyName: 'Admin Cash-in',
        createdAt: result.transaction.createdAt.toISOString(),
        completedAt: result.transaction.completedAt?.toISOString() ?? null
      },
      wallet: {
        balance: updatedWallet!.balance.toString(),
        dailyLimit: student.wallet!.dailyLimit.toString(),
        spentToday: '0',
        isFrozen: updatedWallet!.isFrozen
      }
    };
  });

  // POST /admin/wallets/:id/freeze
  app.post<{ Params: { id: string } }>('/wallets/:id/freeze', { preHandler: [app.authenticate, app.requireRole('ADMIN')] }, async (req, reply) => {
    const wallet = await app.prisma.wallet.findUnique({ where: { id: req.params.id } });
    if (!wallet) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Wallet not found' });
    await app.prisma.wallet.update({ where: { id: req.params.id }, data: { isFrozen: true } });
    return { success: true, isFrozen: true };
  });

  // POST /admin/wallets/:id/unfreeze
  app.post<{ Params: { id: string } }>('/wallets/:id/unfreeze', { preHandler: [app.authenticate, app.requireRole('ADMIN')] }, async (req, reply) => {
    const wallet = await app.prisma.wallet.findUnique({ where: { id: req.params.id } });
    if (!wallet) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Wallet not found' });
    await app.prisma.wallet.update({ where: { id: req.params.id }, data: { isFrozen: false } });
    return { success: true, isFrozen: false };
  });

  // DELETE /admin/wallets/:id
  app.delete<{ Params: { id: string } }>('/wallets/:id', { preHandler: [app.authenticate, app.requireRole('ADMIN')] }, async (req, reply) => {
    const wallet = await app.prisma.wallet.findUnique({
      where: { id: req.params.id },
      include: { transactionsFrom: true, transactionsTo: true }
    });
    if (!wallet) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Wallet not found' });

    // Prevent deleting a wallet that still has transaction history
    if (wallet.transactionsFrom.length > 0 || wallet.transactionsTo.length > 0) {
      return reply.code(400).send({
        error: 'VALIDATION_ERROR',
        message: 'Cannot delete wallet with existing transactions'
      });
    }

    await app.prisma.wallet.delete({ where: { id: req.params.id } });
    return { success: true };
  });

  // GET /admin/reports/settlement
  app.get('/reports/settlement', { preHandler: [app.authenticate, app.requireRole('ADMIN')] }, async (req, reply) => {
    const csv = await reportService.getSettlementReport();
    reply.header('Content-Type', 'text/csv');
    reply.header('Content-Disposition', 'attachment; filename=settlement.csv');
    return csv;
  });
}
