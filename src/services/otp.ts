// src/services/otp.ts
import type { JwtPayload } from '../middleware/auth'

/**
 * Generate a 6-digit OTP for the given phone number and role
 */
export async function generateOtp(phone: string, role: string): Promise<string> {
  // Generate 6-digit OTP
  const otp = Math.floor(100000 + Math.random() * 900000).toString()
  // In production, store OTP in Redis with TTL and hash
  // For mock mode, just return the OTP
  return otp
}

/**
 * Verify an OTP code
 * Returns user info if valid, null if invalid/expired
 */
export async function verifyOtp(otpId: string, code: string): Promise<{
  userId: string
  role: string
  phone: string
  name: string
} | null> {
  // In production, verify OTP against Redis storage
  // For mock mode, accept any 6-digit code
  if (!/^\d{6}$/.test(code)) {
    return null
  }

  // Mock user data based on role
  const mockUsers: Record<string, { userId: string; role: string; phone: string; name: string }> = {
    STUDENT: {
      userId: `user-student-mock-${otpId}`,
      role: 'STUDENT',
      phone: '+919876543210',
      name: 'Rahul Kumar',
    },
    PARENT: {
      userId: `user-parent-mock-${otpId}`,
      role: 'PARENT',
      phone: '+919876543211',
      name: 'Sunita Kumar',
    },
    MERCHANT: {
      userId: `user-merchant-mock-${otpId}`,
      role: 'MERCHANT',
      phone: '+919876543212',
      name: 'Campus Canteen',
    },
    ADMIN: {
      userId: `user-admin-mock-${otpId}`,
      role: 'ADMIN',
      phone: '+919876543213',
      name: 'Campus Admin',
    },
  }

  const user = mockUsers[role]
  if (!user) {
    return null
  }

  return user
}

/**
 * Verify PIN against bcrypt hash
 * In production, this would query the database for the user's pinHash
 * For mock mode, accept any 4-digit PIN that matches
 */
export async function verifyPin(
  walletId: string,
  pin: string
): Promise<boolean> {
  // In production, fetch pinHash from database and compare with bcrypt
  // For mock mode, accept any 4-digit PIN
  return /^\d{4}$/.test(pin)
}