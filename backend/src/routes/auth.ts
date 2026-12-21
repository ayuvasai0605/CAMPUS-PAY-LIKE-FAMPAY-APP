import { Router } from 'express'
import { signToken } from '../middleware/auth'
import { users } from '../store'

const router = Router()

// POST /api/v1/auth/send-otp
router.post('/send-otp', (_req, res) => {
  const { phone } = _req.body as { phone?: string }
  if (!phone) {
    return res.status(400).json({ error: 'bad_request', message: 'Phone number is required' })
  }

  // In a real system this would send an SMS. For the pilot we accept any phone
  // and return a fixed demo OTP so the frontend can verify.
  const demoOtp = '123456'
  console.log(`[DEMO] OTP for ${phone}: ${demoOtp}`)

  return res.json({
    success: true,
    message: 'OTP sent',
    phone,
    // expose demo OTP only in development so tests can verify
    ...(process.env.NODE_ENV !== 'production' ? { otp: demoOtp } : {}),
  })
})

// POST /api/v1/auth/verify-otp
router.post('/verify-otp', (_req, res) => {
  const { phone, code } = _req.body as { phone?: string; code?: string }
  if (!phone || !code) {
    return res.status(400).json({ error: 'bad_request', message: 'Phone and OTP are required' })
  }

  // Accept the demo OTP for any phone; map phone to a demo user by last digit
  if (code !== '123456') {
    return res.status(401).json({ error: 'unauthorized', message: 'Invalid OTP' })
  }

  const user =
    users.find((u) => u.phone === phone) ||
    users[(parseInt(phone.slice(-1), 10) || 1) % users.length]

  const token = signToken({
    userId: user.id,
    phone: user.phone,
    role: user.role,
  })

  return res.json({
    success: true,
    token,
    user: { id: user.id, phone: user.phone, name: user.name, role: user.role },
  })
})

export { router as authRouter }
