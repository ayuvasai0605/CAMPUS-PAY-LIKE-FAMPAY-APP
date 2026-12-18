// src/app.ts

import Fastify from 'fastify';
import { config } from './config/index';
import prisma from './config/database';
import { authMiddleware } from './middleware/auth';
import { errorHandler } from './middleware/errorHandler';
import { authRoutes } from './routes/auth';
import { studentWalletRoutes } from './routes/wallet.student';
import { parentWalletRoutes } from './routes/wallet.parent';
import { merchantRoutes } from './routes/merchant';
import { adminRoutes } from './routes/admin';
import { healthRoutes } from './routes/health';
import { LedgerService } from './services/ledger.service';

export function buildApp() {
  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL || 'info',
      redact: [
        '*.pinHash',
        '*.pin',
        '*.code',
        '*.codeHash',
        '*.token',
        '*.authorization',
        'req.headers.authorization',
        'req.body.pin',
        'req.body.pinToken',
        'req.body.idempotencyKey'
      ]
    }
  });

  // Register Prisma client on the app instance
  app.decorate('prisma', prisma);

  // Register shared LedgerService on app instance (used by admin cash-in)
  const ledger = new LedgerService();
  app.decorate('ledger', ledger);

  // Auth middleware (JWT verification)
  authMiddleware(app);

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

export { buildApp };
