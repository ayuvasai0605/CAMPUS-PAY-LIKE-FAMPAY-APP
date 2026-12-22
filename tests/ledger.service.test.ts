// tests/ledger.service.test.ts

import { describe, it, expect, beforeEach } from 'vitest';
import { LedgerService } from '../src/services/ledger.service';
import { PrismaClient, TransactionStatus, TransactionType } from '@prisma/client';
import { AppError } from '../src/middleware/errorHandler';

const prisma = new PrismaClient();

describe('LedgerService', () => {
  let ledger: LedgerService;
  let studentWalletId: string;
  let merchantWalletId: string;

  beforeEach(async () => {
    ledger = new LedgerService();
    await prisma.$transaction([
      prisma.transaction.deleteMany(),
      prisma.spendControl.deleteMany(),
      prisma.merchant.deleteMany(),
      prisma.wallet.deleteMany(),
      prisma.otpCode.deleteMany(),
      prisma.user.deleteMany()
    ]);

    // Setup test wallets
    const student = await prisma.user.create({
      data: {
        phone: '9999999999',
        name: 'Test Student',
        role: 'STUDENT',
        pinHash: 'hash',
        wallet: { create: { balance: 100000n, dailyLimit: 50000n } }
      },
      include: { wallet: true }
    });
    studentWalletId = student.wallet!.id;

    const merchant = await prisma.user.create({
      data: {
        phone: '8888888888',
        name: 'Test Merchant',
        role: 'MERCHANT',
        pinHash: 'hash',
        wallet: { create: { balance: 0n, dailyLimit: 0n } }
      },
      include: { wallet: true }
    });
    merchantWalletId = merchant.wallet!.id;
  });

  it('transfers successfully with valid params', async () => {
    const result = await ledger.transfer({
      fromWalletId: studentWalletId,
      toWalletId: merchantWalletId,
      amount: 15000n,
      type: TransactionType.PAYMENT,
      idempotencyKey: 'test_key_1'
    });

    expect(result.transaction.status).toBe(TransactionStatus.SUCCESS);
    expect(result.transaction.amount).toBe(15000n);
    expect(result.fromWalletBalance).toBe(85000n);
    expect(result.toWalletBalance).toBe(15000n);
  });

  it('rejects insufficient balance', async () => {
    await expect(ledger.transfer({
      fromWalletId: studentWalletId,
      toWalletId: merchantWalletId,
      amount: 200000n, // More than balance
      type: TransactionType.PAYMENT,
      idempotencyKey: 'test_key_2'
    })).rejects.toThrow(AppError);
  });

  it('rejects frozen wallet', async () => {
    await prisma.wallet.update({ where: { id: studentWalletId }, data: { isFrozen: true } });

    await expect(ledger.transfer({
      fromWalletId: studentWalletId,
      toWalletId: merchantWalletId,
      amount: 10000n,
      type: TransactionType.PAYMENT,
      idempotencyKey: 'test_key_3'
    })).rejects.toThrow(AppError);
  });

  it('is idempotent on duplicate key', async () => {
    const key = 'test_idempotent_key';

    const first = await ledger.transfer({
      fromWalletId: studentWalletId,
      toWalletId: merchantWalletId,
      amount: 10000n,
      type: TransactionType.PAYMENT,
      idempotencyKey: key
    });

    const second = await ledger.transfer({
      fromWalletId: studentWalletId,
      toWalletId: merchantWalletId,
      amount: 10000n,
      type: TransactionType.PAYMENT,
      idempotencyKey: key
    });

    expect(second.transaction.id).toBe(first.transaction.id);
    expect(second.fromWalletBalance).toBe(90000n); // Only debited once
  });

  it('rejects zero or negative amount', async () => {
    await expect(ledger.transfer({
      fromWalletId: studentWalletId,
      toWalletId: merchantWalletId,
      amount: 0n,
      type: TransactionType.PAYMENT,
      idempotencyKey: 'test_key_4'
    })).rejects.toThrow(AppError);

    await expect(ledger.transfer({
      fromWalletId: studentWalletId,
      toWalletId: merchantWalletId,
      amount: -100n,
      type: TransactionType.PAYMENT,
      idempotencyKey: 'test_key_5'
    })).rejects.toThrow(AppError);
  });

  it('handles deposit (no fromWallet)', async () => {
    const result = await ledger.transfer({
      fromWalletId: null,
      toWalletId: studentWalletId,
      amount: 50000n,
      type: TransactionType.DEPOSIT,
      idempotencyKey: 'deposit_key_1'
    });

    expect(result.transaction.type).toBe(TransactionType.DEPOSIT);
    expect(result.fromWalletBalance).toBeNull();
    expect(result.toWalletBalance).toBe(150000n);
  });
});
