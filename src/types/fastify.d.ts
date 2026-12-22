// src/types/fastify.d.ts

import { PrismaClient } from '@prisma/client';
import { FastifyReply, FastifyRequest } from 'fastify';
import { LedgerService } from '../services/ledger.service';
import { AuthService } from '../services/auth.service';

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
    ledger: LedgerService;
    authService: AuthService;
    authenticate: (req: FastifyRequest, reply: FastifyReply, done: (err?: Error) => void) => void;
    requireRole: (
      ...roles: string[]
    ) => (req: FastifyRequest, reply: FastifyReply, done: (err?: Error) => void) => void;
  }
}
