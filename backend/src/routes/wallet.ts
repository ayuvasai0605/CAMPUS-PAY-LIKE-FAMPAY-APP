import { Router, Request } from 'express'
import { wallets, transactions, idempotencyKeys, users } from '../store'
import { authMiddleware, TokenPayload } from '../middleware/auth'

const router = Router()

type AuthedRequest = Request & { user: TokenPayload }

// GET /api/v1/wallet/me
router.get('/me', (_req, res) => {
  const req = _req as unknown as AuthedRequest
  const wallet = wallets[req.user.userId]
  if (!wallet) {
    return res.status(404).json({ error: 'not_found', message: 'Wallet not found' })
  }
  const remaining =
    Number(wallet.dailyLimit) - Number(wallet.spentToday)
  return res.json({
    wallet: {
      ...wallet,
      remaining: String(Math.max(0, remaining)),
    },
  })
})

// POST /api/v1/wallet/me/pay
router.post('/me/pay', async (_req, res) => {
  const req = _req as unknown as AuthedRequest
  const { merchantQrCodeId, amount, idempotencyKey, pinToken } = _req.body as {
    merchantQrCodeId?: string
    amount?: string
    idempotencyKey?: string
    pinToken?: string
  }

  if (!merchantQrCodeId || !amount || !idempotencyKey || !pinToken) {
    return res.status(400).json({ error: 'bad_request', message: 'All payment fields are required' })
  }

  if (idempotencyKeys.has(idempotencyKey)) {
    return res.status(409).json({ error: 'duplicate', message: 'Duplicate idempotency key' })
  }
  idempotencyKeys.add(idempotencyKey)

  const wallet = wallets[req.user.userId]
  if (!wallet) {
    return res.status(404).json({ error: 'not_found', message: 'Wallet not found' })
  }
  if (wallet.isFrozen) {
    return res.status(403).json({ error: 'frozen', message: 'Wallet is frozen' })
  }
  if (Number(amount) <= 0) {
    return res.status(400).json({ error: 'bad_request', message: 'Amount must be positive' })
  }
  if (Number(wallet.balance) < Number(amount)) {
    return res.status(400).json({ error: 'insufficient_funds', message: 'Insufficient funds' })
  }
  if (Number(wallet.spentToday) + Number(amount) > Number(wallet.dailyLimit)) {
    return res.status(400).json({ error: 'limit_exceeded', message: 'Daily limit exceeded' })
  }

  // Find merchant by QR code id
  const merchant = users.find((u) => u.role === 'MERCHANT')
  const counterpartyName = merchant ? merchant.name : 'Merchant'

  wallet.balance = String(Number(wallet.balance) - Number(amount))
  wallet.spentToday = String(Number(wallet.spentToday) + Number(amount))

  const transaction: any = {
    id: `txn_${Date.now()}`,
    walletId: wallet.id,
    type: 'PAYMENT',
    amount,
    counterpartyName,
    status: 'SUCCESS',
    createdAt: new Date().toISOString(),
  }
  transactions.push(transaction)

  const remaining = Number(wallet.dailyLimit) - Number(wallet.spentToday)
  return res.json({
    success: true,
    wallet: { ...wallet, remaining: String(Math.max(0, remaining)) },
    transaction,
  })
})

// GET /api/v1/wallet/me/transactions
router.get('/me/transactions', (_req, res) => {
  const req = _req as unknown as AuthedRequest
  const wallet = wallets[req.user.userId]
  if (!wallet) {
    return res.status(404).json({ error: 'not_found', message: 'Wallet not found' })
  }
  const userTxns = transactions.filter((t) => t.walletId === wallet.id)
  return res.json({ transactions: userTxns })
})

// GET /api/v1/wallet/:studentId  (parent view)
router.get('/:studentId', (_req, res) => {
  const { studentId } = _req.params as { studentId: string }
  if (!studentId) {
    return res.status(400).json({ error: 'bad_request', message: 'studentId required' })
  }
  const wallet = wallets[studentId]
  if (!wallet) {
    return res.status(404).json({ error: 'not_found', message: 'Wallet not found' })
  }
  const remaining = Number(wallet.dailyLimit) - Number(wallet.spentToday)
  return res.json({
    ...wallet,
    remaining: String(Math.max(0, remaining)),
  })
})

// POST /api/v1/wallet/:studentId/deposit  (parent deposit)
router.post('/:studentId/deposit', (_req, res) => {
  const req = _req as unknown as AuthedRequest
  const { studentId } = _req.params as { studentId: string }
  const { amount, idempotencyKey, note } = _req.body as {
    amount?: string
    idempotencyKey?: string
    note?: string
  }

  if (!studentId || !amount || !idempotencyKey) {
    return res.status(400).json({ error: 'bad_request', message: 'studentId, amount and idempotencyKey are required' })
  }
  if (idempotencyKeys.has(idempotencyKey)) {
    return res.status(409).json({ error: 'duplicate', message: 'Duplicate idempotency key' })
  }
  idempotencyKeys.add(idempotencyKey)

  const wallet = wallets[studentId]
  if (!wallet) {
    return res.status(404).json({ error: 'not_found', message: 'Wallet not found' })
  }

  wallet.balance = String(Number(wallet.balance) + Number(amount))

  const transaction: any = {
    id: `txn_${Date.now()}`,
    walletId: wallet.id,
    type: 'DEPOSIT',
    amount,
    counterpartyName: 'Parent',
    status: 'SUCCESS',
    createdAt: new Date().toISOString(),
  }
  transactions.push(transaction)

  const remaining = Number(wallet.dailyLimit) - Number(wallet.spentToday)
  return res.json({
    success: true,
    wallet: { ...wallet, remaining: String(Math.max(0, remaining)) },
    transaction,
  })
})

// PATCH /api/v1/wallet/:studentId/limit  (parent limit update)
router.patch('/:studentId/limit', (_req, res) => {
  const { studentId } = _req.params as { studentId: string }
  const { dailyLimit } = _req.body as { dailyLimit?: string }
  if (!studentId || !dailyLimit) {
    return res.status(400).json({ error: 'bad_request', message: 'studentId and dailyLimit are required' })
  }
  const wallet = wallets[studentId]
  if (!wallet) {
    return res.status(404).json({ error: 'not_found', message: 'Wallet not found' })
  }
  wallet.dailyLimit = dailyLimit
  const remaining = Number(wallet.dailyLimit) - Number(wallet.spentToday)
  return res.json({
    success: true,
    wallet: { ...wallet, remaining: String(Math.max(0, remaining)) },
    dailyLimit: wallet.dailyLimit,
  })
})

// POST /api/v1/wallet/:studentId/freeze
router.post('/:studentId/freeze', (_req, res) => {
  const { studentId } = _req.params as { studentId: string }
  const wallet = wallets[studentId]
  if (!wallet) {
    return res.status(404).json({ error: 'not_found', message: 'Wallet not found' })
  }
  wallet.isFrozen = true
  return res.json({ success: true, wallet, isFrozen: true })
})

// POST /api/v1/wallet/:studentId/unfreeze
router.post('/:studentId/unfreeze', (_req, res) => {
  const { studentId } = _req.params as { studentId: string }
  const wallet = wallets[studentId]
  if (!wallet) {
    return res.status(404).json({ error: 'not_found', message: 'Wallet not found' })
  }
  wallet.isFrozen = false
  return res.json({ success: true, wallet, isFrozen: false })
})

export { router as walletRouter }
