import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

export function MerchantDashboard() {
  const navigate = useNavigate()
  const [sales, setSales] = useState({
    totalSales: '0',
    totalTransactions: 0,
    todaySales: '0',
  })
  const [transactions, setTransactions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [qrData, setQrData] = useState<{ qrCodeId: string; qrDataUrl: string } | null>(null)
  const token = localStorage.getItem('campuspay-token')

  useEffect(() => {
    if (!token) {
      const navigate = useNavigate()
      navigate('/auth')
    }
  }, [token])

  useEffect(() => {
    async function fetchSales() {
      setLoading(true)
      try {
        const res = await fetch(`${apiBase}/merchant/me/sales`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = await res.json()
        if (!res.ok) {
          setError(data.message || 'Failed to fetch sales')
          setLoading(false)
          return
        }
        setSales(data)
      } catch (err) {
        setError('Network error')
      } finally {
        setLoading(false)
        fetchTransactions()
      }
    }
    fetchSales()
  }, [token])

  useEffect(() => {
    async function fetchTransactions() {
      if (!token) return
      try {
        const res = await fetch(`${apiBase}/merchant/me/qr`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = await res.json()
        if (!res.ok) {
          setError(data.message || 'Failed to fetch QR')
          return
        }
        setQrData(data)
      } catch (err) {
        setError('Network error')
      }
    }
    fetchTransactions()
  }, [token])

  useEffect(() => {
    async function fetchTransactions() {
      if (!token) return
      try {
        const res = await fetch(`${apiBase}/merchant/me/sales`, {
          headers: { Authorization: `Bearer ${token}` },
          // This endpoint may need specific path - let's try transactions
        })
        // For now, let's just get a general overview
        setTransactions([])
      } catch (err) {
        setError('Network error')
      }
    }
    fetchTransactions()
  }, [token])

  const handleGenerateQr = async () => {
    if (!token) return

    try {
      const res = await fetch(`${apiBase}/merchant/me/qr`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      })

      const data = await res.json()
      if (!res.ok) {
        setError(data.message || 'Failed to generate QR')
        return
      }
      setQrData(data)
    } catch (err) {
      setError('Network error')
    }
  }

  if (!token) return null

  return (
    <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto' }}>
      <h1>Merchant Dashboard</h1>

      {error && (
        <div style={{ marginBottom: '1rem', padding: '0.5rem', background: '#f8d7da', borderRadius: '4px' }}>
          <strong>Error:</strong> {error}
        </div>
      )}

      {/* Sales Summary */}
      <div style={{ marginBottom: '1.5rem', padding: '1rem', background: '#e2e6f0', borderRadius: '6px' }}>
        <h3>Sales Summary</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div>
            <strong>Total Sales</strong>
            <div style={{ fontSize: '2rem', fontWeight: 'bold', marginTop: '0.2rem' }>₹{sales.totalSales}</div>
          </div>
          <div>
            <strong>Total Transactions</strong>
            <div style={{ fontSize: '2rem', fontWeight: 'bold', marginTop: '0.2rem' }}>{sales.totalTransactions}</div>
          </div>
          <div>
            <strong>Today's Sales</strong>
            <div style={{ fontSize: '2rem', fontWeight: 'bold', marginTop: '0.2rem' }>₹{sales.todaySales}</div>
          </div>
        </div>
      </div>

      {/* QR Code Section */}
      <div style={{ marginBottom: '1.5rem' }}>
        <h4>Merchant QR Code</h4>
        {qrData ? (
          <div>
            <img
              src={qrData.qrDataUrl}
              alt="Merchant QR Code"
              style={{ width: '200px', height: '200px', borderRadius: '4px', marginBottom: '0.5rem' }}
            />
            <p style={{ fontSize: '0.8rem', color: '#666' }}>QR Code ID: {qrData.qrCodeId}</p>
            <button
              onClick={handleGenerateQr}
              style={{
                marginTop: '0.5rem',
                background: '#007bff',
                color: 'white',
                border: 'none',
                padding: '0.5rem 1rem',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              Regenerate QR
            </button>
          </div>
        ) : (
          <p>No QR code generated yet. Click below to generate.</p>
        )}
      </div>

      {/* Recent Transactions */}
      <div style={{ marginTop: '2rem' }}>
        <h4>Recent Transactions</h4>
        {loading ? (
          <p>Loading transactions...</p>
        ) : transactions.length === 0 ? (
          <p>No transactions yet.</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '1rem' }}>
            <thead>
              <tr style={{ background: '#f0f2f5', color: '#333' }}>
                <th style={{ padding: '0.5rem' }}>Date</th>
                <th style={{ padding: '0.5rem' }}>Amount</th>
                <th style={{ padding: '0.5rem' }}>Payer</th>
                <th style={{ padding: '0.5rem' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((t) => (
                <tr key={t.id} style={{ borderBottom: '1px solid #e0e0e0' }}>
                  <td style={{ padding: '0.5rem' }}>{new Date(t.createdAt).toLocaleDateString()}</td>
                  <td style={{ padding: '0.5rem' }}>₹{t.amount}</td>
                  <td style={{ padding: '0.5rem' }}>{t.counterpartyName || 'Student'}</td>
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