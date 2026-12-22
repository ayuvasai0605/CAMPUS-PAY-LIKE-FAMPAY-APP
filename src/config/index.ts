// src/config/index.ts
import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32),
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  SMS_PROVIDER: z.enum(['mock', 'twilio', 'msg91']).default('mock'),
  SMS_API_KEY: z.string().optional(),
  SMS_SENDER_ID: z.string().default('CMPPAY'),
  EMAIL_PROVIDER: z.enum(['mock', 'sendgrid', 'ses']).default('mock'),
  EMAIL_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().email().default('noreply@campuspay.edu'),
  QR_BASE_URL: z.string().url().default('https://pay.campus.edu'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(60000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().default(100)
});

export const config = envSchema.parse(process.env);
