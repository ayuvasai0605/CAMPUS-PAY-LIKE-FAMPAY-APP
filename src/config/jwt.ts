// src/config/jwt.ts
import { sign, verify } from 'jsonwebtoken';
import { config } from './index';

export const JWT_SECRET = config.JWT_SECRET;
export const JWT_EXPIRY = 7 * 24 * 60 * 60; // 7 days in seconds
export const PIN_TOKEN_EXPIRY = 5 * 60; // 5 minutes in seconds

export interface TokenPayload {
  id: string;
  role: string;
  iat?: number;
  exp?: number;
}

export function signToken(payload: object, expiresIn: number = JWT_EXPIRY): string {
  return sign(payload, JWT_SECRET, { expiresIn });
}

export function verifyToken(token: string): TokenPayload {
  try {
    return verify(token, JWT_SECRET) as TokenPayload;
  } catch {
    throw new Error('Invalid or expired token');
  }
}
