// src/app.ts

import Fastify, { FastifyBaseLogger, FastifyReply, FastifyRequest } from 'fastify';
import { config } from './config/index';
import { logger } from './config/logger';
import prisma from './config/database';
import { authMiddleware } from './middleware/auth';
import { errorHandler } from './middleware/errorHandler';
import { requireRole } from './middleware/rbac';
import { authRoutes } from './routes/auth';
import { studentWalletRoutes } from './routes/wallet.student';
import { parentWalletRoutes } from './routes/wallet.parent';
import { merchantRoutes } from './routes/merchant';
import { adminRoutes } from './routes/admin';
import { healthRoutes } from './routes/health';
import { LedgerService } from './services/ledger.service';

export function buildApp() {
  const app = Fastify({
    logger: logger as unknown as FastifyBaseLogger
  });

  // Register Prisma client on the app instance
  app.decorate('prisma', prisma);

  // Register shared LedgerService on app instance (used by admin cash-in)
  const ledger = new LedgerService();
  app.decorate('ledger', ledger);

  // Auth middleware (JWT verification)
  authMiddleware(app);

  // Decorator: require authenticated user
  app.decorate(
    'authenticate',
    (req: FastifyRequest, reply: FastifyReply, done: (err?: Error) => void) => {
      if (!req.user) {
        reply.code(401).send({ error: 'UNAUTHORIZED', message: 'Authentication required' });
        return;
      }
      done();
    }
  );

  // Decorator: require one of the listed roles
  app.decorate('requireRole', requireRole);

  // Error handler
  errorHandler(app);

  // Health routes
  app.register(healthRoutes, { prefix: '/api/v1' });

  // Auth routes
  app.register(authRoutes, { prefix: '/api/v1/auth' });

  // Student wallet routes
  app.register(studentWalletRoutes, { prefix: '/api/v1/wallet' });

  // Parent wallet routes
  app.register(parentWalletRoutes, { prefix: '/api/v1/wallet' });

  // Merchant routes
  app.register(merchantRoutes, { prefix: '/api/v1/merchant' });

  // Admin routes
  app.register(adminRoutes, { prefix: '/api/v1/admin' });

  return app;
}
