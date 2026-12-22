import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

export function AdminDashboard() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [token] = useState(localStorage.getItem('campuspay-token'))
  const apiBase = 'http://localhost:3000/api/v1'

  useEffect(() => {
    if (!token) {
      navigate('/auth')
    }
  }, [token, navigate])

  useEffect(() => {
    async function fetchStats() {
      setLoading(true)
      try {
        // Try admin students endpoint
        const res = await fetch(`${apiBase}/admin/students`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = await res.json()
        // Just set some placeholder stats
        setStats({
          totalStudents: data.length || 0,
          totalParents: 0,
          totalMerchants: 0,
          totalTransactions: 0,
        })
      } catch (err) {
        setError('Network error')
      } finally {
        setLoading(false)
      }
    }
    fetchStats()
  }, [token])

  const [stats, setStats] = useState({
    totalStudents: 0,
    totalParents: 0,
    totalMerchants: 0,
    totalTransactions: 0,
  })

  const [students, setStudents] = useState<any[]>([])
  const [merchants, setMerchants] = useState<any[]>([])

  useEffect(() => {
    async function fetchStudents() {
      if (!token) return
      try {
        const res = await fetch(`${apiBase}/admin/students`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = await res.json()
        if (!res.ok) return
        setStudents(data.students || data || [])
      } catch (err) {
        setError('Network error fetching students')
      }
    }
    fetchStudents()

    async function fetchMerchants() {
      if (!token) return
      try {
        const res = await fetch(`${apiBase}/admin/merchants`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = await res.json()
        if (!res.ok) return
        setMerchants(data.merchants || data || [])
      } catch (err) {
        setError('Network error fetching merchants')
      }
    }
    fetchMerchants()
  }, [token])

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!token) return

    const nameInput = document.getElementById('student-name') as HTMLInputElement | null
    const phoneInput = document.getElementById('student-phone') as HTMLInputElement | null

    if (!nameInput?.value || !phoneInput?.value) {
      alert('Name and phone are required')
      return
    }

    try {
      const res = await fetch(`${apiBase}/admin/students`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: `user_${Date.now()}`,
          shopName: nameInput.value,
          category: 'CANTEEN' as const,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        alert(data.message || 'Failed to create student')
        return
      }
      alert('Student created successfully!')
      ;(nameInput!.value = ''), (phoneInput!.value = '')
    } catch (err) {
      alert('Network error')
    }
  }

  const handleCreateMerchant = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!token) return

    const nameInput = document.getElementById('merchant-name') as HTMLInputElement | null
    const categoryInput = document.getElementById('merchant-category') as HTMLInputElement | null

    if (!nameInput?.value || !categoryInput?.value) {
      alert('Name and category are required')
      return
    }

    try {
      const res = await fetch(`${apiBase}/admin/merchants`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: `user_${Date.now()}`,
          shopName: nameInput.value,
          category: categoryInput.value as 'CANTEEN' | 'STATIONERY' | 'FEST' | 'MESS',
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        alert(data.message || 'Failed to create merchant')
        return
      }
      alert('Merchant created successfully!')
      ;(nameInput!.value = ''), (categoryInput!.value = '')
    } catch (err) {
      alert('Network error')
    }
  }

  if (!token) return null

  return (
    <div style={{ padding: '2rem', maxWidth: '1200px', margin: '0 auto' }}>
      <h1>Admin Dashboard</h1>

      {error && (
        <div style={{ marginBottom: '1rem', padding: '0.5rem', background: '#f8d7da', borderRadius: '4px' }}>
          <strong>Error:</strong> {error}
        </div>
      )}

      {/* Stats Overview */}
      <div style={{ marginBottom: '1.5rem' }}>
        <h3>Overview</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '1rem' }}>
          <div>
            <strong>Students</strong>
            <div style={{ fontSize: '2rem', fontWeight: 'bold', marginTop: '0.2rem', color: '#007bff' } } >{stats.totalStudents}</div>
          </div>
          <div>
            <strong>Parents</strong>
            <div style={{ fontSize: '2rem', fontWeight: 'bold', marginTop: '0.2rem', color: '#6c75bd' } } >{stats.totalParents}</div>
          </div>
          <div>
            <strong>Merchants</strong>
            <div style={{ fontSize: '2rem', fontWeight: 'bold', marginTop: '0.2rem', color: '#28a745' } } >{stats.totalMerchants}</div>
          </div>
          <div>
            <strong>Transactions</strong>
            <div style={{ fontSize: '2rem', fontWeight: 'bold', marginTop: '0.2rem', color: '#dc3545' } } >{stats.totalTransactions}</div>
          </div>
        </div>
      </div>

      {/* Students Management */}
      <div style={{ marginBottom: '1.5rem' }}>
        <h3>Students</h3>
        <p>Onboard new students (create user + wallet)</p>
        <form onSubmit={handleCreateStudent} style={{ marginBottom: '1rem', padding: '1rem', background: '#f8f9fa', borderRadius: '4px' }}>
          <div style={{ marginBottom: '0.5rem' }}>
            <label style={{ display: 'block', marginBottom: '0.3rem' }}>Student Name</label>
            <input
              id="student-name"
              type="text"
              placeholder="John Doe"
              required
            />
          </div>
          <div style={{ marginBottom: '0.5rem' }}>
            <label style={{ display: 'block', marginBottom: '0.3rem' }}>Phone Number</label>
            <input
              id="student-phone"
              type="tel"
              placeholder="9000000001"
              required
            />
          </div>
          <button type="submit" style={{ width: '100%' }}>Create Student</button>
        </form>
        <div style={{ marginTop: '1rem', maxHeight: '300px', overflowY: 'auto' }}>
          {students.map((s: any) => (
            <div key={s.id} style={{ padding: '0.5rem', marginBottom: '0.5rem', background: '#e2e6f0', borderRadius: '4px' }}>
              <strong>Name:</strong> {s.name} &nbsp; <strong>Phone:</strong> {s.phone} &nbsp; <strong>Role:</strong> {s.role}
            </div>
          ))}
        </div>
      </div>

      {/* Merchants Management */}
      <div style={{ marginBottom: '1.5rem' }}>
        <h3>Merchants</h3>
        <p>Onboard new merchants</p>
        <form onSubmit={handleCreateMerchant} style={{ marginBottom: '1rem', padding: '1rem', background: '#f8f9fa', borderRadius: '4px' }}>
          <div style={{ marginBottom: '0.5rem' }}>
            <label style={{ display: 'block', marginBottom: '0.3rem' }}>Merchant Name</label>
            <input
              id="merchant-name"
              type="text"
              placeholder="Campus Canteen"
              required
            />
          </div>
          <div style={{ marginBottom: '0.5rem' }}>
            <label style={{ display: 'block', marginBottom: '0.3rem' }}>Category</label>
            <select
              id="merchant-category"
              required
            >
              <option value="CANTEEN">Canteen</option>
              <option value="STATIONERY">Stationery</option>
              <option value="FEST">Fest</option>
              <option value="MESS">Mess</option>
            </select>
          </div>
          <button type="submit" style={{ width: '100%' }}>Create Merchant</button>
        </form>
        <div style={{ marginTop: '1rem', maxHeight: '300px', overflowY: 'auto' }}>
          {merchants.map((m: any) => (
            <div key={m.id} style={{ padding: '0.5rem', marginBottom: '0.5rem', background: '#e2e6f0', borderRadius: '4px' }}>
              <strong>Name:</strong> {m.shopName} &nbsp; <strong>Category:</strong> {m.category} &nbsp; <strong>Role:</strong> {m.role}
            </div>
          ))}
        </div>
      </div>

      {/* Reports Section */}
      <div style={{ marginTop: '2rem', padding: '1.5rem', background: '#f8f9fa', borderRadius: '8px' }}>
        <h3>Reports</h3>
        <p>Export settlement data</p>
        <button
          style={{
            marginTop: '0.5rem',
            background: '#6c75bd',
            color: 'white',
            border: 'none',
            padding: '0.5rem 1rem',
            borderRadius: '4px',
            cursor: 'pointer',
          }}
        >
          Export Settlement CSV
        </button>
      </div>
    </div>
  )
}