import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { buildApp } from '../src/app';
import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';

const prisma = new PrismaClient();

describe('POST /wallet/me/pay', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let studentToken: string;
  let studentPinToken: string;
  let merchantQrCodeId: string;
  let studentWalletId: string;
  let merchantWalletId: string;

  beforeEach(async () => {
    app = await buildApp();
    await app.ready();

    await prisma.$transaction([
      prisma.transaction.deleteMany(),
      prisma.spendControl.deleteMany(),
      prisma.merchant.deleteMany(),
      prisma.wallet.deleteMany(),
      prisma.otpCode.deleteMany(),
      prisma.user.deleteMany()
    ]);

    // Create student with PIN 1234
    const pinHash = await hash('1234', 10);
    const student = await prisma.user.create({
      data: {
        phone: '9000000001',
        name: 'Test Student',
        role: 'STUDENT',
        pinHash,
        wallet: { create: { balance: 100000n, dailyLimit: 50000n } }
      },
      include: { wallet: true }
    });
    studentWalletId = student.wallet!.id;

    // Get JWT token for student
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-otp',
      payload: { phone: '9000000001', code: '123456' }
    });
    // OTP will not exist; fall back to creating a token directly via verify-pin is not possible either.
    // Create OTP record manually for the student phone so login works.
    await prisma.otpCode.create({
      data: {
        phone: '9000000001',
        codeHash: await hash('123456', 10),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000)
      }
    });
    const loginRes2 = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-otp',
      payload: { phone: '9000000001', code: '123456' }
    });
    studentToken = JSON.parse(loginRes2.payload).token;

    // Get PIN token
    const pinRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-pin',
      headers: { authorization: `Bearer ${studentToken}` },
      payload: { pin: '1234' }
    });
    studentPinToken = JSON.parse(pinRes.payload).token;

    // Create merchant directly in DB
    const merchantUser = await prisma.user.create({
      data: {
        phone: '9000000002',
        name: 'Canteen',
        role: 'MERCHANT',
        pinHash,
        wallet: { create: { balance: 0n } }
      },
      include: { wallet: true }
    });
    merchantWalletId = merchantUser.wallet!.id;
    const merchant = await prisma.merchant.create({
      data: {
        userId: merchantUser.id,
        shopName: 'Campus Canteen',
        category: 'CANTEEN',
        qrCodeId: 'merch_canteen_001',
        isActive: true
      }
    });
    merchantQrCodeId = merchant.qrCodeId;
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('pays successfully with valid PIN and balance', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/wallet/me/pay',
      headers: { authorization: `Bearer ${studentToken}` },
      payload: {
        merchantQrCodeId,
        amount: '15000',
        idempotencyKey: 'pay_test_1',
        pinToken: studentPinToken
      }
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.transaction.status).toBe('SUCCESS');
    expect(body.transaction.amount).toBe('15000');
    expect(body.wallet.balance).toBe('85000');
    expect(body.wallet.spentToday).toBe('15000');
  });

  it('rejects insufficient balance', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/wallet/me/pay',
      headers: { authorization: `Bearer ${studentToken}` },
      payload: {
        merchantQrCodeId,
        amount: '200000', // More than balance
        idempotencyKey: 'pay_test_2',
        pinToken: studentPinToken
      }
    });

    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.payload).error).toBe('INSUFFICIENT_BALANCE');
  });

  it('rejects daily limit exceeded', async () => {
    // First payment: 40000
    await app.inject({
      method: 'POST',
      url: '/api/v1/wallet/me/pay',
      headers: { authorization: `Bearer ${studentToken}` },
      payload: { merchantQrCodeId, amount: '40000', idempotencyKey: 'pay_limit_1', pinToken: studentPinToken }
    });

    // Second payment: 20000 (would exceed 50000 limit)
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/wallet/me/pay',
      headers: { authorization: `Bearer ${studentToken}` },
      payload: { merchantQrCodeId, amount: '20000', idempotencyKey: 'pay_limit_2', pinToken: studentPinToken }
    });

    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.payload).error).toBe('DAILY_LIMIT_EXCEEDED');
  });

  it('rejects frozen wallet', async () => {
    await prisma.wallet.update({ where: { id: studentWalletId }, data: { isFrozen: true } });

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/wallet/me/pay',
      headers: { authorization: `Bearer ${studentToken}` },
      payload: { merchantQrCodeId, amount: '10000', idempotencyKey: 'pay_frozen_1', pinToken: studentPinToken }
    });

    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.payload).error).toBe('WALLET_FROZEN');
  });

  it('is idempotent on duplicate key', async () => {
    const key = 'pay_idempotent_test';

    const first = await app.inject({
      method: 'POST',
      url: '/api/v1/wallet/me/pay',
      headers: { authorization: `Bearer ${studentToken}` },
      payload: { merchantQrCodeId, amount: '10000', idempotencyKey: key, pinToken: studentPinToken }
    });

    const second = await app.inject({
      method: 'POST',
      url: '/api/v1/wallet/me/pay',
      headers: { authorization: `Bearer ${studentToken}` },
      payload: { merchantQrCodeId, amount: '10000', idempotencyKey: key, pinToken: studentPinToken }
    });

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect(JSON.parse(first.payload).transaction.id).toBe(JSON.parse(second.payload).transaction.id);

    // Balance only debited once
    const walletRes = await app.inject({
      method: 'GET',
      url: '/api/v1/wallet/me',
      headers: { authorization: `Bearer ${studentToken}` }
    });
    expect(JSON.parse(walletRes.payload).balance).toBe('90000');
  });

  it('rejects unauthenticated requests', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/wallet/me/pay',
      payload: { merchantQrCodeId, amount: '10000', idempotencyKey: 'pay_noauth', pinToken: 'dummy' }
    });
    expect(res.statusCode).toBe(401);
  });
});
