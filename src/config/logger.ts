import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: {
    paths: [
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
    ],
    censor: '[REDACTED]'
  },
  transport: process.env.NODE_ENV === 'development' ? {
    target: 'pino-pretty',
    options: { colorize: true }
  } : undefined
});
