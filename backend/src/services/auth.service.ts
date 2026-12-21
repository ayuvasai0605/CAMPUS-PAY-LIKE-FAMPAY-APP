// src/services/auth.service.ts

import { PrismaClient, Role } from '@prisma/client';
import { sign, verify } from 'jsonwebtoken';
import { hash, compare } from 'bcryptjs';
import { randomInt } from 'crypto';
import { JWT_SECRET, JWT_EXPIRY, PIN_TOKEN_EXPIRY, TokenPayload } from '../config/jwt';
import { AppError } from '../middleware/errorHandler';

const prisma = new PrismaClient();
const OTP_EXPIRY_MINUTES = 10;

export class AuthService {
  // Send OTP (mock SMS provider)
  async sendOtp(phone: string): Promise<void> {
    const code = String(randomInt(100000, 999999));
    const codeHash = await hash(code, 10);
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    await prisma.otpCode.create({
      data: { phone, codeHash, expiresAt }
    });

    // TODO: Integrate real SMS provider
    console.log(`[MOCK SMS] OTP to ${phone}: ${code}`);
  }

  // Verify OTP, return JWT + user
  async verifyOtp(phone: string, code: string): Promise<{ token: string; user: any }> {
    const otpRecord = await prisma.otpCode.findFirst({
      where: { phone, used: false, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' }
    });

    if (!otpRecord || !(await compare(code, otpRecord.codeHash))) {
      throw new AppError('OTP_INVALID', 'Invalid or expired OTP');
    }

    await prisma.otpCode.update({ where: { id: otpRecord.id }, data: { used: true } });

    let user = await prisma.user.findUnique({ where: { phone } });
    if (!user) {
      // Auto-create student on first login (pilot simplification)
      user = await prisma.user.create({
        data: {
          phone,
          name: `Student ${phone.slice(-4)}`,
          role: Role.STUDENT,
          pinHash: await hash('0000', 10), // Default PIN, must change
          wallet: { create: { balance: 0n, dailyLimit: 50000n } }
        },
        include: { wallet: true }
      });
    }

    const token = signToken(user);
    return { token, user };
  }

  // Verify PIN, return short-lived token
  async verifyPin(userId: string, pin: string): Promise<string> {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { pinHash: true } });
    if (!user || !(await compare(pin, user.pinHash))) {
      throw new AppError('INVALID_PIN', 'Invalid PIN');
    }
    return signToken({ id: userId }, PIN_TOKEN_EXPIRY);
  }

  // Set/change PIN
  async setPin(userId: string, currentPin: string | null, newPin: string): Promise<void> {
    if (!/^\d{4}$/.test(newPin)) throw new AppError('VALIDATION_ERROR', 'PIN must be 4 digits');

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { pinHash: true } });
    if (!user) throw new AppError('NOT_FOUND', 'User not found');

    if (currentPin && !(await compare(currentPin, user.pinHash))) {
      throw new AppError('INVALID_PIN', 'Current PIN incorrect');
    }

    await prisma.user.update({
      where: { id: userId },
      data: { pinHash: await hash(newPin, 10) }
    });
  }

  // Verify JWT middleware helper
  verifyToken(token: string): TokenPayload {
    try {
      return verify(token, JWT_SECRET) as TokenPayload;
    } catch {
      throw new AppError('UNAUTHORIZED', 'Invalid or expired token');
    }
  }
}

function signToken(payload: object, expiresIn: string = JWT_EXPIRY): string {
  return sign(payload, JWT_SECRET, { expiresIn });
}
