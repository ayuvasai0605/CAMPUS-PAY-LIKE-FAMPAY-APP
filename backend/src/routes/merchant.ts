import { Router } from 'express'
import { users, qrCodes } from '../store'
import { signToken } from '../middleware/auth'

const router = Router()

// GET /api/v1/merchant/me/sales
router.get('/me/sales', (_req, res) => {
  const merchant = users.find((u) => u.role === 'MERCHANT')
  if (!merchant) {
    return res.status(404).json({ error: 'not_found', message: 'Merchant not found' })
  }
  const walletId = `wallet_${merchant.id.split('_').pop()}`
  // demo totals
  return res.json({
    totalSales: '0',
    totalTransactions: 0,
    todaySales: '0',
  })
})

// GET /api/v1/merchant/me/qr
router.get('/me/qr', (_req, res) => {
  const merchant = users.find((u) => u.role === 'MERCHANT')
  if (!merchant) {
    return res.status(404).json({ error: 'not_found', message: 'Merchant not found' })
  }
  const qr = qrCodes.find((q) => q.merchantId === merchant.id) || qrCodes[0]
  return res.json({
    qrCodeId: qr.qrCodeId,
    qrDataUrl: qr.qrDataUrl,
  })
})

export { router as merchantRouter }
