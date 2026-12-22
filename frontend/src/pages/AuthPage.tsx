import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'

const sendOtpSchema = z.object({
  phone: z.string().min(10).max(15),
})

const verifyOtpSchema = z.object({
  phone: z.string().min(10).max(15),
  code: z.string().min(6).max(6),
})

export function AuthPage() {
  const navigate = useNavigate()
  const [step, setStep] = useState<'send-otp' | 'verify-otp'>('send-otp')
  const [form, setForm] = useState<{ phone: string }>({ phone: '' })
  const [otp, setOtp] = useState<{ code: string }>({ code: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const apiBase = 'http://localhost:3000/api/v1'

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setSuccess(false)

    try {
      if (step === 'send-otp') {
        const parsed = sendOtpSchema.safeParse(form)
        if (!parsed.success) {
          setError(parsed.error.errors[0]?.message ?? 'Invalid input')
          setLoading(false)
          return
        }

        const res = await fetch(`${apiBase}/auth/send-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: parsed.data.phone }),
        })

        const data = await res.json()
        if (!res.ok) {
          setError(data.message || 'Failed to send OTP')
          setLoading(false)
          return
        }
        // Switch to verify step
        setStep('verify-otp')
      } else {
        const parsed = verifyOtpSchema.safeParse({ phone: form.phone, code: otp.code })
        if (!parsed.success) {
          setError(parsed.error.errors[0]?.message ?? 'Invalid input')
          setLoading(false)
          return
        }

        const res = await fetch(`${apiBase}/auth/verify-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: parsed.data.phone, code: parsed.data.code }),
        })

        const data = await res.json()
        if (!res.ok) {
          setError(data.message || 'Failed to verify OTP')
          setLoading(false)
          return
        }

        // Store token and navigate
        localStorage.setItem('campuspay-token', data.token)
        setSuccess(true)
        setLoading(false)

        // Determine role-based redirect
        const user = JSON.parse(atob(data.token.split('.')[1])) // decode JWT payload
        if (user.role === 'STUDENT') {
          navigate('/student')
        } else if (user.role === 'PARENT') {
          navigate('/parent')
        } else if (user.role === 'MERCHANT') {
          navigate('/merchant')
        } else if (user.role === 'ADMIN') {
          navigate('/admin')
        } else {
          navigate('/')
        }
      }
    } catch (err) {
      setError('Network error. Please try again.')
      setLoading(false)
    }
  }

  return (
    <div style={{ maxWidth: '400px', margin: '0 auto', padding: '2rem' }}>
      <h2>CampusPay Authentication</h2>

      {step === 'send-otp' && (
        <form onSubmit={handleSubmit} style={{ marginBottom: '1rem' }}>
          <div style={{ marginBottom: '0.5rem' }}>
            <label htmlFor="phone" style={{ display: 'block', marginBottom: '0.3rem' }}>
              Phone Number
            </label>
            <input
              id="phone"
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="e.g., 9000000001"
              required
            />
          </div>
          <button type="submit" disabled={loading} style={{ width: '100%' }}>
            {loading ? 'Sending OTP...' : 'Send OTP'}
          </button>
        </form>
      )}

      {step === 'verify-otp' && (
        <form onSubmit={handleSubmit} style={{ marginBottom: '1rem' }}>
          <div style={{ marginBottom: '0.5rem' }}>
            <label htmlFor="phone-display" style={{ display: 'block', marginBottom: '0.3rem' }}>
              Phone Number
            </label>
            <span style={{ display: 'block', marginBottom: '0.3rem', color: '#666' }}>{form.phone}</span>
            <input
              id="code"
              type="tel"
              value={otp.code}
              onChange={(e) => setOtp({ ...otp, code: e.target.value })}
              placeholder="123456"
              maxLength={6}
              required
            />
          </div>
          <button type="submit" disabled={loading} style={{ width: '100%' }}>
            {loading ? 'Verifying...' : 'Verify OTP'}
          </button>
        </form>
      )}

      {success && (
        <div style={{ marginTop: '1.5rem', padding: '1rem', background: '#d1e7dd', borderRadius: '4px' }}>
          <strong>Login successful!</strong> Redirecting...
        </div>
      )}

      {error && (
        <div style={{ marginTop: '1rem', padding: '1rem', background: '#f8d7da', borderRadius: '4px' }}>
          <strong>Error:</strong> {error}
        </div>
      )}
    </div>
  )
}