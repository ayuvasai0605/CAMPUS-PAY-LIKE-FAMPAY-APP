// src/services/limit.service.ts

import { PrismaClient, TransactionType, TransactionStatus } from '@prisma/client';
import { AppError } from '../middleware/errorHandler';

const prisma = new PrismaClient();

export class LimitService {
  /**
   * Check if a payment would exceed the daily limit.
   * Returns current spentToday and whether payment is allowed.
   */
  async checkDailyLimit(walletId: string, amount: bigint): Promise<{
    allowed: boolean;
    spentToday: bigint;
    dailyLimit: bigint;
    remaining: bigint;
  }> {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [wallet, spentResult] = await Promise.all([
      prisma.wallet.findUnique({
        where: { id: walletId },
        select: { dailyLimit: true, spendControls: { select: { dailyLimit: true, blockedCategories: true } } }
      }),
      prisma.transaction.aggregate({
        where: {
          fromWalletId: walletId,
          type: TransactionType.PAYMENT,
          status: TransactionStatus.SUCCESS,
          createdAt: { gte: todayStart }
        },
        _sum: { amount: true }
      })
    ]);

    if (!wallet) throw new AppError('NOT_FOUND', 'Wallet not found');

    const dailyLimit = wallet.spendControls[0]?.dailyLimit ?? wallet.dailyLimit;
    const spentToday = spentResult._sum.amount ?? 0n;
    const remaining = dailyLimit - spentToday;
    const allowed = amount <= remaining;

    return { allowed, spentToday, dailyLimit, remaining };
  }

  /**
   * Get spend summary for wallet (used in responses).
   */
  async getSpendSummary(walletId: string): Promise<{
    spentToday: bigint;
    dailyLimit: bigint;
    remaining: bigint;
  }> {
    const { spentToday, dailyLimit, remaining } = await this.checkDailyLimit(walletId, 0n);
    return { spentToday, dailyLimit, remaining };
  }
}
