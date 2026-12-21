// src/services/report.service.ts

import { PrismaClient, TransactionStatus } from '@prisma/client';

const prisma = new PrismaClient();

export class ReportService {
  /**
   * Generate settlement CSV data for admin export.
   */
  async getSettlementReport(): Promise<string> {
    const transactions = await prisma.transaction.findMany({
      where: { status: TransactionStatus.SUCCESS },
      orderBy: { createdAt: 'desc' },
      include: {
        fromWallet: { include: { user: { select: { name: true, phone: true } } } },
        toWallet: { include: { user: { select: { name: true, phone: true } } } }
      }
    });

    const lines = [
      'id,type,amount,status,note,fromWalletUser,fromWalletPhone,toWalletUser,toWalletPhone,createdAt'
    ];

    for (const t of transactions) {
      lines.push([
        t.id,
        t.type,
        t.amount.toString(),
        t.status,
        `"${t.note ?? ''}"`,
        t.fromWallet?.user.name ?? '',
        t.fromWallet?.user.phone ?? '',
        t.toWallet.user.name,
        t.toWallet.user.phone,
        t.createdAt.toISOString()
      ].join(','));
    }

    return lines.join('\n');
  }
}
