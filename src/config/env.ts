// src/config/env.ts
import dotenv from 'dotenv'

dotenv.config()

declare global {
  namespace NodeJS {
    interface ProcessEnv {
      // App
      NODE_ENV: string
      PORT: string
      API_PREFIX: string

      // Database
      DATABASE_URL: string
      DATABASE_POOL_SIZE: string

      // Auth
      JWT_ACCESS_SECRET: string
      JWT_REFRESH_SECRET: string
      JWT_ACCESS_TTL: string
      JWT_REFRESH_TTL: string
      BCRYPT_COST: string

      // OTP
      OTP_TTL_SECONDS: string
      OTP_RATE_LIMIT_PER_HOUR: string
      OTP_PROVIDER: string
      TWILIO_ACCOUNT_SID: string
      TWILIO_AUTH_TOKEN: string
      TWILIO_FROM_NUMBER: string

      // Email
      EMAIL_PROVIDER: string
      SENDGRID_API_KEY: string
      EMAIL_FROM: string

      // QR
      QR_CDN_BASE_URL: string

      // Limits
      MAX_DEPOSIT_PAISA: string
      DEFAULT_DAILY_LIMIT_PAISA: string
      MAX_WALLET_BALANCE_PAISA: string

      // Observability
      LOG_LEVEL: string
      OTEL_EXPORTER_OTLP_ENDPOINT: string

      // Circuit Breakers
      CB_SMS_FAILURE_THRESHOLD: string
      CB_SMS_RESET_TIMEOUT: string
      CB_EMAIL_FAILURE_THRESHOLD: string
      CB_EMAIL_RESET_TIMEOUT: string
      CB_QR_FAILURE_THRESHOLD: string
      CB_QR_RESET_TIMEOUT: string
    }
  }
}

export default {
  // App
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '3000', 10),
  API_PREFIX: process.env.API_PREFIX || '/v1',

  // Database
  DATABASE_URL: process.env.DATABASE_URL,
  DATABASE_POOL_SIZE: parseInt(process.env.DATABASE_POOL_SIZE || '10', 10),

  // Auth
  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || 'change-me-development-only',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'change-me-development-only',
  JWT_ACCESS_TTL: process.env.JWT_ACCESS_TTL || '15m',
  JWT_REFRESH_TTL: process.env.JWT_REFRESH_TTL || '7d',
  BCRYPT_COST: parseInt(process.env.BCRYPT_COST || '12', 10),

  // OTP
  OTP_TTL_SECONDS: parseInt(process.env.OTP_TTL_SECONDS || '300', 10),
  OTP_RATE_LIMIT_PER_HOUR: parseInt(process.env.OTP_RATE_LIMIT_PER_HOUR || '3', 10),
  OTP_PROVIDER: process.env.OTP_PROVIDER || 'mock',

  // Email
  EMAIL_PROVIDER: process.env.EMAIL_PROVIDER || 'mock',
  SENDGRID_API_KEY: process.env.SENDGRID_API_KEY || '',
  EMAIL_FROM: process.env.EMAIL_FROM || 'noreply@campuspay.local',

  // QR
  QR_CDN_BASE_URL: process.env.QR_CDN_BASE_URL || 'https://cdn.campuspay.local',

  // Limits
  MAX_DEPOSIT_PAISA: parseInt(process.env.MAX_DEPOSIT_PAISA || '1000000', 10), // ₹10,000
  DEFAULT_DAILY_LIMIT_PAISA: parseInt(process.env.DEFAULT_DAILY_LIMIT_PAISA || '15000', 10), // ₹150
  MAX_WALLET_BALANCE_PAISA: parseInt(process.env.MAX_WALLET_BALANCE_PAISA || '500000', 10), // ₹5,000

  // Observability
  LOG_LEVEL: process.env.LOG_LEVEL || 'info',
  OTEL_EXPORTER_OTLP_ENDPOINT: process.env.OTEL_EXPORTER_OTLP_ENDPOINT || '',

  // Circuit Breakers
  CB_SMS_FAILURE_THRESHOLD: parseInt(process.env.CB_SMS_FAILURE_THRESHOLD || '5', 10),
  CB_SMS_RESET_TIMEOUT: parseInt(process.env.CB_SMS_RESET_TIMEOUT || '30000', 10),
  CB_EMAIL_FAILURE_THRESHOLD: parseInt(process.env.CB_EMAIL_FAILURE_THRESHOLD || '3', 10),
  CB_EMAIL_RESET_TIMEOUT: parseInt(process.env.CB_EMAIL_RESET_TIMEOUT || '60000', 10),
  CB_QR_FAILURE_THRESHOLD: parseInt(process.env.CB_QR_FAILURE_THRESHOLD || '3', 10),
  CB_QR_RESET_TIMEOUT: parseInt(process.env.CB_QR_RESET_TIMEOUT || '30000', 10),
}