# CampusPay — Technical Requirements Document (TRD)

**Version:** 1.0  
**Based on PRD:** v1.1 (CampusPay School & College Wallet)  
**Status:** Draft for Pilot Implementation  
**Last Updated:** 2026-12-18

---

## 1. System Overview

### 1.1 Purpose
This TRD translates the CampusPay PRD functional requirements (FR-01 through FR-10) and non-functional requirements into concrete technical specifications for the pilot MVP. It covers system architecture, API contracts, data models, security controls, and operational requirements.

### 1.2 Scope Alignment
| PRD Section | TRD Coverage |
|-------------|--------------|
| FR-01 (Onboarding) | Auth service, user registration API, OTP flow |
| FR-02 (Deposits) | Deposit API, ledger service, transaction recording |
| FR-03 (Payments) | Scan & Pay API, idempotency, PIN verification |
| FR-04 (Limit Enforcement) | Limit service, pre-debit validation pipeline |
| FR-05 (Freeze/Unfreeze) | Wallet state machine, admin/parent endpoints |
| FR-06 (Merchant View) | Merchant dashboard API, payment confirmation flow |
| FR-07 (Security) | PIN hashing, JWT, secret management, audit logging |
| FR-08 (Idempotency) | Idempotency key middleware, deduplication logic |
| FR-09 (RBAC) | Role middleware, route guards, permission matrix |
| FR-10 (Money Math) | Integer paise type, decimal handling, rounding rules |

### 1.3 Non-Goals (Per PRD Frozen Scope)
- Bank account linking, card storage, ATM cash-out
- External P2P transfers, loans/BNPL, investments
- Physical card issuance, AI predictions, live bank escrow

---

## 2. System Architecture

### 2.1 High-Level Architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Student   │     │   Parent    │     │  Merchant   │
│   Mobile    │     │   Mobile    │     │   Tablet    │
└──────┬──────┘     └──────┬──────┘     └──────┬──────┘
       │                   │                   │
       └───────────────────┼───────────────────┘
                           ▼
              ┌─────────────────────────┐
              │     API Gateway         │
              │  (Rate Limit, Auth,     │
              │   Idempotency, Logging) │
              └───────────┬─────────────┘
                          │
        ┌─────────────────┼─────────────────┐
        ▼                 ▼                 ▼
┌───────────────┐ ┌───────────────┐ ┌───────────────┐
│  Auth Service │ │ Wallet Service│ │ Merchant Svc  │
│  (JWT, OTP,   │ │ (Ledger,      │ │ (QR, Sales,   │
│   PIN, Roles) │ │  Limits,      │ │  Confirmations)│
│               │ │  Freeze)      │ │               │
└───────┬───────┘ └───────┬───────┘ └───────┬───────┘
        │                 │                 │
        └─────────────────┼─────────────────┘
                          ▼
              ┌─────────────────────────┐
              │   PostgreSQL Database   │
              │  (ACID, Row-Level Locks,│
              │   Advisory Locks for    │
              │   Idempotency)          │
              └─────────────────────────┘
                          │
              ┌───────────┴───────────┐
              ▼                       ▼
       ┌─────────────┐         ┌─────────────┐
       │  SMS/OTP    │         │   Email     │
       │  Provider   │         │  Provider   │
       └─────────────┘         └─────────────┘
```

### 2.2 Service Boundaries

| Service | Responsibility | Key APIs |
|---------|---------------|----------|
| **Auth Service** | Phone OTP, PIN verification, JWT issuance, role claims | `POST /auth/otp/request`, `POST /auth/otp/verify`, `POST /auth/pin/verify`, `POST /auth/refresh` |
| **Wallet Service** | Balance, deposits, payments, limits, freeze, ledger | `GET /wallets/{id}`, `POST /wallets/{id}/deposit`, `POST /wallets/{id}/pay`, `POST /wallets/{id}/freeze`, `GET /wallets/{id}/transactions` |
| **Merchant Service** | QR codes, payment confirmations, sales reports | `GET /merchants/{id}/qr`, `GET /merchants/{id}/sales`, `GET /merchants/{id}/transactions` |
| **Admin Service** | User/merchant onboarding, cash-in, settlement exports | `POST /admin/users`, `POST /admin/merchants`, `POST /admin/cash-in`, `GET /admin/settlement` |

### 2.3 Technology Stack (Pilot)

| Layer | Technology | Rationale |
|-------|------------|-----------|
| **Runtime** | Node.js 20 LTS (TypeScript) | Team familiarity, strong typing for money math |
| **Framework** | Fastify | Low overhead, built-in validation, plugin ecosystem |
| **Database** | PostgreSQL 16 | ACID transactions, advisory locks, JSONB for metadata |
| **ORM** | Prisma | Type-safe schema, migrations, connection pooling |
| **Auth** | JWT (HS256) + bcrypt (cost 12) | Stateless, short expiry, PIN hashing |
| **Cache** | Redis 7 (required) | Distributed rate limits, OTP throttling, refresh token blacklist, idempotency audit; HA cluster for pilot |
| **Queue** | BullMQ (Redis) | Async receipt emails, settlement exports |
| **Observability** | Pino (logs), Prometheus metrics, OpenTelemetry traces | Structured logs, SLO tracking |

---

## 3. API Specification

### 3.1 Conventions

| Convention | Standard |
|------------|----------|
| **Base URL** | `https://api.campuspay.local/v1` (pilot) |
| **Auth** | `Authorization: Bearer <JWT>` |
| **Idempotency** | `Idempotency-Key: <UUIDv4>` (required on all mutating endpoints) |
| **Request ID** | `X-Request-ID: <UUIDv4>` (echoed in response) |
| **Errors** | `{ "error": "CODE", "message": "human readable", "details": {} }` |
| **Money** | All amounts in **integer paise** (e.g., ₹45.50 → `4550`) |
| **Dates** | ISO 8601 UTC (`2026-12-18T10:30:00Z`) |
| **Pagination** | `?limit=20&cursor=<opaque>` |
| **API Versioning** | URL prefix `/v1`; breaking changes → `/v2`; deprecated endpoints return `Sunset` header with removal date |

### 3.2 Error Codes (Standardized)

| Code | HTTP | Description |
|------|------|-------------|
| `UNAUTHENTICATED` | 401 | Missing/invalid/expired JWT |
| `FORBIDDEN` | 403 | Role lacks permission for resource |
| `NOT_FOUND` | 404 | Resource not found |
| `VALIDATION_ERROR` | 400 | Request body/query invalid |
| `INSUFFICIENT_BALANCE` | 409 | `balance < amount` |
| `DAILY_LIMIT_EXCEEDED` | 409 | `spent_today + amount > daily_limit` |
| `WALLET_FROZEN` | 409 | Wallet is frozen |
| `INVALID_PIN` | 401 | PIN verification failed |
| `IDEMPOTENCY_CONFLICT` | 409 | Same key, different request payload |
| `IDEMPOTENT_REPLAY` | 200 | Same key, same payload — returns original response with `idempotent: true` |
| `MERCHANT_CATEGORY_BLOCKED` | 409 | Parent blocked this category |
| `RATE_LIMITED` | 429 | Too many requests |

### 3.3 Auth Service APIs

#### `POST /auth/otp/request`
**Request:**
```json
{ "phone": "+919876543210", "role": "STUDENT|PARENT|MERCHANT|ADMIN" }
```
**Response (200):**
```json
{ "otp_id": "uuid", "expires_in_seconds": 300 }
```
**Rate Limit:** 3 requests/phone/hour

#### `POST /auth/otp/verify`
**Request:**
```json
{ "otp_id": "uuid", "code": "123456" }
```
**Response (200):**
```json
{ "access_token": "jwt", "refresh_token": "jwt", "user": { "id": "uuid", "role": "STUDENT", "phone": "+91...", "name": "..." } }
```
**JWT Claims:** `sub` (user_id), `role`, `phone`, `iat`, `exp` (15min access, 7d refresh)

#### `POST /auth/pin/verify`
**Request:**
```json
{ "pin": "1234" }
```
**Headers:** `Authorization: Bearer <access_token>`
**Response (200):**
```json
{ "pin_verified": true, "wallet_id": "uuid" }
```
**Rate Limit:** 5 attempts/15min per wallet (then 15min lockout)

#### `POST /auth/refresh`
**Request:**
```json
{ "refresh_token": "jwt" }
```
**Response (200):** New access + refresh token pair

---

### 3.4 Wallet Service APIs

#### `GET /wallets/{walletId}`
**Headers:** `Authorization: Bearer <jwt>`
**Response (200):**
```json
{
  "wallet_id": "uuid",
  "balance": 35000,
  "currency": "INR",
  "is_frozen": false,
  "daily_limit": 15000,
  "spent_today": 4000,
  "remaining_today": 11000,
  "updated_at": "2026-12-18T10:30:00Z"
}
```
**RBAC:** STUDENT (own), PARENT (linked), ADMIN (all)

#### `POST /wallets/{walletId}/deposit`
**Headers:** `Authorization: Bearer <jwt>`, `Idempotency-Key: <uuid>`
**Request:**
```json
{ "amount": 50000, "note": "Monthly allowance", "source": "PARENT_UPI|ADMIN_CASH" }
```
**Response (200):**
```json
{
  "transaction_id": "uuid",
  "wallet_id": "uuid",
  "amount": 50000,
  "type": "DEPOSIT",
  "status": "SUCCESS",
  "balance_after": 85000,
  "created_at": "2026-12-18T10:30:00Z",
  "idempotent": false
}
```
**RBAC:** PARENT (linked), ADMIN
**Validation:** `amount > 0`, `amount <= MAX_DEPOSIT` (config, default ₹10,000)

#### `POST /wallets/{walletId}/pay`
**Headers:** `Authorization: Bearer <jwt>`, `Idempotency-Key: <uuid>`
**Request:**
```json
{ "merchant_id": "uuid", "amount": 4500, "pin": "1234", "note": "Canteen lunch" }
```
**Response (200):**
```json
{
  "transaction_id": "uuid",
  "from_wallet_id": "uuid",
  "to_wallet_id": "uuid",
  "amount": 4500,
  "type": "PAYMENT",
  "status": "SUCCESS",
  "balance_after": 30500,
  "merchant_name": "Campus Canteen",
  "created_at": "2026-12-18T10:30:00Z",
  "idempotent": false
}
```
**Pre-Debit Validation Pipeline (atomic, in order):**
1. Wallet exists and not frozen
2. PIN verified (bcrypt compare)
3. `balance >= amount`
4. `spent_today + amount <= daily_limit`
5. Merchant category not in `spend_controls.blocked_categories`
6. Merchant `is_active === true`
7. Idempotency key not used for different payload

#### `POST /wallets/{walletId}/freeze`
**Headers:** `Authorization: Bearer <jwt>`
**Request:**
```json
{ "reason": "LOST_PHONE|SUSPECTED_FRAUD|PARENT_REQUEST", "initiated_by": "PARENT|STUDENT|ADMIN" }
```
**Response (200):**
```json
{ "wallet_id": "uuid", "is_frozen": true, "frozen_at": "2026-12-18T10:30:00Z", "frozen_by": "uuid" }
```
**RBAC:** PARENT (linked), STUDENT (own), ADMIN

#### `POST /wallets/{walletId}/unfreeze`
**Headers:** `Authorization: Bearer <jwt>`
**Request:**
```json
{ "reason": "PHONE_RECOVERED|PARENT_APPROVED" }
```
**Response (200):**
```json
{ "wallet_id": "uuid", "is_frozen": false, "unfrozen_at": "2026-12-18T10:30:00Z" }
```
**RBAC:** PARENT (linked), ADMIN

#### `GET /wallets/{walletId}/transactions`
**Headers:** `Authorization: Bearer <jwt>`
**Query:** `?limit=20&cursor=&type=DEPOSIT|PAYMENT|REFUND&from=2026-12-01&to=2026-12-18`
**Response (200):**
```json
{
  "transactions": [...],
  "next_cursor": "opaque"
}
```
**RBAC:** STUDENT (own), PARENT (linked), ADMIN (all)

---

### 3.5 Merchant Service APIs

#### `GET /merchants/{merchantId}/qr`
**Headers:** `Authorization: Bearer <jwt>` (MERCHANT or ADMIN)
**Response (200):**
```json
{
  "merchant_id": "uuid",
  "qr_code_id": "uuid",
  "qr_image_url": "https://cdn.campuspay.local/qr/uuid.png",
  "qr_payload": "campuspay://pay?merchant_id=uuid&amount=",
  "shop_name": "Campus Canteen",
  "category": "CANTEEN"
}
```

#### `GET /merchants/{merchantId}/sales`
**Headers:** `Authorization: Bearer <jwt>` (MERCHANT or ADMIN)
**Query:** `?date=2026-12-18`
**Response (200):**
```json
{
  "date": "2026-12-18",
  "total_transactions": 47,
  "total_amount": 234500,
  "by_category": { "CANTEEN": 180000, "STATIONERY": 54500 },
  "transactions": [...]
}
```

#### `GET /merchants/{merchantId}/transactions`
**Headers:** `Authorization: Bearer <jwt>` (MERCHANT or ADMIN)
**Query:** `?limit=20&cursor=&status=SUCCESS|PENDING|FAILED`
**Response (200):**
```json
{
  "transactions": [
    {
      "transaction_id": "uuid",
      "student_name": "Rahul K.",
      "amount": 4500,
      "status": "SUCCESS",
      "created_at": "2026-12-18T10:30:00Z"
    }
  ],
  "next_cursor": "opaque"
}
```

---

### 3.6 Admin Service APIs

#### `POST /admin/users`
**Headers:** `Authorization: Bearer <jwt>` (ADMIN only)
**Request:**
```json
{ "name": "Rahul Kumar", "phone": "+919876543210", "role": "STUDENT", "student_roll_no": "2026CS001", "parent_phone": "+919876543211" }
```
**Response (201):** Created user + wallet

#### `POST /admin/merchants`
**Headers:** `Authorization: Bearer <jwt>` (ADMIN only)
**Request:**
```json
{ "shop_name": "Campus Canteen", "category": "CANTEEN", "owner_phone": "+919876543212" }
```
**Response (201):** Created merchant + user + QR code

#### `POST /admin/cash-in`
**Headers:** `Authorization: Bearer <jwt>` (ADMIN only), `Idempotency-Key: <uuid>`
**Request:**
```json
{ "wallet_id": "uuid", "amount": 50000, "note": "Cash deposit at counter" }
```
**Response (200):** Deposit transaction (same as wallet deposit)

#### `GET /admin/settlement`
**Headers:** `Authorization: Bearer <jwt>` (ADMIN only)
**Query:** `?from=2026-12-01&to=2026-12-18&format=csv|json`
**Response (200):** Settlement report (CSV stream or JSON)

---

## 4. Data Models

### 4.1 PostgreSQL Schema (Prisma)

```prisma
// prisma/schema.prisma

enum Role {
  STUDENT
  PARENT
  MERCHANT
  ADMIN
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

enum MerchantCategory {
  CANTEEN
  STATIONERY
  FEST
  MESS
}

model User {
  id            String    @id @default(uuid())
  name          String
  phone         String    @unique
  role          Role
  studentRollNo String?   @unique @map("student_roll_no")
  pinHash       String    @map("pin_hash")
  parentId      String?   @map("parent_id")
  createdAt     DateTime  @default(now()) @map("created_at")
  updatedAt     DateTime  @updatedAt @map("updated_at")

  wallet        Wallet?
  parent        User?     @relation("ParentChild", fields: [parentId], references: [id])
  children      User[]    @relation("ParentChild")
  merchant      Merchant?
  transactionsFrom Transaction[] @relation("FromWallet")
  transactionsTo   Transaction[] @relation("ToWallet")

  @@index([phone])
  @@index([studentRollNo])
  @@map("users")
}

model Wallet {
  id           String   @id @default(uuid())
  userId       String   @unique @map("user_id")
  balance      BigInt   @default(0)  // paise
  isFrozen     Boolean  @default(false) @map("is_frozen")
  dailyLimit   BigInt   @default(0)  @map("daily_limit")
  updatedAt    DateTime @updatedAt @map("updated_at")

  user         User     @relation(fields: [userId], references: [id])
  spendControl SpendControl?
  transactionsFrom Transaction[] @relation("FromWallet")
  transactionsTo   Transaction[] @relation("ToWallet")

  @@map("wallets")
}

model Merchant {
  id          String            @id @default(uuid())
  userId      String            @unique @map("user_id")
  shopName    String            @map("shop_name")
  category    MerchantCategory
  qrCodeId    String            @unique @map("qr_code_id")
  isActive    Boolean           @default(true) @map("is_active")
  createdAt   DateTime          @default(now()) @map("created_at")
  updatedAt   DateTime          @updatedAt @map("updated_at")

  user        User              @relation(fields: [userId], references: [id])
  transactions Transaction[]     @relation("ToWallet")

  @@map("merchants")
}

model Transaction {
  id              String            @id @default(uuid())
  idempotencyKey  String            @unique @map("idempotency_key")
  fromWalletId    String?           @map("from_wallet_id")
  toWalletId      String?           @map("to_wallet_id")
  amount          BigInt            // paise, positive
  type            TransactionType
  status          TransactionStatus @default(PENDING)
  note            String?
  createdAt       DateTime          @default(now()) @map("created_at")
  completedAt     DateTime?         @map("completed_at")

  fromWallet      Wallet?           @relation("FromWallet", fields: [fromWalletId], references: [id])
  toWallet        Wallet?           @relation("ToWallet", fields: [toWalletId], references: [id])
  merchant        Merchant?         @relation(fields: [toWalletId], references: [id])

  @@index([fromWalletId])
  @@index([toWalletId])
  @@index([idempotencyKey])
  @@index([createdAt])
  @@map("transactions")
}

model SpendControl {
  walletId         String   @id @map("wallet_id")
  dailyLimit       BigInt   @map("daily_limit")
  blockedCategories MerchantCategory[] @map("blocked_categories")
  updatedBy        String   @map("updated_by")
  updatedAt        DateTime @updatedAt @map("updated_at")

  wallet           Wallet   @relation(fields: [walletId], references: [id])

  @@map("spend_controls")
}

// Advisory lock for idempotency (not a table, but used in code)
// SELECT pg_advisory_xact_lock(hashtext('idem:' || $idempotencyKey))
```

### 4.2 Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| **BigInt for money** | Integer paise — no floating-point errors; Prisma maps to `BigInt` (JS `bigint`) |
| **Advisory locks for idempotency** | `pg_advisory_xact_lock` — lightweight, no extra table, auto-released on commit/rollback |
| **Row-level locks on wallet** | `SELECT ... FOR UPDATE` on wallet row during payment — prevents race conditions |
| **Transaction status enum** | PENDING → SUCCESS/FAILED — allows async settlement tracking |
| **Soft delete not used** | Audit trail required; freeze replaces delete |
| **SpendControl separate table** | Allows parent to update limits without wallet lock contention |

---

## 5. Security Requirements

### 5.1 Authentication & Authorization

| Control | Implementation |
|---------|----------------|
| **JWT** | HS256, 15min access, 7d refresh; rotating secrets via env |
| **PIN Hashing** | bcrypt cost 12; constant-time comparison |
| **OTP** | 6-digit, 5min expiry, rate-limited (3/hr/phone); stored hashed in Redis with TTL |
| **RBAC** | Middleware extracts `role` from JWT; route-level permission matrix |
| **Session Invalidation** | Refresh token blacklist in Redis on logout/password change |

### 5.2 Data Protection

| Data | At Rest | In Transit | In Logs |
|------|---------|------------|---------|
| PIN hash | bcrypt | N/A | Never logged |
| Phone | Plaintext (indexed) | TLS 1.2+ | Masked: `+9198****3210` |
| Balance/Amount | BigInt | TLS 1.2+ | Never logged in full |
| JWT Secret | Env var only | N/A | Never logged |
| API Keys | Env var only | TLS 1.2+ | Never logged |

### 5.3 Infrastructure Security

- **TLS 1.2+** everywhere (API, DB, external providers)
- **Helmet.js** headers: CSP, HSTS, X-Frame-Options, Referrer-Policy
- **Rate Limiting:** 100 req/min/IP globally; 10 req/min/auth endpoints
- **CORS:** Restricted to known frontend origins
- **Secrets:** `.env` only; `.env.example` in repo with placeholders
- **Dependency Scanning:** `npm audit` + Snyk in CI

### 5.4 External Provider Resilience

| Provider | Circuit Breaker | Fallback | Timeout |
|----------|-----------------|----------|---------|
| **SMS/OTP (Twilio)** | Open after 5 failures in 30s | Mock provider (logs OTP for pilot) | 5s connect, 10s read |
| **Email (SendGrid)** | Open after 3 failures in 60s | Queue in BullMQ for retry | 5s connect, 15s read |
| **QR CDN** | Open after 3 failures | Return signed URL placeholder | 3s connect, 5s read |

**Implementation:** Use `opossum` or similar circuit breaker library. Track metrics: `circuit_breaker_state{provider,state}`, `provider_fallback_total{provider}`.

---

## 6. Idempotency Implementation

### 6.1 Flow

```
Client Request (Idempotency-Key: uuid)
        │
        ▼
Middleware: Extract key, validate UUID format
        │
        ▼
pg_advisory_xact_lock(hashtext('idem:' || key))
        │
        ├── Key not seen → Proceed to handler
        │                 Handler executes in transaction
        │                 On success: store key + response hash in idempotency_keys table
        │                 Return response + idempotent: false
        │
        └── Key seen → Compare request hash with stored hash
                      │
                      ├── Match → Return stored response + idempotent: true
                      │
                      └── Mismatch → 409 IDEMPOTENCY_CONFLICT
```

### 6.2 Idempotency Keys Table (Optional, for audit)

```sql
CREATE TABLE idempotency_keys (
  key_hash      CHAR(64) PRIMARY KEY,  -- SHA256(key)
  request_hash  CHAR(64) NOT NULL,     -- SHA256(canonical_request)
  response_body JSONB NOT NULL,
  status_code   INT NOT NULL,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  expires_at    TIMESTAMPTZ NOT NULL   -- 24h TTL
);
CREATE INDEX ON idempotency_keys (expires_at);
```

### 6.3 Scope
**Required on:** `POST /wallets/{id}/deposit`, `POST /wallets/{id}/pay`, `POST /admin/cash-in`, `POST /auth/otp/request`
**Not required on:** GET endpoints, `POST /auth/otp/verify`, `POST /auth/pin/verify`, `POST /auth/refresh`

---

## 7. Concurrency & Consistency

### 7.1 Payment Critical Section

```typescript
// Pseudocode for ledgerService.executePayment()
// PIN verification happens BEFORE transaction to avoid holding row locks during bcrypt (~300ms)

async function executePayment(input: PaymentInput): Promise<Transaction> {
  // 0. Verify PIN FIRST (outside transaction) — fail fast, no locks held
  await verifyPin(input.walletId, input.pin);

  return await prisma.$transaction(async (tx) => {
    // 1. Acquire row lock on wallets in consistent order (prevents deadlocks)
    const [fromWalletId, toWalletId] = [input.walletId, input.merchantWalletId].sort();
    
    const studentWallet = await tx.wallet.findUnique({
      where: { id: fromWalletId },
      lock: { mode: 'update' }  // SELECT FOR UPDATE
    });
    const merchantWallet = await tx.wallet.findUnique({
      where: { id: toWalletId },
      lock: { mode: 'update' }
    });

    // 2. Run all validations (FR-04) — wallet must be re-fetched after lock
    validateNotFrozen(studentWallet);
    validateBalance(studentWallet, input.amount);
    validateDailyLimit(studentWallet, input.amount);
    validateMerchantCategory(studentWallet, input.merchantId);
    validateMerchantActive(input.merchantId);

    // 3. Create transaction records (double-entry)
    const debitTx = await tx.transaction.create({
      data: {
        idempotencyKey: input.idempotencyKey,
        fromWalletId: input.walletId,
        toWalletId: input.merchantWalletId,
        amount: input.amount,
        type: 'PAYMENT',
        status: 'SUCCESS',
        note: input.note
      }
    });

    // 4. Update balances atomically
    await tx.wallet.update({
      where: { id: input.walletId },
      data: { balance: { decrement: input.amount } }
    });
    await tx.wallet.update({
      where: { id: input.merchantWalletId },
      data: { balance: { increment: input.amount } }
    });

    // 5. Update spend_controls.spent_today (via trigger or application logic)
    await incrementSpentToday(tx, input.walletId, input.amount);

    return debitTx;
  }, { 
    isolationLevel: 'Serializable', // Prevents phantom reads on spent_today
    timeout: 5000 // 5s statement timeout
  });
}
```

### 7.2 Isolation Level
- **Serializable** for payment transactions (prevents phantom reads on spent_today)
- **Read Committed** for reads (wallet balance, transaction history)

### 7.3 Deadlock Prevention
- Always lock wallets in consistent order: `fromWalletId` < `toWalletId` (by UUID string compare)
- Transaction timeout: `statement_timeout = 5s`, `lock_timeout = 2s`

---

## 8. Infrastructure & Deployment

### 8.1 Pilot Environment

| Component | Specification |
|-----------|---------------|
| **Compute** | 2x t3.small (API), 1x t3.medium (DB) or equivalent |
| **Database** | PostgreSQL 16 on RDS/Cloud SQL; Multi-AZ; 20GB storage |
| **Redis** | Cache.t3.micro (rate limits, OTP, refresh token blacklist) |
| **Load Balancer** | ALB/Cloud Load Balancing; TLS termination |
| **DNS** | `api.campuspay.local` → ALB |
| **Secrets** | AWS Secrets Manager / GCP Secret Manager |
| **CI/CD** | GitHub Actions → Docker → ECS/Fargate or Cloud Run |

### 8.2 Environment Variables (`.env.example`)

```bash
# App
NODE_ENV=production
PORT=3000
API_PREFIX=/v1

# Database
DATABASE_URL=postgresql://user:pass@host:5432/campuspay?schema=public
DATABASE_POOL_SIZE=10

# Redis
REDIS_URL=redis://host:6379

# Auth
JWT_ACCESS_SECRET=rotate-me-32chars-min
JWT_REFRESH_SECRET=rotate-me-32chars-min
JWT_ACCESS_TTL=15m
JWT_REFRESH_TTL=7d
BCRYPT_COST=12

# OTP
OTP_TTL_SECONDS=300
OTP_RATE_LIMIT_PER_HOUR=3
OTP_PROVIDER=twilio|mock
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=+91xxxxxxxxxx

# Email
EMAIL_PROVIDER=sendgrid|mock
SENDGRID_API_KEY=
EMAIL_FROM=noreply@campuspay.local

# QR
QR_CDN_BASE_URL=https://cdn.campuspay.local

# Limits
MAX_DEPOSIT_PAISA=1000000
DEFAULT_DAILY_LIMIT_PAISA=15000
MAX_WALLET_BALANCE_PAISA=500000

# Observability
LOG_LEVEL=info
OTEL_EXPORTER_OTLP_ENDPOINT=

# Circuit Breakers
CB_SMS_FAILURE_THRESHOLD=5
CB_SMS_RESET_TIMEOUT=30000
CB_EMAIL_FAILURE_THRESHOLD=3
CB_EMAIL_RESET_TIMEOUT=60000
CB_QR_FAILURE_THRESHOLD=3
CB_QR_RESET_TIMEOUT=30000
```

### 8.3 Database Migrations
```bash
# Development
npx prisma migrate dev --name init

# Production (CI/CD)
npx prisma migrate deploy
```

---

## 9. Observability

### 9.1 Metrics (Prometheus)

| Metric | Type | Labels | SLO Target |
|--------|------|--------|------------|
| `http_requests_total` | Counter | method, route, status | — |
| `http_request_duration_seconds` | Histogram | method, route | p95 < 500ms (payment), < 300ms (deposit) |
| `payment_attempts_total` | Counter | status (success/insufficient/limit/frozen) | — |
| `wallet_balance_paise` | Gauge | wallet_id | — |
| `daily_spent_paise` | Gauge | wallet_id | — |
| `idempotency_conflicts_total` | Counter | — | 0 |
| `pin_verification_failures_total` | Counter | wallet_id | — |
| `deposit_amount_paise` | Histogram | source (parent/admin) | — |
| `circuit_breaker_state` | Gauge | provider (sms/email/qr), state (closed/open/half-open) | — |
| `provider_fallback_total` | Counter | provider (sms/email/qr) | 0 |

### 9.2 Structured Logs (Pino)

```json
{
  "level": 30,
  "time": 1702896600123,
  "request_id": "uuid",
  "user_id": "uuid",
  "wallet_id": "uuid",
  "merchant_id": "uuid",
  "amount_paise": 4500,
  "msg": "Payment completed",
  "transaction_id": "uuid",
  "duration_ms": 42
}
```
**Never log:** PIN, JWT, full phone, raw idempotency key

### 9.3 Alerting Rules (Pilot)

| Alert | Condition | Severity |
|-------|-----------|----------|
| `PaymentFailureRateHigh` | `rate(payment_attempts_total{status!="success"}[5m]) > 0.05` | Critical |
| `WalletNegativeBalance` | `wallet_balance_paise < 0` | Critical |
| `DatabaseConnectionPoolExhausted` | `pg_stat_activity count > 80% of max_connections` | Warning |
| `IdempotencyConflictSpike` | `rate(idempotency_conflicts_total[5m]) > 10` | Warning |

---

## 10. Testing Strategy

### 10.1 Unit Tests (Target: 80% coverage)

| Module | Key Test Cases |
|--------|----------------|
| `ledgerService` | Insufficient balance, daily limit exceeded, frozen wallet, concurrent payments, idempotency replay, negative/zero amount |
| `limitService` | spent_today calculation across midnight, blocked categories, limit updates mid-day |
| `pinService` | bcrypt hash/verify, timing attack resistance, lockout after 5 failures |
| `idempotencyMiddleware` | Same key/same payload → 200 idempotent; same key/diff payload → 409; key expiry |
| `rbacMiddleware` | All 7 routes × 4 roles = 28 permission assertions |

### 10.2 Integration Tests

| Scenario | Test |
|----------|------|
| **Happy Path Payment** | Student pays merchant → both balances update, transaction recorded |
| **Concurrent Payments** | 3 parallel payments from same wallet → only first succeeds if limit allows |
| **Freeze During Payment** | Freeze request races with payment → payment fails, wallet frozen |
| **Deposit + Payment Race** | Deposit and payment simultaneous → final balance correct |
| **Idempotency Retry** | Network timeout simulation → client retries with same key → no double charge |
| **Daily Limit Reset** | Payments at 23:59 and 00:01 → spent_today resets correctly |

### 10.3 Load Tests (k6)

```javascript
// payment-load-test.js
export const options = {
  stages: [
    { duration: '30s', target: 10 },   // Ramp to 10 RPS
    { duration: '1m', target: 10 },    // Sustain
    { duration: '30s', target: 20 },   // Spike to 20 RPS
    { duration: '30s', target: 0 }     // Ramp down
  ],
  thresholds: {
    'http_req_duration{name:pay}': ['p(95)<500'],
    'http_req_failed': ['rate<0.01'],
    'payment_success_rate': ['rate>0.99']
  }
};
```

---

## 11. Operational Runbooks

### 11.1 Common Operations

| Operation | Procedure |
|-----------|-----------|
| **Wallet Freeze (Admin)** | `POST /admin/wallets/{id}/freeze` with reason; verify `is_frozen=true` |
| **Wallet Unfreeze** | `POST /admin/wallets/{id}/unfreeze`; verify `is_frozen=false` |
| **Manual Refund** | `POST /admin/refund` with `transaction_id`, `amount`, `reason`; creates REFUND transaction |
| **Daily Limit Override** | Update `spend_controls.daily_limit` for wallet; takes effect immediately |
| **Merchant Deactivation** | `PATCH /admin/merchants/{id}` with `is_active=false` |
| **Settlement Export** | `GET /admin/settlement?from=...&to=...&format=csv` |
| **Daily Reconciliation** | Scheduled job (02:00 UTC): verify `SUM(credits) - SUM(debits) = balance` per wallet; alert on drift |
| **Stuck Transaction Recovery** | See Section 11.3 below |

### 11.2 Incident Response

| Incident | Detection | Mitigation |
|----------|-----------|------------|
| **Negative Balance** | Alert `WalletNegativeBalance` | 1. Freeze affected wallet<br>2. Audit transaction log for race condition<br>3. Manual correction via admin refund/deposit<br>4. Deploy fix (lock ordering, validation) |
| **Double Charge** | User complaint + idempotency conflict logs | 1. Verify via `idempotency_keys` table<br>2. Refund duplicate via admin<br>3. Check idempotency middleware logic |
| **OTP Delivery Failure** | `OTPProviderFailure` alert / user reports | 1. Switch to backup provider (config flag)<br>2. Check provider status page<br>3. Notify users via in-app banner |
| **Database Outage** | Health check failure / 5xx spike | 1. Failover to replica (RDS Multi-AZ)<br>2. Read-only mode for GET endpoints<br>3. Queue mutations in BullMQ for replay |

### 11.3 Stuck Transaction Recovery

| Scenario | Detection | Recovery Procedure |
|----------|-----------|-------------------|
| **Transaction PENDING > 5 min** | `payment_attempts_total{status="pending"}` gauge + scheduled query | 1. Check `idempotency_keys` for response<br>2. If response exists → return to client (idempotent replay)<br>3. If no response → check DB lock waiters (`pg_locks`)<br>4. If blocked → kill blocker, mark transaction FAILED, refund if debit occurred<br>5. Alert on-call if > 3 in 1 hour |
| **Balance drift detected** | Daily reconciliation job: `SUM(credits) - SUM(debits) != balance` | 1. Freeze affected wallet<br>2. Reconstruct from transaction log<br>3. Apply correction via admin deposit/refund<br>4. Root cause: missed lock, failed incrementSpentToday, or partial transaction |

---

## 12. Migration & Rollout Plan

### 12.1 Phase 1: Core Services (Week 1-2)
- [ ] Database schema + migrations
- [ ] Auth service (OTP, PIN, JWT)
- [ ] Wallet service (balance, deposit, freeze)
- [ ] Unit tests for ledger + limits

### 12.2 Phase 2: Payments & Merchant (Week 3)
- [ ] Scan & Pay endpoint with idempotency
- [ ] Merchant QR generation + confirmation API
- [ ] Integration tests for concurrent payments

### 12.3 Phase 3: Admin & Observability (Week 4)
- [ ] Admin onboarding APIs
- [ ] Settlement export
- [ ] Metrics, logs, alerts deployed

### 12.4 Phase 4: Pilot Validation (Week 5)
- [ ] Load test at 2× expected peak
- [ ] Security review (OWASP Top 10)
- [ ] Provider sign-off checklist (PRD Section 11.7)
- [ ] Go/No-Go decision (PRD Section 5.4)

---

## 13. Appendix

### 13.1 Money Math Utilities (Reference Implementation)

```typescript
// src/lib/money.ts

/** Convert rupees (string or number) to paise (bigint) */
export function toPaise(rupees: string | number): bigint {
  const str = String(rupees);
  const [whole = '0', fraction = ''] = str.split('.');
  const padded = (fraction + '00').slice(0, 2);
  return BigInt(whole) * 100n + BigInt(padded);
}

/** Convert paise to rupees string (e.g., "45.50") */
export function toRupees(paise: bigint): string {
  const sign = paise < 0 ? '-' : '';
  const abs = paise < 0 ? -paise : paise;
  const whole = abs / 100n;
  const fraction = abs % 100n;
  return `${sign}${whole}.${fraction.toString().padStart(2, '0')}`;
}

/** Add two paise values with overflow check */
export function addPaise(a: bigint, b: bigint): bigint {
  const result = a + b;
  if (result > MAX_PAISA) throw new Error('AMOUNT_OVERFLOW');
  return result;
}

/** Subtract with underflow check */
export function subtractPaise(a: bigint, b: bigint): bigint {
  if (a < b) throw new Error('INSUFFICIENT_BALANCE');
  return a - b;
}

const MAX_PAISA = 999999999999n; // ₹9,999,999,999.99
```

### 13.2 API Route Map

| Method | Path | Service | Auth | Idempotency |
|--------|------|---------|------|-------------|
| POST | `/auth/otp/request` | Auth | No | Yes |
| POST | `/auth/otp/verify` | Auth | No | No |
| POST | `/auth/pin/verify` | Auth | JWT | No |
| POST | `/auth/refresh` | Auth | No (refresh token) | No |
| GET | `/wallets/{id}` | Wallet | JWT | No |
| POST | `/wallets/{id}/deposit` | Wallet | JWT (PARENT/ADMIN) | Yes |
| POST | `/wallets/{id}/pay` | Wallet | JWT (STUDENT) | Yes |
| POST | `/wallets/{id}/freeze` | Wallet | JWT (PARENT/STUDENT/ADMIN) | No |
| POST | `/wallets/{id}/unfreeze` | Wallet | JWT (PARENT/ADMIN) | No |
| GET | `/wallets/{id}/transactions` | Wallet | JWT | No |
| GET | `/merchants/{id}/qr` | Merchant | JWT (MERCHANT/ADMIN) | No |
| GET | `/merchants/{id}/sales` | Merchant | JWT (MERCHANT/ADMIN) | No |
| GET | `/merchants/{id}/transactions` | Merchant | JWT (MERCHANT/ADMIN) | No |
| POST | `/admin/users` | Admin | JWT (ADMIN) | No |
| POST | `/admin/merchants` | Admin | JWT (ADMIN) | No |
| POST | `/admin/cash-in` | Admin | JWT (ADMIN) | Yes |
| GET | `/admin/settlement` | Admin | JWT (ADMIN) | No |

---

**End of TRD**

*This document is a living artifact. Update with each sprint retrospective. Version increments follow semantic versioning: MAJOR for breaking API changes, MINOR for new endpoints/features, PATCH for bug fixes.*