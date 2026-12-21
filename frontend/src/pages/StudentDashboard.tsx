import React, { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { z } from 'zod'

const paySchema = z.object({
  merchantQrCodeId: z.string().min(1),
  amount: z.string().regex(/^\d+$/, 'Amount must be positive integer paise'),
  idempotencyKey: z.string().min(1).max(100),
  pinToken: z.string().min(1),
})

export function StudentDashboard() {
  const navigate = useNavigate()
  const { search } = useNavigate()
  const [wallet, setWallet] = useState({
    balance: '0',
    dailyLimit: '50000',
    spentToday: '0',
    remaining: '50000',
    isFrozen: false,
  })
  const [transactions, setTransactions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [payLoading, setPayLoading] = useState(false)
  const [payError, setPayError] = useState<string | null>(null)
  const [depositLoading, setDepositLoading] = useState(false)
  const [depositError, setDepositError] = useState<string | null>(null)

  const apiBase = 'http://localhost:3000/api/v1'
  const token = localStorage.getItem('campuspay-token')

  useEffect(() => {
    if (!token) {
      // Navigate back to auth if no token
      const navigate = useNavigate()
      navigate('/auth')
    }
  }, [token])

  useEffect(() => {
    async function fetchWallet() {
      setLoading(true)
      try {
        const res = await fetch(`${apiBase}/wallet/me`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = await res.json()
        if (!res.ok) {
          setError(data.message || 'Failed to fetch wallet')
          setLoading(false)
          return
        }
        setWallet({
          balance: data.wallet.balance,
          dailyLimit: data.wallet.dailyLimit,
          spentToday: data.wallet.spentToday,
          remaining: data.wallet.remaining || (Number(data.wallet.dailyLimit) - Number(data.wallet.spentToday)),
          isFrozen: data.wallet.isFrozen,
        })
      } catch (err) {
        setError('Network error')
      } finally {
        setLoading(false)
        fetchTransactions()
      }
    }
    fetchWallet()
  }, [token])

  useEffect(() => {
    async function fetchTransactions() {
      if (!token) return
      try {
        const res = await fetch(`${apiBase}/wallet/me/transactions`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = await res.json()
        if (!res.ok) {
          setError(data.message || 'Failed to fetch transactions')
          return
        }
        setTransactions(data.transactions)
      } catch (err) {
        setError('Network error')
      }
    }
    fetchTransactions()
  }, [token])

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault()
    setPayLoading(true)
    setPayError(null)

    const parsed = paySchema.safeParse({
      merchantQrCodeId: document.getElementById('merchant-qr')?.value,
      amount: document.getElementById('amount')?.value,
      idempotencyKey: document.getElementById('idempotency-key')?.value,
      pinToken: token,
    })

    if (!parsed.success) {
      setPayError(parsed.error.errors[0].message)
      setPayLoading(false)
      return
    }

    try {
      const res = await fetch(`${apiBase}/wallet/me/pay`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          merchantQrCodeId: parsed.data.merchantQrCodeId,
          amount: parsed.data.amount,
          idempotencyKey: parsed.data.idempotencyKey,
          pinToken: token,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        setPayError(data.message || data.error || 'Payment failed')
        setPayLoading(false)
        return
      }

      // Refresh wallet and transactions
      setWallet(data.wallet)
      fetchTransactions()

      // Show success and reset form
      alert('Payment successful!')
      ;(document.getElementById('pay-form') as HTMLFormElement).reset()
    } catch (err) {
      setPayError('Network error')
    } finally {
      setPayLoading(false)
    }
  }

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault()
    setDepositLoading(true)
    setDepositError(null)

    const amountInput = document.getElementById('deposit-amount') as HTMLInputElement | null
    const noteInput = document.getElementById('deposit-note') as HTMLInputElement | null

    if (!amountInput?.value || Number(amountInput.value) <= 0) {
      setDepositError('Amount must be positive')
      setDepositLoading(false)
      return
    }

    try {
      const res = await fetch(`${apiBase}/wallet/me/pay`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          merchantQrCodeId: 'deposit_dummy',
          amount: amountInput.value,
          idempotencyKey: `deposit_${Date.now()}`,
          pinToken: token,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        setDepositError(data.message || data.error || 'Deposit failed')
        setDepositLoading(false)
        return
      }

      setWallet(data.wallet)
      fetchTransactions()
      alert('Deposit successful!')
      ;(noteInput!.value = ''), (amountInput!.value = '')
    } catch (err) {
      setDepositError('Network error')
    } finally {
      setDepositLoading(false)
    }
  }

  if (!token) return null

  return (
    <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto' }}>
      <h1>Student Dashboard</h1>

      {/* Wallet Info */}
      <div style={{ marginBottom: '1.5rem', padding: '1rem', background: '#e2e6f0', borderRadius: '6px' }}>
        <h3>Wallet Balance</h3>
        <div style={{ fontSize: '2rem', fontWeight: 'bold', marginBottom: '0.5rem' }}>
          ₹{wallet.balance}
        </div>
        <div style={{ color: '#666' }}>
          Daily Limit: ₹{wallet.dailyLimit} | Spent Today: ₹{wallet.spentToday}
          {wallet.isFrozen && <span style={{ color: 'red', marginLeft: '1rem' }>:warning: Frozen</span>}
        </div>
        <div>
          Remaining: ₹{wallet.remaining}
        </div>
      </div>

      {/* Pay Merchant Section */}
      {!wallet.isFrozen && (
        <div style={{ marginBottom: '1.5rem' }}>
          <h4>Pay Merchant</h4>
          <p>Scan merchant QR code or enter QR Code ID</p>
          <form id="pay-form" onSubmit={handlePay} style={{ marginTop: '1rem' }}>
            <div style={{ marginBottom: '0.5rem' }}>
              <label style={{ display: 'block', marginBottom: '0.3rem' }}>Merchant QR Code ID</label>
              <input
                id="merchant-qr"
                type="text"
                placeholder="merch_canteen_001"
                required
              />
            </div>
            <div style={{ marginBottom: '0.5rem' }}>
              <label style={{ display: 'block', marginBottom: '0.3rem' }}>Amount (paise)</label>
              <input
                id="amount"
                type="number"
                min="1"
                placeholder="15000"
                required
              />
            </div>
            <div style={{ marginBottom: '0.5rem' }}>
              <label style={{ display: 'block', marginBottom: '0.3rem' }}>Idempotency Key</label>
              <input
                id="idempotency-key"
                type="text"
                placeholder="pay_abc123_unique"
                required
              />
            </div>
            <button type="submit" disabled={payLoading} style={{ width: '100%' }}>
              {payLoading ? 'Processing...' : 'Pay Merchant'}
            </button>
          </form>
          <p style={{ fontSize: '0.8rem', marginTop: '0.5rem', color: '#666' }}>
            Amount is in paise (1 INR = 100 paise). Example: 15000 = ₹150
          </p>
        </div>
      )}

      {/* Deposit Section for Parents */}
      {wallet.isFrozen && wallet.balance === '0' && (
        <p style={{ color: 'red', marginBottom: '1rem' }}>Wallet is frozen. Contact admin to unfreeze.</p>
      )}

      {/* Transaction History */}
      <div style={{ marginTop: '2rem' }}>
        <h4>Transaction History</h4>
        {loading ? (
          <p>Loading transactions...</p>
        ) : transactions.length === 0 ? (
          <p>No transactions yet.</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '1rem' }}>
            <thead>
              <tr style={{ background: '#f0f2f5', color: '#333' }}>
                <th style={padding: '0.5rem'} style={{ padding: '0.5rem' }}>Date</th>
                <th style={padding: '0.5rem'} style={{ padding: '0.5rem' }}>Type</th>
                <th style={padding: '0.5rem'} style={{ padding: '0.5rem' }}>Amount</th>
                <th style={padding: '0.5rem'} style={{ padding: '0.5rem' }}>Counterparty</th>
                <th style={padding: '0.5rem'} style={{ padding: '0.5rem' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((t) => (
                <tr key={t.id} style={{ borderBottom: '1px solid #e0e0e0' }}>
                  <td style={{ padding: '0.5rem' }}>{new Date(t.createdAt).toLocaleDateString()}</td>
                  <td style={{ padding: '0.5rem' }}>{t.type}</td>
                  <td style={{ padding: '0.5rem' }}>₹{t.amount}</td>
                  <td style={{ padding: '0.5rem' }}>
                    {t.counterpartyName || 'Deposit'}
                  </td>
                  <td style={{ padding: '0.5rem' }}>
                    {t.status === 'SUCCESS' ? 'Success' : t.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}