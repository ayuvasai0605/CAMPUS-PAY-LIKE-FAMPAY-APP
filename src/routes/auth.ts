import Fastify from 'fastify'
import { verifyToken } from '../middleware/auth'
import config from '../config/env'
import { generateOtp, verifyOtp } from '../services/otp'

const authRoutes = Fastify()

// POST /auth/otp/request
authRoutes.post('/otp/request', async (request, reply) => {
  const { phone, role } = request.body as { phone: string; role: string }

  if (!phone) {
    reply.code(400).send({
      error: 'VALIDATION_ERROR',
      message: 'Phone number is required',
    })
    return
  }

  // Rate limit: 3 requests/phone/hour
  const ip = request.ip || 'unknown'
  const rateLimitKey = `otp_requests:${phone}:${ip}`

  // For now, skip rate limit check in mock mode
  if (config.OTP_PROVIDER !== 'mock') {
    // In production, check Redis rate limit
  }

  const otpId = await generateOtp(phone, role)
  const expiresInSeconds = config.OTP_TTL_SECONDS

  reply.send({
    otp_id: otpId,
    expires_in_seconds: expiresInSeconds,
  })
})

// POST /auth/otp/verify
authRoutes.post('/otp/verify', async (request, reply) => {
  const { otp_id, code } = request.body as { otp_id: string; code: string }

  if (!otp_id || !code) {
    reply.code(400).send({
      error: 'VALIDATION_ERROR',
      message: 'OTP ID and code are required',
    })
    return
  }

  const result = await verifyOtp(otp_id, code)

  if (!result) {
    reply.code(400).send({
      error: 'INVALID_OTP',
      message: 'Invalid or expired OTP',
    })
    return
  }

  // Issue JWT tokens
  const payload = {
    sub: result.userId,
    role: result.role,
    phone: result.phone,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + (config.JWT_ACCESS_TTL as unknown as number),
  }

  const accessToken = app.jwt.sign(payload)
  const refreshToken = app.jwt.sign({
    sub: result.userId,
    role: result.role,
    phone: result.phone,
    type: 'refresh',
  }, { expiresIn: config.JWT_REFRESH_TTL })

  reply.send({
    access_token: accessToken,
    refresh_token: refreshToken,
    user: {
      id: result.userId,
      role: result.role,
      phone: result.phone,
      name: result.name,
    },
  })
})

// POST /auth/pin/verify
authRoutes.post('/pin/verify', { preHandler: [verifyToken] }, async (request, reply) => {
  const { pin } = request.body as { pin: string }
  const payload = (request as any).jwtPayload

  if (!pin) {
    reply.code(400).send({
      error: 'VALIDATION_ERROR',
      message: 'PIN is required',
    })
    return
  }

  // In production, verify PIN against bcrypt hash stored in database
  // For now, accept any 4-digit PIN
  const pinMatch = /^\d{4}$/.test(pin)

  if (!pinMatch) {
    reply.code(401).send({
      error: 'INVALID_PIN',
      message: 'Invalid PIN format',
    })
    return
  }

  // Get wallet associated with user
  const userId = payload.sub
  // TODO: Fetch user and wallet from database

  reply.send({
    pin_verified: true,
    wallet_id: 'wallet-mock-uuid', // Will be resolved from DB
  })
})

// POST /auth/refresh
authRoutes.post('/refresh', async (request, reply) => {
  const { refresh_token } = request.body as { refresh_token: string }

  if (!refresh_token) {
    reply.code(400).send({
      error: 'VALIDATION_ERROR',
      message: 'Refresh token is required',
    })
    return
  }

  try {
    const payload = await app.jwt.verify(refresh_token)
    const accessToken = app.jwt.sign({
      sub: payload.sub,
      role: payload.role,
      phone: payload.phone,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + (config.JWT_ACCESS_TTL as unknown as number),
    })

    reply.send({
      access_token: accessToken,
    })
  } catch (err) {
    reply.code(401).send({
      error: 'UNAUTHENTICATED',
      message: 'Invalid or expired refresh token',
    })
  }
})

export default authRoutes