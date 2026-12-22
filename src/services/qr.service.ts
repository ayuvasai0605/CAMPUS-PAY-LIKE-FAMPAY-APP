// src/services/qr.service.ts

import { MerchantCategory, PrismaClient } from '@prisma/client';
import QRCode from 'qrcode';

const prisma = new PrismaClient();

export class QrService {
  // Generate static merchant QR code data
  async generateMerchantQr(merchantId: string): Promise<{ qrCodeId: string; qrDataUrl: string }> {
    const qrCodeId = `merch_${merchantId}_${Date.now()}`;
    const payload = JSON.stringify({ type: 'MERCHANT_PAY', merchantId: qrCodeId });
    const qrDataUrl = await QRCode.toDataURL(payload, { width: 300, margin: 2 });

    await prisma.merchant.update({
      where: { id: merchantId },
      data: { qrCodeId }
    });

    return { qrCodeId, qrDataUrl };
  }

  // Validate QR code and return merchant info
  async validateMerchantQr(qrCodeId: string): Promise<{ merchantId: string; shopName: string; walletId: string; category: MerchantCategory } | null> {
    const merchant = await prisma.merchant.findUnique({
      where: { qrCodeId, isActive: true },
      include: { wallet: true }
    });
    if (!merchant) return null;
    return { merchantId: merchant.id, shopName: merchant.shopName, walletId: merchant.wallet.id, category: merchant.category };
  }
}
