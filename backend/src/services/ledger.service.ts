// src/services/ledger.service.ts

import { PrismaClient, TransactionStatus, TransactionType, Prisma } from '@prisma/client';
import { AdvisoryLock } from '../utils/idempotency';
import { AppError } from '../middleware/errorHandler';

const prisma = new PrismaClient();

export interface TransferParams {
  fromWalletId: string | null;  // null for deposits
  toWalletId: string;
  amount: bigint;               // positive paise
  type: TransactionType;
  idempotencyKey: string;
  note?: string;
}

export interface TransferResult {
  transaction: any;
  fromWalletBalance: bigint | null;
  toWalletBalance: bigint;
}

export class LedgerService {
  /**
   * Execute an atomic double-entry transfer.
   * Uses PostgreSQL advisory locks for idempotency key serialization.
   * All money math in BigInt (paise).
   */
  async transfer(params: TransferParams): Promise<TransferResult> {
    const { fromWalletId, toWalletId, amount, type, idempotencyKey, note } = params;

    if (amount <= 0n) {
      throw new AppError('INVALID_AMOUNT', 'Amount must be positive');
    }

    // Advisory lock on idempotency key hash to serialize retries
    await AdvisoryLock.acquire(idempotencyKey);

    try {
      // Check idempotency first (outside transaction for early exit)
      const existing = await prisma.transaction.findUnique({
        where: { idempotencyKey },
        select: { id: true, status: true, fromWalletId: true, toWalletId: true, amount: true }
      });

      if (existing) {
        if (existing.status === TransactionStatus.SUCCESS) {
          // Return original result for idempotent retry
          const [fromBal, toBal] = await Promise.all([
            fromWalletId ? this.getWalletBalance(fromWalletId) : Promise.resolve(null),
            this.getWalletBalance(toWalletId)
          ]);
          return { transaction: existing, fromWalletBalance: fromBal, toWalletBalance: toBal };
        }
        // If PENDING/FAILED, we'll overwrite in the transaction below
      }

      // Execute in a single database transaction
      const result = await prisma.$transaction(async (tx) => {
        // Lock wallets in consistent order to prevent deadlocks
        const walletIds = [fromWalletId, toWalletId].filter(Boolean) as string[];
        const sortedIds = [...walletIds].sort();

        for (const walletId of sortedIds) {
          await tx.$queryRaw`SELECT 1 FROM "Wallet" WHERE id = ${walletId} FOR UPDATE`;
        }

        // Re-check idempotency inside transaction
        const existingTx = await tx.transaction.findUnique({
          where: { idempotencyKey }
        });
        if (existingTx?.status === TransactionStatus.SUCCESS) {
          const [fromBal, toBal] = await Promise.all([
            fromWalletId ? this.getWalletBalanceTx(tx, fromWalletId) : Promise.resolve(null),
            this.getWalletBalanceTx(tx, toWalletId)
          ]);
          return { transaction: existingTx, fromWalletBalance: fromBal, toWalletBalance: toBal };
        }

        // Validate source wallet (if not deposit)
        if (fromWalletId) {
          const fromWallet = await tx.wallet.findUnique({ where: { id: fromWalletId } });
          if (!fromWallet) throw new AppError('NOT_FOUND', 'Source wallet not found');
          if (fromWallet.isFrozen) throw new AppError('WALLET_FROZEN', 'Source wallet is frozen');
          if (fromWallet.balance < amount) throw new AppError('INSUFFICIENT_BALANCE', 'Insufficient balance');
        }

        // Validate destination wallet
        const toWallet = await tx.wallet.findUnique({ where: { id: toWalletId } });
        if (!toWallet) throw new AppError('NOT_FOUND', 'Destination wallet not found');
        if (toWallet.isFrozen) throw new AppError('WALLET_FROZEN', 'Destination wallet is frozen');

        // Create/update transaction record
        const transaction = await tx.transaction.upsert({
          where: { idempotencyKey },
          update: {
            status: TransactionStatus.SUCCESS,
            completedAt: new Date(),
            fromWalletId,
            toWalletId,
            amount,
            type,
            note
          },
          create: {
            idempotencyKey,
            fromWalletId,
            toWalletId,
            amount,
            type,
            status: TransactionStatus.SUCCESS,
            note,
            completedAt: new Date()
          }
        });

        // Apply balance changes
        if (fromWalletId) {
          await tx.wallet.update({
            where: { id: fromWalletId },
            data: { balance: { decrement: amount } }
          });
        }
        await tx.wallet.update({
          where: { id: toWalletId },
          data: { balance: { increment: amount } }
        });

        // Fetch final balances
        const [fromBal, toBal] = await Promise.all([
          fromWalletId ? this.getWalletBalanceTx(tx, fromWalletId) : Promise.resolve(null),
          this.getWalletBalanceTx(tx, toWalletId)
        ]);

        return { transaction, fromWalletBalance: fromBal, toWalletBalance: toBal };
      }, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 5000,
        timeout: 10000
      });

      return result;
    } finally {
      await AdvisoryLock.release(idempotencyKey);
    }
  }

  private async getWalletBalance(walletId: string): Promise<bigint> {
    const wallet = await prisma.wallet.findUnique({ where: { id: walletId }, select: { balance: true } });
    return wallet?.balance ?? 0n;
  }

  private async getWalletBalanceTx(tx: Prisma.TransactionClient, walletId: string): Promise<bigint> {
    const wallet = await tx.wallet.findUnique({ where: { id: walletId }, select: { balance: true } });
    return wallet?.balance ?? 0n;
  }
}
