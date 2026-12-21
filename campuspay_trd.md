# CampusPay (School & College Wallet) | Technical Requirements Document

**Version 1.0 · Derived from PRD v1.1**  
**Status:** Pilot Implementation Ready

---

## 1. Architecture Overview

### 1.1 System Context

```
┌─────────────┐     ┌─────────────┐     ┌─────────────────┐
│   Student   │────▶│             │◀───│    Parent       │
│  (Mobile/WEB)   │     │  CampusPay  │     │  (Mobile/Web)   │
└─────────────┘     │   Backend   │     └─────────────────┘
                    │             │
┌─────────────┐     │  (Node.js/  │     ┌─────────────────┐
│  Merchant   │────▶│   TypeScript)│◀───│   Campus Admin  │
│  (Tablet/WEB)   │     │             │     │   (Web Portal)  │
└─────────────┘     └──────┬──────┘     └─────────────────┘
                           │
                    ┌──────▼──────┐
                    │  PostgreSQL │
                    │  (Ledger)   │
                    └─────────────┘
                           │
              ┌────────────┼────────────┐
              ▼            ▼            ▼
        ┌──────────┐ ┌──────────┐ ┌──────────┐
        │ SMS/OTP  │ │  Email   │ │ QR Code  │
        │ Provider │ │ Provider │ │ Service  │
        └──────────┘ └──────────┘ └──────────┘

┌─────────────────────────────────────────────────────────────────────┐
│  Frontend Layer                                                      │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ Student App     │  │ Parent Portal   │  │ Admin Dashboard │ │
│  │ (React Native)  │  │ (React Web)     │  │ (React Web)     │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
│  │ QR Scanner      │  │ Wallet View     │  │ Merchant Reports│ │
│  │ Payments        │  │ Deposits        │  │ Settlement CSV  │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
```

### 1.2 Technology Stack

| Layer | Technology | Rationale |
|-------|------------|-----------|
| **Runtime** | Node.js 20+ (LTS) | Mature ecosystem, TypeScript support |
| **Language** | TypeScript 5+ | Type safety for financial invariants |
| **Framework** | Fastify 4+ | Low overhead, built-in validation, plugin ecosystem |
| **Database** | PostgreSQL 15+ | ACID transactions, advisory locks for idempotency |
| **ORM** | Prisma 5+ | Type-safe database access, migrations |
| **Auth** | JWT (HS256) + bcrypt | Stateless auth, PIN hashing |
| **Validation** | Zod | Runtime schema validation matching TypeScript types |
| **Testing** | Vitest + Supertest | Fast unit/integration tests |
| **Logging** | Pino | Structured JSON logs, no PII leakage |
| **Frontend** | React 18+ + TypeScript | Student mobile web, parent portal, admin dashboard |
| **Mobile Web** | React Native (expo) | Native-like student mobile experience |
| **Styling** | Tailwind CSS | Utility-first, responsive design, dark mode |
| **State Mgmt** | React Query | Server state, caching, synchronization |
| **Charts** | Recharts | Financial visualizations, spend summaries |
| **QR Scanner** | react-native-camera & expo-barcode-scanner | QR code scanning for payments |
| **Notifications** | Socket.io | Real-time transaction updates |

---

## 2. Database Schema (Prisma)

```prisma
// prisma/schema.prisma

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Role {
  STUDENT
  PARENT
  MERCHANT
  ADMIN
}

enum MerchantCategory {
  CANTEEN
  STATIONERY
  FEST
  MESS
}

enum TransactionType {
  DEPOSIT
  PAYMENT
  SPLIT
  REFUND
}

enum TransactionStatus {
  PENDING
  SUCCESS
  FAILED
}

model User {
  id             String   @id @default(cuid())
  name           String
  phone          String   @unique
  role           Role
  studentRollNo  String?  @unique
  pinHash        String
  parentId       String?
  parent         User?    @relation("ParentChild", fields: [parentId], references: [id])
  children       User[]   @relation("ParentChild")
  wallet         Wallet?
  merchant       Merchant?
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  @@index([role])
  @@index([parentId])
}

model Wallet {
  id            String   @id @default(cuid())
  userId        String   @unique
  user          User     @relation(fields: [userId], references: [id])
  balance       BigInt   @default(0)  // Integer paise
  isFrozen      Boolean  @default(false)
  dailyLimit    BigInt   @default(50000)  // 500 INR default, in paise
  updatedAt     DateTime @updatedAt

  transactionsFrom Transaction[] @relation("FromWallet")
  transactionsTo   Transaction[] @relation("ToWallet")
  spendControls    SpendControl[]
}

model Merchant {
  id          String            @id @default(cuid())
  userId      String            @unique
  user        User              @relation(fields: [userId], references: [id])
  shopName    String
  category    MerchantCategory
  qrCodeId    String            @unique
  isActive    Boolean           @default(true)
  wallet      Wallet            @relation(fields: [userId], references: [userId])
  transactions Transaction[]     @relation("ToWallet")
}

model Transaction {
  id                String            @id @default(cuid())
  idempotencyKey    String            @unique
  fromWalletId      String?
  fromWallet        Wallet?           @relation("FromWallet", fields: [fromWalletId], references: [id])
  toWalletId        String
  toWallet          Wallet            @relation("ToWallet", fields: [toWalletId], references: [id])
  amount            BigInt            // Integer paise, positive
  type              TransactionType
  status            TransactionStatus @default(PENDING)
  note              String?
  createdAt         DateTime          @default(now())
  completedAt       DateTime?

  @@index([fromWalletId, createdAt])
  @@index([toWalletId, createdAt])
  @@index([idempotencyKey])
  @@index([status, createdAt])
}

model SpendControl {
  id               String   @id @default(cuid())
  walletId         String   @unique
  wallet           Wallet   @relation(fields: [walletId], references: [id])
  dailyLimit       BigInt
  blockedCategories MerchantCategory[]
  updatedBy        String
  updatedAt        DateTime @updatedAt
}

model OtpCode {
  id        String   @id @default(cuid())
  phone     String
  codeHash  String   // bcrypt hash of 6-digit OTP
  expiresAt DateTime
  used      Boolean  @default(false)
  createdAt DateTime @default(now())

  @@index([phone, used])
}
```

### 2.1 Key Schema Decisions

| Decision | Implementation |
|----------|----------------|
| **Money as BigInt (paise)** | `balance: BigInt`, `amount: BigInt`, `dailyLimit: BigInt` — never floating point |
| **Double-entry ledger** | Every `Transaction` has `fromWalletId` (nullable for deposits) and `toWalletId` |
| **Idempotency** | `Transaction.idempotencyKey @unique` — DB constraint prevents double-charge |
| **PIN security** | `pinHash` stores bcrypt hash; 4-digit PIN never in plaintext |
| **OTP security** | `OtpCode.codeHash` stores bcrypt hash; auto-expires, single-use |
| **Advisory locks** | Used in ledger service for cross-row atomicity (see §4.3) |

---

## 3. API Specification (OpenAPI 3.1)

### 3.1 Base Configuration

```yaml
openapi: 3.1.0
info:
  title: CampusPay API
  version: 1.0.0
  description: Pilot API for campus wallet payments
servers:
  - url: http://localhost:3000/api/v1
    description: Development server
security:
  - BearerAuth: []
components:
  securitySchemes:
    BearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
  schemas:
    ErrorResponse:
      type: object
      required: [error, message]
      properties:
        error:
          type: string
          enum: [UNAUTHORIZED, FORBIDDEN, NOT_FOUND, VALIDATION_ERROR, INSUFFICIENT_BALANCE, DAILY_LIMIT_EXCEEDED, WALLET_FROZEN, IDEMPOTENCY_CONFLICT, INVALID_AMOUNT, ZERO_AMOUNT, INVALID_PIN, OTP_EXPIRED, OTP_INVALID, RATE_LIMITED]
        message:
          type: string
        details:
          type: object
    WalletResponse:
      type: object
      properties:
        balance:
          type: string  // paise as string to avoid JS number precision
          pattern: '^\d+$'
        dailyLimit:
          type: string
          pattern: '^\d+$'
        spentToday:
          type: string
          pattern: '^\d+$'
        isFrozen:
          type: boolean
    TransactionResponse:
      type: object
      properties:
        id:
          type: string
        amount:
          type: string
          pattern: '^\d+$'
        type:
          type: string
          enum: [DEPOSIT, PAYMENT, SPLIT, REFUND]
        status:
          type: string
          enum: [PENDING, SUCCESS, FAILED]
        note:
          type: string
        counterpartyName:
          type: string
        createdAt:
          type: string
          format: date-time
        completedAt:
          type: string
          format: date-time
          nullable: true
```

### 3.2 Endpoints

#### Auth

| Method | Path | Role | Description |
|--------|------|------|-------------|
| `POST` | `/auth/send-otp` | Public | Send 6-digit OTP to phone |
| `POST` | `/auth/verify-otp` | Public | Verify OTP, return JWT + user |
| `POST` | `/auth/set-pin` | Authenticated | Set/change 4-digit PIN (requires current PIN or OTP) |
| `POST` | `/auth/verify-pin` | Authenticated | Verify 4-digit PIN, return short-lived token for sensitive ops |

#### Wallet (Student)

| Method | Path | Role | Description |
|--------|------|------|-------------|
| `GET` | `/wallet/me` | STUDENT | Get balance, daily limit, spent today, frozen status |
| `GET` | `/wallet/me/transactions` | STUDENT | Paginated transaction history |
| `POST` | `/wallet/me/pay` | STUDENT | Scan & pay merchant QR |

#### Wallet (Parent)

| Method | Path | Role | Description |
|--------|------|------|-------------|
| `GET` | `/wallet/{studentId}` | PARENT | View child's wallet (balance, limit, spent, frozen) |
| `POST` | `/wallet/{studentId}/deposit` | PARENT | Deposit funds (simulated) |
| `PATCH` | `/wallet/{studentId}/limit` | PARENT | Update daily spending limit |
| `POST` | `/wallet/{studentId}/freeze` | PARENT | Freeze wallet |
| `POST` | `/wallet/{studentId}/unfreeze` | PARENT | Unfreeze wallet |
| `GET` | `/wallet/{studentId}/transactions` | PARENT | View child's transaction history |

#### Merchant

| Method | Path | Role | Description |
|--------|------|------|-------------|
| `GET` | `/merchant/me/sales` | MERCHANT | Daily sales summary + paginated transactions |
| `GET` | `/merchant/me/qr` | MERCHANT | Get static QR code data |

#### Admin

| Method | Path | Role | Description |
|--------|------|------|-------------|
| `POST` | `/admin/students` | ADMIN | Onboard student (create user + wallet) |
| `POST` | `/admin/parents` | ADMIN | Onboard parent, link to student |
| `POST` | `/admin/merchants` | ADMIN | Onboard merchant |
| `POST` | `/admin/cash-in` | ADMIN | Process cash-in deposit at counter |
| `POST` | `/admin/wallets/{id}/freeze` | ADMIN | Freeze any wallet |
| `POST` | `/admin/wallets/{id}/unfreeze` | ADMIN | Unfreeze any wallet |
| `GET` | `/admin/reports/settlement` | ADMIN | Export settlement CSV/Excel |

### 3.3 Request/Response Examples

#### `POST /wallet/me/pay` (Student pays merchant)

```json
// Request
{
  "merchantQrCodeId": "merch_canteen_001",
  "amount": "15000",           // 150.00 INR in paise
  "idempotencyKey": "pay_abc123_unique_per_attempt",
  "pinToken": "short_lived_token_from_verify_pin"
}

// Success Response (200)
{
  "transaction": {
    "id": "txn_xyz789",
    "amount": "15000",
    "type": "PAYMENT",
    "status": "SUCCESS",
    "note": "Canteen payment",
    "counterpartyName": "Campus Canteen",
    "createdAt": "2026-01-15T12:30:00.000Z",
    "completedAt": "2026-01-15T12:30:00.150Z"
  },
  "wallet": {
    "balance": "35000",
    "dailyLimit": "50000",
    "spentToday": "15000",
    "isFrozen": false
  }
}

// Error Responses
// 400 { "error": "INSUFFICIENT_BALANCE", "message": "Wallet balance 10000 < 15000" }
// 400 { "error": "DAILY_LIMIT_EXCEEDED", "message": "Spent today 40000 + 15000 > limit 50000" }
// 400 { "error": "WALLET_FROZEN", "message": "Wallet is frozen" }
// 409 { "error": "IDEMPOTENCY_CONFLICT", "message": "Duplicate idempotency key", "details": { "originalTransactionId": "txn_xyz789" } }
```

#### `POST /wallet/{studentId}/deposit` (Parent deposit)

```json
// Request
{
  "amount": "100000",           // 1000.00 INR in paise
  "idempotencyKey": "dep_abc123_unique",
  "note": "Monthly allowance"
}

// Success Response (200)
{
  "transaction": {
    "id": "txn_dep_001",
    "amount": "100000",
    "type": "DEPOSIT",
    "status": "SUCCESS",
    "note": "Monthly allowance",
    "counterpartyName": "Parent Deposit",
    "createdAt": "2026-01-15T10:00:00.000Z",
    "completedAt": "2026-01-15T10:00:00.100Z"
  },
  "wallet": {
    "balance": "110000",
    "dailyLimit": "50000",
    "spentToday": "15000",
    "isFrozen": false
  }
}
```

---

## 4. Core Services Implementation

### 4.1 Project Structure

```
src/
├── config/
│   ├── index.ts           # Env validation (Zod)
│   ├── database.ts        # Prisma client singleton
│   └── jwt.ts             # JWT secret, expiry, issuance
├── middleware/
│   ├── auth.ts            # JWT verification, attach user
│   ├── rbac.ts            # Role-based route protection
│   ├── validation.ts      # Zod schema validation
│   └── errorHandler.ts    # Structured error responses
├── routes/
│   ├── auth.ts
│   ├── wallet.student.ts
│   ├── wallet.parent.ts
│   ├── merchant.ts
│   └── admin.ts
├── services/
│   ├── ledger.service.ts        # Atomic double-entry transfers
│   ├── limit.service.ts         # Daily spend limit enforcement
│   ├── auth.service.ts          # OTP, PIN, JWT logic
│   ├── qr.service.ts            # QR code generation/validation
│   ├── notification.service.ts  # Email/SMS (mockable)
│   └── report.service.ts        # Settlement CSV export
├── utils/
│   ├── money.ts           # Paise helpers, formatting
│   ├── crypto.ts          # Bcrypt wrappers
│   └── idempotency.ts     # Advisory lock helpers
├── app.ts                 # Fastify setup, routes, plugins
└── server.ts              # Entry point
```

### 4.2 Ledger Service (Atomic Double-Entry)

```typescript
// src/services/ledger.service.ts

import { PrismaClient, TransactionStatus, TransactionType, Prisma } from '@prisma/client';
import { AdvisoryLock } from '../utils/idempotency';

const prisma = new PrismaClient();

export interface TransferParams {
  fromWalletId: string | null;  // null for deposits
  toWalletId: string;
  amount: bigint;               // positive paise
  type: TransactionType;
  idempotencyKey: string;
  note?: string;
}

export interface TransferResult {
  transaction: Transaction;
  fromWalletBalance: bigint | null;
  toWalletBalance: bigint;
}

export class LedgerService {
  /**
   * Execute an atomic double-entry transfer.
   * Uses PostgreSQL advisory locks for idempotency key serialization.
   * All money math in BigInt (paise).
   */
  async transfer(params: TransferParams): Promise<TransferResult> {
    const { fromWalletId, toWalletId, amount, type, idempotencyKey, note } = params;

    if (amount <= 0n) {
      throw new AppError('INVALID_AMOUNT', 'Amount must be positive');
    }

    // Advisory lock on idempotency key hash to serialize retries
    const lockKey = hashIdempotencyKey(idempotencyKey);
    await AdvisoryLock.acquire(lockKey);

    try {
      // Check idempotency first (outside transaction for early exit)
      const existing = await prisma.transaction.findUnique({
        where: { idempotencyKey },
        select: { id: true, status: true, fromWalletId: true, toWalletId: true, amount: true }
      });

      if (existing) {
        if (existing.status === TransactionStatus.SUCCESS) {
          // Return original result for idempotent retry
          const [fromBal, toBal] = await Promise.all([
            fromWalletId ? this.getWalletBalance(fromWalletId) : Promise.resolve(null),
            this.getWalletBalance(toWalletId)
          ]);
          return { transaction: existing, fromWalletBalance: fromBal, toWalletBalance: toBal };
        }
        // If PENDING/FAILED, we'll overwrite in the transaction below
      }

      // Execute in a single database transaction
      const result = await prisma.$transaction(async (tx) => {
        // Lock wallets in consistent order to prevent deadlocks
        const walletIds = [fromWalletId, toWalletId].filter(Boolean) as string[];
        const sortedIds = [...walletIds].sort();
        
        for (const walletId of sortedIds) {
          await tx.$queryRaw`SELECT 1 FROM "Wallet" WHERE id = ${walletId} FOR UPDATE`;
        }

        // Re-check idempotency inside transaction
        const existingTx = await tx.transaction.findUnique({
          where: { idempotencyKey }
        });
        if (existingTx?.status === TransactionStatus.SUCCESS) {
          const [fromBal, toBal] = await Promise.all([
            fromWalletId ? this.getWalletBalanceTx(tx, fromWalletId) : Promise.resolve(null),
            this.getWalletBalanceTx(tx, toWalletId)
          ]);
          return { transaction: existingTx, fromWalletBalance: fromBal, toWalletBalance: toBal };
        }

        // Validate source wallet (if not deposit)
        if (fromWalletId) {
          const fromWallet = await tx.wallet.findUnique({ where: { id: fromWalletId } });
          if (!fromWallet) throw new AppError('NOT_FOUND', 'Source wallet not found');
          if (fromWallet.isFrozen) throw new AppError('WALLET_FROZEN', 'Source wallet is frozen');
          if (fromWallet.balance < amount) throw new AppError('INSUFFICIENT_BALANCE', 'Insufficient balance');
        }

        // Validate destination wallet
        const toWallet = await tx.wallet.findUnique({ where: { id: toWalletId } });
        if (!toWallet) throw new AppError('NOT_FOUND', 'Destination wallet not found');
        if (toWallet.isFrozen) throw new AppError('WALLET_FROZEN', 'Destination wallet is frozen');

        // Create/update transaction record
        const transaction = await tx.transaction.upsert({
          where: { idempotencyKey },
          update: {
            status: TransactionStatus.SUCCESS,
            completedAt: new Date(),
            fromWalletId,
            toWalletId,
            amount,
            type,
            note
          },
          create: {
            idempotencyKey,
            fromWalletId,
            toWalletId,
            amount,
            type,
            status: TransactionStatus.SUCCESS,
            note,
            completedAt: new Date()
          }
        });

        // Apply balance changes
        if (fromWalletId) {
          await tx.wallet.update({
            where: { id: fromWalletId },
            data: { balance: { decrement: amount } }
          });
        }
        await tx.wallet.update({
          where: { id: toWalletId },
          data: { balance: { increment: amount } }
        });

        // Fetch final balances
        const [fromBal, toBal] = await Promise.all([
          fromWalletId ? this.getWalletBalanceTx(tx, fromWalletId) : Promise.resolve(null),
          this.getWalletBalanceTx(tx, toWalletId)
        ]);

        return { transaction, fromWalletBalance: fromBal, toWalletBalance: toBal };
      }, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 5000,
        timeout: 10000
      });

      return result;
    } finally {
      await AdvisoryLock.release(lockKey);
    }
  }

  private async getWalletBalance(walletId: string): Promise<bigint> {
    const wallet = await prisma.wallet.findUnique({ where: { id: walletId }, select: { balance: true } });
    return wallet?.balance ?? 0n;
  }

  private async getWalletBalanceTx(tx: Prisma.TransactionClient, walletId: string): Promise<bigint> {
    const wallet = await tx.wallet.findUnique({ where: { id: walletId }, select: { balance: true } });
    return wallet?.balance ?? 0n;
  }
}
```

### 4.3 Limit Service (Daily Spend Enforcement)

```typescript
// src/services/limit.service.ts

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export class LimitService {
  /**
   * Check if a payment would exceed the daily limit.
   * Returns current spentToday and whether payment is allowed.
   */
  async checkDailyLimit(walletId: string, amount: bigint): Promise<{
    allowed: boolean;
    spentToday: bigint;
    dailyLimit: bigint;
    remaining: bigint;
  }> {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [wallet, spentResult] = await Promise.all([
      prisma.wallet.findUnique({
        where: { id: walletId },
        select: { dailyLimit: true, spendControls: { select: { dailyLimit: true, blockedCategories: true } } }
      }),
      prisma.transaction.aggregate({
        where: {
          fromWalletId: walletId,
          type: TransactionType.PAYMENT,
          status: TransactionStatus.SUCCESS,
          createdAt: { gte: todayStart }
        },
        _sum: { amount: true }
      })
    ]);

    if (!wallet) throw new AppError('NOT_FOUND', 'Wallet not found');

    const dailyLimit = wallet.spendControls[0]?.dailyLimit ?? wallet.dailyLimit;
    const spentToday = spentResult._sum.amount ?? 0n;
    const remaining = dailyLimit - spentToday;
    const allowed = amount <= remaining;

    return { allowed, spentToday, dailyLimit, remaining };
  }

  /**
   * Get spend summary for wallet (used in responses).
   */
  async getSpendSummary(walletId: string): Promise<{
    spentToday: bigint;
    dailyLimit: bigint;
    remaining: bigint;
  }> {
    const { spentToday, dailyLimit, remaining } = await this.checkDailyLimit(walletId, 0n);
    return { spentToday, dailyLimit, remaining };
  }
}
```

### 4.4 Auth Service (OTP + PIN + JWT)

```typescript
// src/services/auth.service.ts

import { PrismaClient, Role } from '@prisma/client';
import { sign, verify } from 'jsonwebtoken';
import { hash, compare } from 'bcryptjs';
import { randomInt } from 'crypto';

const prisma = new PrismaClient();
const JWT_SECRET = process.env.JWT_SECRET!;
const JWT_EXPIRY = '7d';
const PIN_TOKEN_EXPIRY = '5m';  // Short-lived for sensitive ops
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
  async verifyOtp(phone: string, code: string): Promise<{ token: string; user: User }> {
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

    const token = this.signToken(user);
    return { token, user };
  }

  // Verify PIN, return short-lived token
  async verifyPin(userId: string, pin: string): Promise<string> {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { pinHash: true } });
    if (!user || !(await compare(pin, user.pinHash))) {
      throw new AppError('INVALID_PIN', 'Invalid PIN');
    }
    return this.signToken({ id: userId }, PIN_TOKEN_EXPIRY);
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

  private signToken(payload: object, expiresIn: string = JWT_EXPIRY): string {
    return sign(payload, JWT_SECRET, { expiresIn });
  }
}

interface TokenPayload {
  id: string;
  role: Role;
  iat?: number;
  exp?: number;
}
```

### 4.5 QR Service

```typescript
// src/services/qr.service.ts

import { PrismaClient } from '@prisma/client';
import QRCode from 'qrcode';

const prisma = new PrismaClient();

export class QrService {
  // Generate static merchant QR code data
  async generateMerchantQr(merchantId: string): Promise<{ qrCodeId: string; qrDataUrl: string }> {
    const qrCodeId = `merch_${merchantId}_${Date.now()}`;
    const payload = JSON.stringify({ type: 'MERCHANT_PAY', merchantId: qrCodeId });
    const qrDataUrl = await QRCode.toDataURL(payload, { width: 300, margin: 2 });
    
    await prisma.merchant.update({
      where: { id: merchantId },
      data: { qrCodeId }
    });

    return { qrCodeId, qrDataUrl };
  }

  // Validate QR code and return merchant info
  async validateMerchantQr(qrCodeId: string): Promise<{ merchantId: string; shopName: string; walletId: string } | null> {
    const merchant = await prisma.merchant.findUnique({
      where: { qrCodeId, isActive: true },
      include: { wallet: true }
    });
    if (!merchant) return null;
    return { merchantId: merchant.id, shopName: merchant.shopName, walletId: merchant.wallet.id };
  }
}
```

---

## 5. Route Implementations

### 5.1 Student Pay Endpoint

```typescript
// src/routes/wallet.student.ts

import { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { LedgerService } from '../services/ledger.service';
import { LimitService } from '../services/limit.service';
import { QrService } from '../services/qr.service';

const paySchema = z.object({
  merchantQrCodeId: z.string().min(1),
  amount: z.string().regex(/^\d+$/, 'Amount must be positive integer paise'),
  idempotencyKey: z.string().min(1).max(100),
  pinToken: z.string().min(1)
});

export async function studentWalletRoutes(app: FastifyInstance) {
  const ledger = new LedgerService();
  const limits = new LimitService();
  const qr = new QrService();

  // GET /wallet/me
  app.get('/me', { preHandler: [app.authenticate, app.requireRole('STUDENT')] }, async (req, reply) => {
    const wallet = await app.prisma.wallet.findUnique({
      where: { userId: req.user.id },
      select: { balance: true, dailyLimit: true, isFrozen: true }
    });
    const { spentToday, dailyLimit, remaining } = await limits.getSpendSummary(wallet!.id);
    
    return {
      balance: wallet!.balance.toString(),
      dailyLimit: dailyLimit.toString(),
      spentToday: spentToday.toString(),
      remaining: remaining.toString(),
      isFrozen: wallet!.isFrozen
    };
  });

  // POST /wallet/me/pay
  app.post('/me/pay', { preHandler: [app.authenticate, app.requireRole('STUDENT')] }, async (req, reply) => {
    const parse = paySchema.safeParse(req.body);
    if (!parse.success) return reply.code(400).send({ error: 'VALIDATION_ERROR', message: parse.error.message });

    const { merchantQrCodeId, amount: amountStr, idempotencyKey, pinToken } = parse.data;
    const amount = BigInt(amountStr);

    // Verify PIN token (short-lived)
    const pinPayload = app.authService.verifyToken(pinToken);
    if (pinPayload.id !== req.user.id) {
      return reply.code(403).send({ error: 'FORBIDDEN', message: 'PIN token user mismatch' });
    }

    // Validate merchant QR
    const merchant = await qr.validateMerchantQr(merchantQrCodeId);
    if (!merchant) {
      return reply.code(404).send({ error: 'NOT_FOUND', message: 'Invalid merchant QR code' });
    }

    // Check wallet not frozen
    const wallet = await app.prisma.wallet.findUnique({ where: { userId: req.user.id } });
    if (!wallet) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Wallet not found' });
    if (wallet.isFrozen) {
      return reply.code(400).send({ error: 'WALLET_FROZEN', message: 'Wallet is frozen' });
    }

    // Check daily limit
    const limitCheck = await limits.checkDailyLimit(wallet.id, amount);
    if (!limitCheck.allowed) {
      return reply.code(400).send({
        error: 'DAILY_LIMIT_EXCEEDED',
        message: `Spent today ${limitCheck.spentToday} + ${amount} > limit ${limitCheck.dailyLimit}`
      });
    }

    // Execute payment via ledger
    try {
      const result = await ledger.transfer({
        fromWalletId: wallet.id,
        toWalletId: merchant.walletId,
        amount,
        type: 'PAYMENT',
        idempotencyKey,
        note: `${merchant.shopName} payment`
      });

      // Fetch updated wallet for response
      const updatedWallet = await app.prisma.wallet.findUnique({ where: { id: wallet.id } });
      const { spentToday } = await limits.getSpendSummary(wallet.id);

      return {
        transaction: {
          id: result.transaction.id,
          amount: result.transaction.amount.toString(),
          type: result.transaction.type,
          status: result.transaction.status,
          note: result.transaction.note,
          counterpartyName: merchant.shopName,
          createdAt: result.transaction.createdAt.toISOString(),
          completedAt: result.transaction.completedAt?.toISOString() ?? null
        },
        wallet: {
          balance: updatedWallet!.balance.toString(),
          dailyLimit: limitCheck.dailyLimit.toString(),
          spentToday: spentToday.toString(),
          isFrozen: updatedWallet!.isFrozen
        }
      };
    } catch (err) {
      if (err instanceof AppError) {
        return reply.code(400).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  // GET /wallet/me/transactions
  app.get('/me/transactions', { preHandler: [app.authenticate, app.requireRole('STUDENT')] }, async (req, reply) => {
    const wallet = await app.prisma.wallet.findUnique({ where: { userId: req.user.id } });
    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || 20, 50);

    const [transactions, total] = await Promise.all([
      app.prisma.transaction.findMany({
        where: { OR: [{ fromWalletId: wallet!.id }, { toWalletId: wallet!.id }] },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { fromWallet: { include: { user: { select: { name: true } } } }, toWallet: { include: { user: { select: { name: true } } } } }
      }),
      app.prisma.transaction.count({ where: { OR: [{ fromWalletId: wallet!.id }, { toWalletId: wallet!.id }] } })
    ]);

    return {
      transactions: transactions.map(t => ({
        id: t.id,
        amount: t.amount.toString(),
        type: t.type,
        status: t.status,
        note: t.note,
        counterpartyName: t.fromWalletId === wallet!.id ? t.toWallet.user.name : t.fromWallet?.user.name ?? 'Deposit',
        createdAt: t.createdAt.toISOString(),
        completedAt: t.completedAt?.toISOString() ?? null
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
    };
  });
}
```

### 5.2 Parent Deposit Endpoint

```typescript
// src/routes/wallet.parent.ts

import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { LedgerService } from '../services/ledger.service';

const depositSchema = z.object({
  amount: z.string().regex(/^\d+$/, 'Amount must be positive integer paise'),
  idempotencyKey: z.string().min(1).max(100),
  note: z.string().max(200).optional()
});

const limitSchema = z.object({
  dailyLimit: z.string().regex(/^\d+$/, 'Daily limit must be positive integer paise')
});

export async function parentWalletRoutes(app: FastifyInstance) {
  const ledger = new LedgerService();

  // GET /wallet/:studentId
  app.get('/:studentId', { preHandler: [app.authenticate, app.requireRole('PARENT')] }, async (req, reply) => {
    const student = await app.prisma.user.findUnique({
      where: { id: req.params.studentId, parentId: req.user.id, role: 'STUDENT' },
      include: { wallet: true }
    });
    if (!student) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Student not found' });

    const limits = new LimitService();
    const { spentToday, dailyLimit, remaining } = await limits.getSpendSummary(student.wallet!.id);

    return {
      studentName: student.name,
      balance: student.wallet!.balance.toString(),
      dailyLimit: dailyLimit.toString(),
      spentToday: spentToday.toString(),
      remaining: remaining.toString(),
      isFrozen: student.wallet!.isFrozen
    };
  });

  // POST /wallet/:studentId/deposit
  app.post('/:studentId/deposit', { preHandler: [app.authenticate, app.requireRole('PARENT')] }, async (req, reply) => {
    const parse = depositSchema.safeParse(req.body);
    if (!parse.success) return reply.code(400).send({ error: 'VALIDATION_ERROR', message: parse.error.message });

    const { amount: amountStr, idempotencyKey, note } = parse.data;
    const amount = BigInt(amountStr);

    const student = await app.prisma.user.findUnique({
      where: { id: req.params.studentId, parentId: req.user.id, role: 'STUDENT' },
      include: { wallet: true }
    });
    if (!student) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Student not found' });

    const result = await ledger.transfer({
      fromWalletId: null,  // Deposit: no source wallet
      toWalletId: student.wallet!.id,
      amount,
      type: 'DEPOSIT',
      idempotencyKey,
      note: note ?? 'Parent deposit'
    });

    const updatedWallet = await app.prisma.wallet.findUnique({ where: { id: student.wallet!.id } });

    return {
      transaction: {
        id: result.transaction.id,
        amount: result.transaction.amount.toString(),
        type: result.transaction.type,
        status: result.transaction.status,
        note: result.transaction.note,
        counterpartyName: 'Parent Deposit',
        createdAt: result.transaction.createdAt.toISOString(),
        completedAt: result.transaction.completedAt?.toISOString() ?? null
      },
      wallet: {
        balance: updatedWallet!.balance.toString(),
        dailyLimit: student.wallet!.dailyLimit.toString(),
        spentToday: '0',
        isFrozen: updatedWallet!.isFrozen
      }
    };
  });

  // PATCH /wallet/:studentId/limit
  app.patch('/:studentId/limit', { preHandler: [app.authenticate, app.requireRole('PARENT')] }, async (req, reply) => {
    const parse = limitSchema.safeParse(req.body);
    if (!parse.success) return reply.code(400).send({ error: 'VALIDATION_ERROR', message: parse.error.message });

    const { dailyLimit: dailyLimitStr } = parse.data;
    const dailyLimit = BigInt(dailyLimitStr);

    const student = await app.prisma.user.findUnique({
      where: { id: req.params.studentId, parentId: req.user.id, role: 'STUDENT' },
      include: { wallet: { include: { spendControls: true } } }
    });
    if (!student) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Student not found' });

    await app.prisma.spendControl.upsert({
      where: { walletId: student.wallet!.id },
      update: { dailyLimit, updatedBy: req.user.id },
      create: { walletId: student.wallet!.id, dailyLimit, updatedBy: req.user.id }
    });

    return { success: true, dailyLimit: dailyLimitStr };
  });

  // POST /wallet/:studentId/freeze
  app.post('/:studentId/freeze', { preHandler: [app.authenticate, app.requireRole('PARENT')] }, async (req, reply) => {
    const student = await app.prisma.user.findUnique({
      where: { id: req.params.studentId, parentId: req.user.id, role: 'STUDENT' },
      include: { wallet: true }
    });
    if (!student) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Student not found' });

    await app.prisma.wallet.update({ where: { id: student.wallet!.id }, data: { isFrozen: true } });
    return { success: true, isFrozen: true };
  });

  // POST /wallet/:studentId/unfreeze
  app.post('/:studentId/unfreeze', { preHandler: [app.authenticate, app.requireRole('PARENT')] }, async (req, reply) => {
    const student = await app.prisma.user.findUnique({
      where: { id: req.params.studentId, parentId: req.user.id, role: 'STUDENT' },
      include: { wallet: true }
    });
    if (!student) return reply.code(404).send({ error: 'NOT_FOUND', message: 'Student not found' });

    await app.prisma.wallet.update({ where: { id: student.wallet!.id }, data: { isFrozen: false } });
    return { success: true, isFrozen: false };
  });
}
```

---

## 6. Middleware

### 6.1 Authentication & RBAC

```typescript
// src/middleware/auth.ts

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { AuthService } from '../services/auth.service';

declare module 'fastify' {
  interface FastifyRequest {
    user?: TokenPayload;
  }
}

export async function authMiddleware(app: FastifyInstance) {
  const authService = new AuthService();
  app.decorate('authService', authService);

  app.addHook('preHandler', async (req, reply) => {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) return;

    try {
      req.user = authService.verifyToken(authHeader.slice(7));
    } catch {
      // Invalid token treated as unauthenticated
    }
  });
}

export function requireAuth(req: FastifyRequest, reply: FastifyReply, done: () => void) {
  if (!req.user) {
    return reply.code(401).send({ error: 'UNAUTHORIZED', message: 'Authentication required' });
  }
  done();
}

export function requireRole(...roles: string[]) {
  return (req: FastifyRequest, reply: FastifyReply, done: () => void) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return reply.code(403).send({ error: 'FORBIDDEN', message: 'Insufficient permissions' });
    }
    done();
  };
}
```

### 6.2 Error Handler

```typescript
// src/middleware/errorHandler.ts

import { FastifyInstance, FastifyError, FastifyReply } from 'fastify';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';

export class AppError extends Error {
  constructor(public code: string, message: string, public details?: object) {
    super(message);
    this.name = 'AppError';
  }
}

export function errorHandler(app: FastifyInstance) {
  app.setErrorHandler(async (err: FastifyError, req, reply: FastifyReply) => {
    req.log.error({ err }, 'Request error');

    if (err instanceof AppError) {
      return reply.code(errorCodeToStatus(err.code)).send({
        error: err.code,
        message: err.message,
        details: err.details
      });
    }

    if (err instanceof ZodError) {
      return reply.code(400).send({
        error: 'VALIDATION_ERROR',
        message: err.errors.map(e => `${e.path.join('.')}: ${e.message}`).join('; ')
      });
    }

    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2002') {
        // Unique constraint violation - likely idempotency key
        return reply.code(409).send({
          error: 'IDEMPOTENCY_CONFLICT',
          message: 'Duplicate request detected'
        });
      }
    }

    // Generic server error
    return reply.code(500).send({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
  });
}

function errorCodeToStatus(code: string): number {
  const map: Record<string, number> = {
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    VALIDATION_ERROR: 400,
    INSUFFICIENT_BALANCE: 400,
    DAILY_LIMIT_EXCEEDED: 400,
    WALLET_FROZEN: 400,
    IDEMPOTENCY_CONFLICT: 409,
    INVALID_AMOUNT: 400,
    ZERO_AMOUNT: 400,
    INVALID_PIN: 400,
    OTP_EXPIRED: 400,
    OTP_INVALID: 400,
    RATE_LIMITED: 429
  };
  return map[code] ?? 500;
}
```

---

## 7. Configuration & Environment

### 7.1 `.env.example`

```bash
# Database
DATABASE_URL="postgresql://campuspay:password@localhost:5432/campuspay?schema=public"

# JWT
JWT_SECRET="your-super-secret-jwt-key-min-32-chars-change-in-production"

# Server
PORT=3000
NODE_ENV=development

# SMS/OTP Provider (mock in pilot)
SMS_PROVIDER=mock
SMS_API_KEY=
SMS_SENDER_ID=CMPPAY

# Email Provider (mock in pilot)
EMAIL_PROVIDER=mock
EMAIL_API_KEY=
EMAIL_FROM=noreply@campuspay.edu

# QR Code
QR_BASE_URL=https://pay.campus.edu

# Rate Limiting
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=100
```

### 7.2 Config Validation

```typescript
// src/config/index.ts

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
```

---

## 8. Tests

### 8.1 Unit Tests: Ledger Service

```typescript
// tests/ledger.service.test.ts

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { LedgerService } from '../src/services/ledger.service';
import { PrismaClient, TransactionStatus, TransactionType } from '@prisma/client';

const prisma = new PrismaClient();

describe('LedgerService', () => {
  let ledger: LedgerService;
  let studentWalletId: string;
  let merchantWalletId: string;

  beforeEach(async () => {
    ledger = new LedgerService();
    await prisma.$transaction([
      prisma.transaction.deleteMany(),
      prisma.wallet.deleteMany(),
      prisma.user.deleteMany()
    ]);

    // Setup test wallets
    const student = await prisma.user.create({
      data: {
        phone: '9999999999',
        name: 'Test Student',
        role: 'STUDENT',
        pinHash: 'hash',
        wallet: { create: { balance: 100000n, dailyLimit: 50000n } }
      },
      include: { wallet: true }
    });
    studentWalletId = student.wallet!.id;

    const merchant = await prisma.user.create({
      data: {
        phone: '8888888888',
        name: 'Test Merchant',
        role: 'MERCHANT',
        pinHash: 'hash',
        wallet: { create: { balance: 0n, dailyLimit: 0n } }
      },
      include: { wallet: true }
    });
    merchantWalletId = merchant.wallet!.id;
  });

  it('transfers successfully with valid params', async () => {
    const result = await ledger.transfer({
      fromWalletId: studentWalletId,
      toWalletId: merchantWalletId,
      amount: 15000n,
      type: TransactionType.PAYMENT,
      idempotencyKey: 'test_key_1'
    });

    expect(result.transaction.status).toBe(TransactionStatus.SUCCESS);
    expect(result.transaction.amount).toBe(15000n);
    expect(result.fromWalletBalance).toBe(85000n);
    expect(result.toWalletBalance).toBe(15000n);
  });

  it('rejects insufficient balance', async () => {
    await expect(ledger.transfer({
      fromWalletId: studentWalletId,
      toWalletId: merchantWalletId,
      amount: 200000n, // More than balance
      type: TransactionType.PAYMENT,
      idempotencyKey: 'test_key_2'
    })).rejects.toThrow('INSUFFICIENT_BALANCE');
  });

  it('rejects frozen wallet', async () => {
    await prisma.wallet.update({ where: { id: studentWalletId }, data: { isFrozen: true } });
    
    await expect(ledger.transfer({
      fromWalletId: studentWalletId,
      toWalletId: merchantWalletId,
      amount: 10000n,
      type: TransactionType.PAYMENT,
      idempotencyKey: 'test_key_3'
    })).rejects.toThrow('WALLET_FROZEN');
  });

  it('is idempotent on duplicate key', async () => {
    const key = 'test_idempotent_key';
    
    const first = await ledger.transfer({
      fromWalletId: studentWalletId,
      toWalletId: merchantWalletId,
      amount: 10000n,
      type: TransactionType.PAYMENT,
      idempotencyKey: key
    });

    const second = await ledger.transfer({
      fromWalletId: studentWalletId,
      toWalletId: merchantWalletId,
      amount: 10000n,
      type: TransactionType.PAYMENT,
      idempotencyKey: key
    });

    expect(second.transaction.id).toBe(first.transaction.id);
    expect(second.fromWalletBalance).toBe(90000n); // Only debited once
  });

  it('rejects zero or negative amount', async () => {
    await expect(ledger.transfer({
      fromWalletId: studentWalletId,
      toWalletId: merchantWalletId,
      amount: 0n,
      type: TransactionType.PAYMENT,
      idempotencyKey: 'test_key_4'
    })).rejects.toThrow('INVALID_AMOUNT');

    await expect(ledger.transfer({
      fromWalletId: studentWalletId,
      toWalletId: merchantWalletId,
      amount: -100n,
      type: TransactionType.PAYMENT,
      idempotencyKey: 'test_key_5'
    })).rejects.toThrow('INVALID_AMOUNT');
  });

  it('handles deposit (no fromWallet)', async () => {
    const result = await ledger.transfer({
      fromWalletId: null,
      toWalletId: studentWalletId,
      amount: 50000n,
      type: TransactionType.DEPOSIT,
      idempotencyKey: 'deposit_key_1'
    });

    expect(result.transaction.type).toBe(TransactionType.DEPOSIT);
    expect(result.fromWalletBalance).toBeNull();
    expect(result.toWalletBalance).toBe(150000n);
  });
});
```

### 8.2 Integration Tests: Pay Endpoint

```typescript
// tests/pay.integration.test.ts

import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { buildApp } from '../src/app';
import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';

const prisma = new PrismaClient();

describe('POST /wallet/me/pay', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let studentToken: string;
  let studentPinToken: string;
  let merchantQrCodeId: string;
  let studentWalletId: string;
  let merchantWalletId: string;

  beforeEach(async () => {
    app = await buildApp();
    await app.ready();

    await prisma.$transaction([
      prisma.transaction.deleteMany(),
      prisma.wallet.deleteMany(),
      prisma.user.deleteMany()
    ]);

    // Create student with PIN 1234
    const pinHash = await hash('1234', 10);
    const student = await prisma.user.create({
      data: {
        phone: '9000000001',
        name: 'Test Student',
        role: 'STUDENT',
        pinHash,
        wallet: { create: { balance: 100000n, dailyLimit: 50000n } }
      },
      include: { wallet: true }
    });
    studentWalletId = student.wallet!.id;

    // Get JWT token
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-otp',
      payload: { phone: '9000000001', code: '123456' } // Mock OTP
    });
    studentToken = JSON.parse(loginRes.payload).token;

    // Get PIN token
    const pinRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-pin',
      headers: { authorization: `Bearer ${studentToken}` },
      payload: { pin: '1234' }
    });
    studentPinToken = JSON.parse(pinRes.payload).token;

    // Create merchant
    const merchant = await prisma.user.create({
      data: {
        phone: '9000000002',
        name: 'Canteen',
        role: 'MERCHANT',
        pinHash,
        wallet: { create: { balance: 0n } }
      },
      include: { wallet: true }
    });
    merchantWalletId = merchant.wallet!.id;

    // Generate QR
    const qrRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/merchants',
      headers: { authorization: `Bearer ${adminToken}` }, // Assume admin exists
      payload: { userId: merchant.id, shopName: 'Campus Canteen', category: 'CANTEEN' }
    });
    merchantQrCodeId = JSON.parse(qrRes.payload).qrCodeId;
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('pays successfully with valid PIN and balance', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/wallet/me/pay',
      headers: { authorization: `Bearer ${studentToken}` },
      payload: {
        merchantQrCodeId,
        amount: '15000',
        idempotencyKey: 'pay_test_1',
        pinToken: studentPinToken
      }
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.transaction.status).toBe('SUCCESS');
    expect(body.transaction.amount).toBe('15000');
    expect(body.wallet.balance).toBe('85000');
    expect(body.wallet.spentToday).toBe('15000');
  });

  it('rejects insufficient balance', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/wallet/me/pay',
      headers: { authorization: `Bearer ${studentToken}` },
      payload: {
        merchantQrCodeId,
        amount: '200000', // More than balance
        idempotencyKey: 'pay_test_2',
        pinToken: studentPinToken
      }
    });

    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.payload).error).toBe('INSUFFICIENT_BALANCE');
  });

  it('rejects daily limit exceeded', async () => {
    // First payment: 40000
    await app.inject({
      method: 'POST',
      url: '/api/v1/wallet/me/pay',
      headers: { authorization: `Bearer ${studentToken}` },
      payload: { merchantQrCodeId, amount: '40000', idempotencyKey: 'pay_limit_1', pinToken: studentPinToken }
    });

    // Second payment: 20000 (would exceed 50000 limit)
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/wallet/me/pay',
      headers: { authorization: `Bearer ${studentToken}` },
      payload: { merchantQrCodeId, amount: '20000', idempotencyKey: 'pay_limit_2', pinToken: studentPinToken }
    });

    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.payload).error).toBe('DAILY_LIMIT_EXCEEDED');
  });

  it('rejects frozen wallet', async () => {
    await prisma.wallet.update({ where: { id: studentWalletId }, data: { isFrozen: true } });

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/wallet/me/pay',
      headers: { authorization: `Bearer ${studentToken}` },
      payload: { merchantQrCodeId, amount: '10000', idempotencyKey: 'pay_frozen_1', pinToken: studentPinToken }
    });

    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.payload).error).toBe('WALLET_FROZEN');
  });

  it('is idempotent on duplicate key', async () => {
    const key = 'pay_idempotent_test';
    
    const first = await app.inject({
      method: 'POST',
      url: '/api/v1/wallet/me/pay',
      headers: { authorization: `Bearer ${studentToken}` },
      payload: { merchantQrCodeId, amount: '10000', idempotencyKey: key, pinToken: studentPinToken }
    });

    const second = await app.inject({
      method: 'POST',
      url: '/api/v1/wallet/me/pay',
      headers: { authorization: `Bearer ${studentToken}` },
      payload: { merchantQrCodeId, amount: '10000', idempotencyKey: key, pinToken: studentPinToken }
    });

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect(JSON.parse(first.payload).transaction.id).toBe(JSON.parse(second.payload).transaction.id);
    
    // Balance only debited once
    const walletRes = await app.inject({
      method: 'GET',
      url: '/api/v1/wallet/me',
      headers: { authorization: `Bearer ${studentToken}` }
    });
    expect(JSON.parse(walletRes.payload).balance).toBe('90000');
  });
});
```

---

## 9. Deployment & Operations

### 9.1 Dockerfile

```dockerfile
# Dockerfile
FROM node:20-alpine AS base

# Install dependencies only when needed
FROM base AS deps
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci

# Generate Prisma client
FROM base AS generator
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY prisma ./prisma/
RUN npx prisma generate

# Build application
FROM base AS builder
WORKDIR /app
COPY --from=generator /app/node_modules ./node_modules
COPY --from=generator /app/prisma ./prisma/
COPY . .
RUN npm run build

# Production image
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma/
COPY --from=builder /app/package.json ./

EXPOSE 3000
CMD ["node", "dist/server.js"]
```

### 9.2 Docker Compose (Development)

```yaml
# docker-compose.yml
version: '3.8'

services:
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_USER: campuspay
      POSTGRES_PASSWORD: password
      POSTGRES_DB: campuspay
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U campuspay"]
      interval: 5s
      timeout: 5s
      retries: 5

  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      DATABASE_URL: postgresql://campuspay:password@postgres:5432/campuspay?schema=public
      JWT_SECRET: dev-secret-change-in-production-min-32-chars
      NODE_ENV: development
    depends_on:
      postgres:
        condition: service_healthy
    volumes:
      - .:/app
      - /app/node_modules

volumes:
  postgres_data:
```

### 9.3 Database Migrations

```bash
# Development
npx prisma migrate dev --name init

# Production
npx prisma migrate deploy
```

---

## 10. Observability

### 10.1 Structured Logging (Pino)

```typescript
// src/config/logger.ts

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
```

### 10.2 Health Checks

```typescript
// src/routes/health.ts

import { FastifyInstance } from 'fastify';

export async function healthRoutes(app: FastifyInstance) {
  app.get('/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }));
  
  app.get('/health/db', async () => {
    await app.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok', database: 'connected' };
  });
}
```

---

## 11. Security Checklist (Pre-Launch)

| Check | Status | Notes |
|-------|--------|-------|
| All PINs bcrypt hashed | ✅ | `pinHash` in User, `codeHash` in OtpCode |
| No plaintext secrets in logs | ✅ | Pino redaction configured |
| JWT secrets from env only | ✅ | `JWT_SECRET` in `.env` |
| `.env` not committed | ✅ | `.gitignore` includes `.env` |
| HTTPS enforced in production | 🔲 | Configure reverse proxy (nginx/Traefik) |
| Rate limiting on auth endpoints | 🔲 | Add Fastify rate-limit plugin |
| Idempotency keys validated | ✅ | Unique constraint + advisory locks |
| RBAC on all routes | ✅ | `requireRole` middleware |
| Money as BigInt (paise) | ✅ | Schema + service layer |
| Serializable isolation for transfers | ✅ | Prisma transaction config |
| OTP expiry & single-use | ✅ | `expiresAt`, `used` flag |

---

## 12. Appendix: API Contract Summary

| Endpoint | Method | Auth | Role | Idempotent |
|----------|--------|------|------|------------|
| `/auth/send-otp` | POST | No | Public | No |
| `/auth/verify-otp` | POST | No | Public | No |
| `/auth/set-pin` | POST | JWT | Any | No |
| `/auth/verify-pin` | POST | JWT | Any | No |
| `/wallet/me` | GET | JWT | STUDENT | N/A |
| `/wallet/me/pay` | POST | JWT | STUDENT | Yes (`idempotencyKey`) |
| `/wallet/me/transactions` | GET | JWT | STUDENT | N/A |
| `/wallet/{id}` | GET | JWT | PARENT | N/A |
| `/wallet/{id}/deposit` | POST | JWT | PARENT | Yes (`idempotencyKey`) |
| `/wallet/{id}/limit` | PATCH | JWT | PARENT | No |
| `/wallet/{id}/freeze` | POST | JWT | PARENT | No |
| `/wallet/{id}/unfreeze` | POST | JWT | PARENT | No |
| `/wallet/{id}/transactions` | GET | JWT | PARENT | N/A |
| `/merchant/me/sales` | GET | JWT | MERCHANT | N/A |
| `/merchant/me/qr` | GET | JWT | MERCHANT | N/A |
| `/admin/students` | POST | JWT | ADMIN | No |
| `/admin/parents` | POST | JWT | ADMIN | No |
| `/admin/merchants` | POST | JWT | ADMIN | No |
| `/admin/cash-in` | POST | JWT | ADMIN | Yes (`idempotencyKey`) |
| `/admin/wallets/{id}/freeze` | POST | JWT | ADMIN | No |
| `/admin/wallets/{id}/unfreeze` | POST | JWT | ADMIN | No |
| `/admin/reports/settlement` | GET | JWT | ADMIN | N/A |

---

### 3.3 Frontend API Specification

#### Base Configuration

```yaml
openapi: 3.1.0
info:
  title: CampusPay Frontend API
  version: 1.0.0
  description: Frontend integration API for CampusPay wallet operations
servers:
  - url: http://localhost:3000/api/v1
    description: Development server
security:
  - BearerAuth: []
components:
  securitySchemes:
    BearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
```

#### Student Mobile App Endpoints

| Method | Path | Description | Auth |
|--------|------|-------------|------|
| `GET` | `/wallet/me` | Get balance, limit, spent today, frozen status | JWT |
| `GET` | `/wallet/me/transactions` | Paginated transaction history | JWT |
| `POST` | `/wallet/me/pay` | Scan & pay merchant QR | JWT + PIN token |
| `POST` | `/auth/send-otp` | Send 6-digit OTP to phone | Public |
| `POST` | `/auth/verify-otp` | Verify OTP, return JWT + user | Public |
| `POST` | `/auth/set-pin` | Set/change 4-digit PIN | Auth (OTP or current PIN) |
| `POST` | `/auth/verify-pin` | Verify 4-digit PIN, return short-lived token | JWT |

#### Parent Portal Endpoints

| Method | Path | Description | Auth |
|--------|------|-------------|------|
| `GET` | `/wallet/{studentId}` | View child's wallet info | JWT |
| `POST` | `/wallet/{studentId}/deposit` | Deposit funds | JWT |
| `PATCH` | `/wallet/{studentId}/limit` | Update daily spending limit | JWT |
| `POST` | `/wallet/{studentId}/freeze` | Freeze wallet | JWT |
| `POST` | `/wallet/{studentId}/unfreeze` | Unfreeze wallet | JWT |
| `GET` | `/wallet/{studentId}/transactions` | View child's transaction history | JWT |

#### Merchant Endpoints

| Method | Path | Description | Auth |
|--------|------|-------------|------|
| `GET` | `/merchant/me/sales` | Daily sales summary | JWT |
| `GET` | `/merchant/me/qr` | Get static QR code data | JWT |

#### Admin Endpoints

| Method | Path | Description | Auth |
|--------|------|-------------|------|
| `POST` | `/admin/students` | Onboard student | JWT |
| `POST` | `/admin/parents` | Onboard parent | JWT |
| `POST` | `/admin/merchants` | Onboard merchant | JWT |
| `POST` | `/admin/cash-in` | Process cash-in deposit | JWT |
| `POST` | `/admin/wallets/{id}/freeze` | Freeze any wallet | JWT |
| `POST` | `/admin/wallets/{id}/unfreeze` | Unfreeze any wallet | JWT |
| `GET` | `/admin/reports/settlement` | Export settlement CSV/Excel | JWT |

#### WebSocket Events (Socket.io)

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| `transaction:success` | Server → Student | `{ transactionId, amount, counterpartyName }` | Real-time payment success notification |
| `transaction:pending` | Server → Parent | `{ transactionId, amount, studentId }` | Real-time pending transaction alert |
| `wallet:updated` | Server → Any | `{ walletId, balance, spentToday }` | Real-time wallet balance update |

### 3.4 Frontend Integration Patterns

#### Payment Flow (Student → Merchant)

1. Student opens app and scans merchant QR code
2. App calls `GET /merchant/me/qr` or reads QR from merchant display
3. App calls `POST /wallet/me/pay` with: `merchantQrCodeId`, `amount`, `idempotencyKey`, `pinToken`
4. Backend validates PIN, checks balance/limit, executes double-entry transfer
5. On success: WebSocket `transaction:success` emitted, UI shows confirmation
6. On failure: UI shows error inline, retry with new idempotency key

#### Deposit Flow (Parent → Student)

1. Parent logs into portal, navigates to child's wallet
2. Parent enters amount and optional note, generates idempotency key
3. App calls `POST /wallet/{studentId}/deposit`
4. Backend creates deposit transaction, updates wallet balance
5. WebSocket `wallet:updated` emitted, UI reflects new balance

#### QR Code Scanning (Student Mobile)

1. Student taps "Scan QR" button
2. Expo camera prompt opens, scans merchant QR
3. Decoded data contains `{ type: 'MERCHANT_PAY', merchantId, ... }`
4. App extracts `merchantId` and calls pay endpoint with amount
5. Payment proceeds as normal flow

### 3.5 Frontend State Management

**React Query Keys:**
- `walletMe` - Student's current wallet state
- `walletStudent({ id })` - Parent views specific student wallet
- `transactionsMe` - Student's transaction history (paginated)
- `transactionsStudent({ id })` - Parent's child transaction history
- `merchantSales` - Merchant's daily sales
- `adminSettlement` - Admin settlement export

**Cache Times:**
- Wallet data: 30 seconds (fresh balance)
- Transaction history: 2 minutes
- Merchant QR codes: 5 minutes (static)
- Admin reports: 1 minute

**Error Handling Patterns:**
- 401 → Clear auth token, redirect to login
- 403 → Show permission error inline
- 400 → Show validation error messages from server
- 409 (idempotency conflict) → Suggest retry with new key
- Network errors → Show retry button, queue offline attempts

### 3.6 Mobile-Specific Considerations

**React Native Platform Notes:**
- iOS: Use `react-native-screens` + `react-native-safe-area-context` for proper screen handling
- Android: Back button handling for payment confirmation flows
- Offline mode: Queue payment attempts when connectivity is lost, sync on reconnect
- Biometric authentication: Optional PIN bypass with faceID/touchID for approved ops
- App size: Keep under 50MB, code-split payment-critical routes

**Accessibility:**
- All touch targets minimum 48dp high
- Color contrast ratio 4.5:1 minimum
- Screen reader labels on all interactive elements
- Dark mode support (prefers-color-scheme media query)
- Font scaling up to 200% without breaking layout

**Performance:**
- Initial load < 3 seconds on 3G
- QR scan latency < 2 seconds
- Transaction list virtualized (InfiniteQuery with page tokens)
- Image optimization: WebP format, max 200KB per QR-related image