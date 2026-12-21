type User = {
  id: string
  phone: string
  name: string
  role: 'STUDENT' | 'PARENT' | 'MERCHANT' | 'ADMIN'
}

type Wallet = {
  id: string
  userId: string
  balance: string // in paise, stored as string to match frontend
  dailyLimit: string
  spentToday: string
  isFrozen: boolean
}

type Transaction = {
  id: string
  walletId: string
  type: 'DEPOSIT' | 'PAYMENT'
  amount: string
  counterpartyName: string
  status: 'SUCCESS' | 'FAILED'
  createdAt: string
}

type QrCode = {
  id: string
  merchantId: string
  qrCodeId: string
  qrDataUrl: string
}

const users: User[] = [
  { id: 'user_student_1', phone: '9000000001', name: 'Alice', role: 'STUDENT' },
  { id: 'user_parent_1', phone: '9000000002', name: 'Bob', role: 'PARENT' },
  { id: 'user_merchant_1', phone: '9000000003', name: 'Campus Canteen', role: 'MERCHANT' },
  { id: 'user_admin_1', phone: '9000000004', name: 'Admin', role: 'ADMIN' },
]

const wallets: Record<string, Wallet> = {
  user_student_1: {
    id: 'wallet_1',
    userId: 'user_student_1',
    balance: '15000',
    dailyLimit: '50000',
    spentToday: '0',
    isFrozen: false,
  },
}

const transactions: Transaction[] = []

const qrCodes: QrCode[] = [
  {
    id: 'qr_1',
    merchantId: 'user_merchant_1',
    qrCodeId: 'merch_canteen_001',
    qrDataUrl:
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  },
]

const idempotencyKeys: Set<string> = new Set()

export { users, wallets, transactions, qrCodes, idempotencyKeys }
export type { User, Wallet, Transaction, QrCode }
