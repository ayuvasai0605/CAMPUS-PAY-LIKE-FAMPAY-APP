import React, { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

export function ParentDashboard() {
  const navigate = useNavigate()
  const { studentId } = useParams<{ studentId: string }>()
  const [wallet, setWallet] = useState({
    balance: '0',
    dailyLimit: '50000',
    spentToday: '0',
    remaining: '50000',
    isFrozen: false,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [depositLoading, setDepositLoading] = useState(false)
  const [depositError, setDepositError] = useState<string | null>(null)
  const [limitLoading, setLimitLoading] = useState(false)
  const [limitError, setLimitError] = useState<string | null>(null)

  const apiBase = 'http://localhost:3000/api/v1'
  const token = localStorage.getItem('campuspay-token')

  useEffect(() => {
    if (!token) {
      const navigate = useNavigate()
      navigate('/auth')
    }
  }, [token])

  useEffect(() => {
    async function fetchWallet() {
      setLoading(true)
      try {
        const res = await fetch(`${apiBase}/wallet/${studentId}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = await res.json()
        if (!res.ok) {
          setError(data.message || 'Failed to fetch wallet')
          setLoading(false)
          return
        }
        setWallet({
          balance: data.balance,
          dailyLimit: data.dailyLimit,
          spentToday: data.spentToday,
          remaining: data.remaining,
          isFrozen: data.isFrozen,
        })
      } catch (err) {
        setError('Network error')
      } finally {
        setLoading(false)
      }
    }
    fetchWallet()
  }, [token, studentId])

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault()
    setDepositLoading(true)
    setDepositError(null)

    const amountInput = document.getElementById('deposit-amount') as HTMLInputElement | null

    if (!amountInput?.value || Number(amountInput.value) <= 0) {
      setDepositError('Amount must be positive')
      setDepositLoading(false)
      return
    }

    try {
      const res = await fetch(`${apiBase}/wallet/${studentId}/deposit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountInput.value,
          idempotencyKey: `deposit_${Date.now()}`,
          note: 'Monthly allowance',
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        setDepositError(data.message || data.error || 'Deposit failed')
        setDepositLoading(false)
        return
      }

        setWallet(data.wallet)
      alert('Deposit successful!')
      ;(amountInput!.value = '')
    } catch (err) {
      setDepositError('Network error')
    } finally {
      setDepositLoading(false)
    }
  }

  const handleLimitUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    setLimitLoading(true)
    setLimitError(null)

    const dailyLimitInput = document.getElementById('daily-limit') as HTMLInputElement | null

    if (!dailyLimitInput?.value || Number(dailyLimitInput.value) <= 0) {
      setLimitError('Daily limit must be positive')
      setLimitLoading(false)
      return
    }

    try {
      const res = await fetch(`${apiBase}/wallet/${studentId}/limit`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          dailyLimit: dailyLimitInput.value,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        setLimitError(data.message || data.error || 'Limit update failed')
        setLimitLoading(false)
        return
      }

      setWallet({ ...wallet, dailyLimit: data.dailyLimit })
      alert('Daily limit updated successfully!')
      ;(dailyLimitInput!.value = '')
    } catch (err) {
      setLimitError('Network error')
    } finally {
      setLimitLoading(false)
    }
  }

  const handleFreeze = async () => {
    if (!window.confirm('Are you sure you want to freeze this wallet?')) return

    try {
      const res = await fetch(`${apiBase}/wallet/${studentId}/freeze`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      })

      const data = await res.json()
      if (!res.ok) {
        setError(data.message || 'Freeze failed')
        return
      }

      setWallet({ ...wallet, isFrozen: true })
      alert('Wallet frozen successfully!')
    } catch (err) {
      setError('Network error')
    }
  }

  const handleUnfreeze = async () => {
    if (!window.confirm('Are you sure you want to unfreeze this wallet?')) return

    try {
      const res = await fetch(`${apiBase}/wallet/${studentId}/unfreeze`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      })

      const data = await res.json()
      if (!res.ok) {
        setError(data.message || 'Unfreeze failed')
        return
      }

      setWallet({ ...wallet, isFrozen: false })
      alert('Wallet unfrozen successfully!')
    } catch (err) {
      setError('Network error')
    }
  }

  if (!token || !studentId) return null

  return (
    <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto' }}>
      <h1>Parent Dashboard</h1>

      {error && (
        <div style={{ marginBottom: '1rem', padding: '0.5rem', background: '#f8d7da', borderRadius: '4px' }}>
          <strong>Error:</strong> {error}
        </div>
      )}

      {/* Wallet Info */}
      <div style={{ marginBottom: '1.5rem', padding: '1rem', background: '#e2e6f0', borderRadius: '6px' }}>
        <h3>{studentId ? `Student ${studentId}` : 'Student'} Wallet</h3>
        <div style={{ fontSize: '2rem', fontWeight: 'bold', marginBottom: '0.5rem' }}>
          ₹{wallet.balance}
        </div>
        <div style={{ color: '#666' }}>
          Daily Limit: ₹{wallet.dailyLimit} | Spent Today: ₹{wallet.spentToday}
          {wallet.isFrozen && <span style={{ color: 'red', marginLeft: '1rem' }}>:warning: Frozen</span>}
        </div>
        <div>
          Remaining: ₹{wallet.remaining}
        </div>
      </div>

      {/* Deposit Section */}
      <div style={{ marginBottom: '1.5rem' }}>
        <h4>Deposit Funds</h4>
        <p>Add funds to your child's wallet</p>
        <form onSubmit={handleDeposit} style={{ marginTop: '1rem' }}>
          <div style={{ marginBottom: '0.5rem' }}>
            <label style={{ display: 'block', marginBottom: '0.3rem' }}>Amount (paise)</label>
            <input
              id="deposit-amount"
              type="number"
              min="1"
              placeholder="100000"
              required
            />
          </div>
          <button type="submit" disabled={depositLoading} style={{ width: '100%' }}>
            {depositLoading ? 'Depositing...' : 'Deposit'}
          </button>
        </form>
      </div>

      {/* Limit Control Section */}
      <div style={{ marginBottom: '1.5rem' }}>
        <h4>Update Daily Spending Limit</h4>
        <p>Set the daily spending limit for your child</p>
        <form onSubmit={handleLimitUpdate} style={{ marginTop: '1rem' }}>
          <div style={{ marginBottom: '0.5rem' }}>
            <label style={{ display: 'block', marginBottom: '0.3rem' }}>
              New Daily Limit (paise)
            </label>
            <input
              id="daily-limit"
              type="number"
              min="1"
              placeholder="50000"
              required
            />
          </div>
          <button type="submit" disabled={limitLoading} style={{ width: '100%' }}>
            {limitLoading ? 'Updating...' : 'Update Limit'}
          </button>
        </form>
      </div>

      {/* Freeze/Unfreeze Section */}
      {wallet.isFrozen ? (
        <div style={{ marginBottom: '1.5rem', padding: '0.5rem', background: '#f8d7da', borderRadius: '4px' }}>
          <strong>Wallet is frozen</strong>. No payments can be made.
          <br />
          <button
            onClick={handleUnfreeze}
            style={{
              marginTop: '0.5rem',
              background: '#28a745',
              color: 'white',
              border: 'none',
              padding: '0.5rem 1rem',
              borderRadius: '4px',
              cursor: 'pointer',
            }}
          >
            Unfreeze Wallet
          </button>
        </div>
      ) : (
        <div style={{ marginBottom: '1.5rem', padding: '0.5rem', background: '#d1e7dd', borderRadius: '4px' }}>
          <strong>Wallet is active</strong>.
          <br />
          <button
            onClick={handleFreeze}
            style={{
              marginTop: '0.5rem',
              background: '#dc3545',
              color: 'white',
              border: 'none',
              padding: '0.5rem 1rem',
              borderRadius: '4px',
              cursor: 'pointer',
            }}
          >
            Freeze Wallet
          </button>
        </div>
      )}

      {/* Transaction History */}
      <div style={{ marginTop: '2rem' }}>
        <h4>Transaction History</h4>
        {loading ? (
          <p>Loading transactions...</p>
        ) : wallet.balance === '0' && wallet.spentToday === '0' ? (
          <p>No transactions yet.</p>
        ) : (
          <p>Transactions for this student would appear here</p>
        )}
      </div>
    </div>
  )
}