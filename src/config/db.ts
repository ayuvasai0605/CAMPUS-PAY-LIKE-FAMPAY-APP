// src/config/db.ts
import { PrismaClient } from '@prisma/client'

declare global {
  // prevent PrismaClient from exhausting connection pool on reload
  var prisma: PrismaClient | undefined
}

export const prisma = globalThis.prisma || new PrismaClient()

if (process.env.NODE_ENV !== 'production') globalThis.prisma = prisma