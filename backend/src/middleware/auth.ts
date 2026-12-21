import { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'

const JWT_SECRET = process.env.JWT_SECRET || 'campuspay-dev-secret-change-me'

export interface TokenPayload {
  userId: string
  phone: string
  role: 'STUDENT' | 'PARENT' | 'MERCHANT' | 'ADMIN'
}

export function signToken(payload: TokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' })
}

export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'unauthorized', message: 'Missing or invalid Authorization header' })
  }

  const token = header.slice(7)
  try {
    const payload = jwt.verify(token, JWT_SECRET) as TokenPayload
    ;(req as any).user = payload
    next()
  } catch {
    return res.status(401).json({ error: 'unauthorized', message: 'Token expired or invalid' })
  }
}
