# CampusPay (School & College Wallet) | Product Requirements Document

**Version 1.1 · Refined · Aligned with CLAUDE.md invariants**  
**Decision this pilot supports:** Can students pay safely on campus using a pre-loaded wallet without carrying cash or linking a bank account?

---

## 1. Problem and Objective

School and college students have short break times and often carry loose cash for canteens, stationery shops, and college fests. Loose cash leads to slow queues and lost money. Most students (especially minors) do not have personal bank accounts, and parents hesitate to link their primary bank accounts directly to student devices.

**Goal:** Enable fast, cashless campus payments through a FamPay-style pre-loaded wallet with parent-controlled spending limits, **without requiring any bank account linking.**

**Primary users:** Students paying on campus. **Operational users:** Parents/guardians who deposit pocket money and set limits, campus merchants (canteen/stationery staff), and a campus admin who manages cash-in deposits and frozen wallets.

---

## 2. Frozen Scope (Pilot In-Scope)

### In Scope (Pilot v1.0)
- One campus pilot (one canteen and one stationery counter)
- Student wallet view with digital ID/QR
- Parent deposit and spend-limit view
- Simple merchant payment confirmation view
- Manual/simulated wallet deposits (parent deposit link or campus cash-in counter)
- Instant freeze/unfreeze
- Daily spending limits
- Transaction history for student and parent

### Out of Scope (Explicitly — Pilot Frozen)
- Bank account linking
- Debit/credit card storage
- ATM cash-outs
- Loans/BNPL
- Mutual funds, stock trading
- External P2P bank transfers
- Physical card printing
- AI-based spending predictions
- Live real-money bank escrow integration (not authorized during pilot stage)

---

## 3. User Roles & What They Do

### 3.1 Student
- Opens CampusPay on a phone (or presents printed student QR)
- Checks available balance and remaining daily limit
- Scans the merchant's QR code
- Enters 4-digit PIN to complete payment
- Views transaction history and rewards
- Can see digital ID

### 3.2 Parent / Guardian
- Loads pocket money into the student's wallet using a one-time deposit option (or cash-in at the campus counter)
- Sets a daily spending limit
- Views a simple summary of where money was spent
- Can freeze the wallet immediately if a phone or ID is lost
- Can unfreeze wallet when found
- Views transaction history

### 3.3 Campus Merchant
- Displays a static stall QR code
- Receives instant visual/audio payment confirmation with student's name and amount paid
- Checks daily total sales at closing
- Views transaction filtering by type/date

### 3.4 Campus Admin
- Onboards students (verify role, create user + wallet)
- Onboards merchants (assign category, upload QR code)
- Processes cash-in deposits at campus counter
- Freezes lost accounts
- Exports settlement reports (CSV/Excel)

---

## 4. Requirements & Acceptance Criteria

| ID | Requirement | Pass Condition |
|----|-------------|----------------|
| **FR-01** | Student wallet is created using Student ID/Roll Number and phone OTP (or parent phone OTP) with zero bank account details. | Onboarding completes in under 2 minutes with no prompt for bank account number, IFSC, or debit card. |
| **FR-02** | Parents or campus admins can deposit funds into a student wallet without storing banking credentials. | A completed deposit immediately increases the wallet balance and records a credit entry with a timestamp and receipt for both student and parent. |
| **FR-03** | Students can scan a merchant QR and pay directly from their wallet balance after entering a 4-digit PIN. | An approved payment atomically debits the student wallet and credits the merchant wallet. Concurrent taps or retries with the same request do not double-charge. |
| **FR-04** | Server-side balance and daily spend limit checks execute before every payment. | If `amount > balance` OR `spent_today + amount > daily_limit`, the payment is blocked with a clear reason (`Insufficient balance` or `Daily limit reached`) and balances remain unchanged. |
| **FR-05** | Parent, student, or campus admin can instantly freeze or unfreeze a wallet. | While a wallet is frozen, all payment attempts fail immediately until unfrozen. Deposit history remains visible. |
| **FR-06** | Merchant view confirms successful payments clearly and handles failed/network-delayed requests safely. | Failed saves or dropped connections show `Pending` or `Failed` and never display a false `Paid` confirmation. |
| **FR-07** | All 4-digit PINs and passwords are hashed at rest (never stored in plaintext). | Penetration test confirms PIN hashes; no plaintext PINs found in database or logs. |
| **FR-08** | Every payment endpoint accepts an `idempotency_key` so retries on slow campus Wi-Fi never double-charge a student. | Sending the same `idempotency_key` twice results in success on first attempt and idempotent/safe response on second (no double-charge). |
| **FR-09** | Role-based access control protects all routes. | Only `PARENT` or `ADMIN` can freeze/deposit; only `MERCHANT` can view stall sales; only `STUDENT` can view own balance/history. |
| **FR-10** | Wallet balance is stored as integer paise (smallest unit) or strict `DECIMAL(12,2)` — never floating-point arithmetic. | All money math in tests uses integer paise; no floating-point comparison bugs. |

---

## 10. QA Recommendations (From Code Review)

The following recommendations emerged from QA review of the acceptance criteria. They are guidance for implementation and test design — not mandatory scope additions, but strongly encouraged for robust pilot validation.

### 10.1 Timing & Threshold Conventions
- **FR-01:** Target onboarding ≤90s across 5 consecutive attempts; 0 bank account prompts.
- **FR-02:** Deposit confirmation returns ≤2s after payment gateway success; wallet balance reflects updated amount ≤500ms after server response; receipts queued for both student and parent within 5min.
- **FR-05:** Freeze takes effect ≤200ms: all subsequent payment attempts fail immediately. Unfreeze takes effect ≤1s: payments resume immediately.
- **FR-06:** Network-drop scenario: merchant view shows `Pending` until server confirmation arrives (≤5s window before showing `Failed`).

### 10.2 Concurrent & Edge-Case Scenarios
- **FR-03 (idempotency):** Explicitly test:
  - Same `idempotency_key` tapped twice within 5s → second is idempotent (no double-charge).
  - Two different `idempotency_keys` tapped within 5s → both succeed if funds available, or both blocked with clear reason.
  - Network timeout on first tap, retry with same key → no double-charge; second attempt succeeds or shows appropriate error.
- **FR-03 (concurrent taps):** Simulate 3+ rapid taps at break-second intervals; ensure ledger state is consistent and no wallet goes negative.
- **FR-04 (race conditions):** Payment initiated while another payment for same wallet is in-flight → final balance reflects exactly one successful debit.

### 10.3 Failure & Recovery Paths
- **FR-02 (deposit failure):** What if payment gateway returns 200 but bank transfer settles later? → System must handle partial/pending settlement without corrupting wallet balance.
- **FR-06 (partial failure):** What if wallet debit succeeds but merchant credit fails? → System must roll back wallet debit or initiate automatic refund; merchant view never shows `Paid` until credit is confirmed.
- **FR-05 (freeze during transaction):** What if a payment is in progress when wallet is frozen? → Payment must fail with appropriate error; partial changes rolled back within transaction.

### 10.4 Route-Level RBAC Verification (FR-09)
Test every exposed endpoint, not just high-level role categories:
- `POST /wallets/{id}/freeze` → 403 for STUDENT/MERCHANT, 200 for PARENT/ADMIN
- `POST /wallets/{id}/deposit` → 403 for STUDENT/MERCHANT, 200 for PARENT/ADMIN
- `GET /merchants/{id}/sales` → 403 for STUDENT/PARENT, 200 for ADMIN/MERCHANT
- `GET /wallets/{id}/balance` → 403 for MERCHANT when not owner, 200 for STUDENT owning wallet
- `POST /payments` → 403 for unauthenticated requests; 403 for STUDENT trying to deposit; 403 for MERCHANT trying to freeze
- `DELETE /wallets/{id}` → 403 for STUDENT, 200 for ADMIN

### 10.5 NFR Test Matrix (Suggested)
| Criterion | Load Level | Pass Condition |
|-----------|-----------|----------------|
| Payment endpoint latency | 10 RPS concurrent | ≤500ms 95th percentile |
| Deposit endpoint latency | 5 RPS concurrent | ≤300ms 95th percentile |
| Idempotency under load | 20 RPS with key repeats | 100% no double-charge |
| Frozen wallet rejection | Spike to 15 RPS then freeze | 100% of payments blocked within 200ms |
| RBAC enforcement | Authz fuzzing | 0 false positives/negatives across all routes |

### 10.6 Security Test Checklist (FR-07)
- Database scan: no plaintext 4-digit PINs in any table.
- Log audit: no PINs, balances, or transaction amounts in plaintext.
- API response: ensure error messages do not leak PIN hashes or internal DB details.
- Environment: `.env` files, API keys, secrets never committed; `.env.example` has placeholder values only.

### 10.7 Data Integrity Edge Cases (FR-10)
- All monetary calculations use integer paise; verify no float-to-int coercion anywhere in code.
- Rounding edge case: `total_spent_today` accumulation over many small payments → verify no drift >0.01 unit.
- Negative amount attempt → server rejects with `INVALID_AMOUNT` before any ledger operation.
- Zero-amount payment → server rejects with `ZERO_AMOUNT`; no ledger entry created.

---

*These recommendations are living guidance — update as pilot experience reveals new edge cases. Mark as `reviewed` in sprint retrospective when addressed.*

---

## 11. Provider Acceptance Criteria (External Integrations)

External services and third-party providers must meet the following criteria for CampusPay pilot integration. All items are pilot-frozen scope — no new providers may be added without sign-off.

### 11.1 SMS/OTP Provider (for phone + OTP login)
- **Availability:** ≥99.5% uptime during pilot hours (lunch breaks + adjacent periods)
- **Latency:** OTP delivery ≤10s; verification API response ≤500ms
- **Content:** OTP code is 6 digits; message includes campus name and "CampusPay verification" — no ambiguous language
- **Cost:** ≤$0.05 per OTP message (pilot-scale pricing); bulk pricing available for expansion
- **Data handling:** OTP numbers not stored longer than 24h; no persistent logging of full OTP codes
- **Test pass condition:** 100 OTP delivery attempts across pilot devices → ≥95 successful deliveries; verification API rejects invalid/expired codes with clear error

### 11.2 Payment Gateway / SMS-to-Wallet (if applicable)
- **Idempotency:** Gateway must honor `idempotency_key` parameter — duplicate requests return same result without double-debit
- **Settlement:** Funds settled to campus merchant account within 24h of approved payment
- **Reversal:** Failed payments automatically reversed within 48h; manual reversal endpoint available for admin
- **Test pass condition:** Same `idempotency_key` sent twice → first request succeeds, second returns `200 OK` with `previously_processed: true` and no second debit

### 11.3 Email Provider (receipts, notifications)
- **Delivery:** ≥95% email delivery rate to major providers (Gmail, Outlook, Yahoo)
- **Latency:** Receipt email sent within 60s of successful transaction
- **Content:** Includes transaction amount, timestamp, student name (or masked ID), merchant name, and a "View in CampusPay" link
- **Unsubscribe:** Every marketing/communication email includes unsubscribe link; one-click opt-out
- **Test pass condition:** 20 successful transactions → ≥19 receipt emails delivered within 5min; spam folder false-positives ≤1

### 11.4 QR Code Generator / Static QR Service
- **Availability:** ≥99.9% uptime; QR codes must be generated before pilot start and remain immutable
- **Resolution:** Minimum 300dpi for printed displays; scannable from 15cm to 50cm distance
- **Test pass condition:** All 50 student devices scan merchant QR on first attempt; no "invalid QR" errors during pilot

### 11.5 Analytics / Reporting Provider (optional, post-MVP)
- **Data residency:** All aggregated analytics data stored in region-compliant location (India/state jurisdiction)
- **PII handling:** No raw student names, phone numbers, or transaction details in provider systems without encryption at rest
- **Retention:** Raw transaction data retained ≤90 days; aggregated metrics retained ≤365 days
- **Export:** Admin can export CSV/Excel reports of all settlement data on demand
- **Test pass condition:** Admin exports settlement report → matches transaction table within 0.01% variance; no unredacted PII in exported files

### 11.6 Infrastructure Requirements (General)
| Requirement | Pass Condition |
|-------------|----------------|
| **HTTPS everywhere** | All external API integrations use TLS 1.2+; no HTTP endpoints in production |
| **Secret management** | API keys, tokens, certificates never committed to repo; loaded from `.env` at runtime only |
| **Idempotency headers** | Any external API accepting `idempotency_key` must respect RFC 7235/idempotency semantics |
| **Error reporting** | External API errors returned with meaningful codes (not generic 500/400); error messages do not leak internal system details |
| **Rate limiting** | External APIs must have documented rate limits; CampusPay must implement client-side retry-with-backoff |

### 11.7 Provider Sign-Off Checklist (Before Pilot Launch)
- [ ] SMS/OTP provider tested with pilot device fleet (≥95% delivery rate)
- [ ] Payment gateway idempotency verified (same key → no double-debit)
- [ ] Email receipts tested (delivery rate, content, unsubscribe flow)
- [ ] Merchant QR codes validated (scannability, immutability)
- [ ] All API keys loaded from `.env` (not in source code)
- [ ] TLS verification enabled for all external connections
- [ ] Rate limit buffers calculated (pilot traffic × 2 safety margin)
- [ ] Provider SLA documented and agreed (uptime, latency, support SRT)

*Any provider failing its test pass condition must be resolved or replaced before pilot sign-off (Section 5.4). Post-pilot, providers may be evaluated for expansion compatibility in Section 9.*

---

---

## 5. Pilot Plan & Readiness

### 5.1 Review the PRD
Walk through normal payment, insufficient balance, daily limit exceeded, frozen wallet, and slow-network scenarios with the team. Confirm the operating decisions below before starting development.

### 5.2 Establish a Baseline
During a few lunch breaks, time average cash checkout queues at the canteen and stationery counters. Note how students currently carry money and how parents prefer to send allowances.

### 5.3 Validate the Pilot
Run the wallet with a small test group of students, parents, and two campus counters using test credits. Verify that balance updates, daily limit blocks, and instant freeze work reliably during peak break traffic.

### 5.4 Make the Decision
The campus pilot owner reviews transaction success rate, checkout speed, parent trust, and merchant feedback. Proceed only if agreed accuracy and usability targets are met; otherwise simplify the flow before expansion.

**Before sign-off:** Confirm pilot campus counters and break hours; assign the campus admin for cash-in/freezes; agree on the default daily spending cap, maximum wallet balance for minors, PIN reset rules, and checkout-speed targets. These are operating settings, not additions to the frozen scope.

---

## 6. Technical Requirements & Invariants (From CLAUDE.md)

### 6.1 Non-Negotiable Rules

1. **Atomic Double-Entry Ledger** — Every deposit and payment runs inside a database transaction (`BEGIN ... COMMIT`). Wallet balance must never go negative.

2. **Server-Side Limit Enforcement** — Before any debit, server must verify all of:
   - `wallet.is_frozen === false`
   - `wallet.balance >= amount`
   - `today_spent + amount <= spend_limit.daily_limit`
   - Merchant category is allowed by parent controls (if configured)

3. **Idempotency** — Every payment endpoint accepts `idempotency_key` (unique) so retries on slow campus Wi-Fi never double-charge a student.

4. **RBAC** — All routes protected by role (e.g., only `PARENT` or `ADMIN` can freeze/deposit; only `MERCHANT` can view stall sales).

5. **Security** — Hash all 4-digit PINs and passwords. Never commit `.env` files, API keys, or secrets.

### 6.2 Database Schema (Core Tables)

| Table | Key Columns |
|-------|-------------|
| **users** | `id`, `name`, `phone`, `role` (`STUDENT` \| `PARENT` \| `MERCHANT` \| `ADMIN`), `student_roll_no`, `pin_hash`, `parent_id`, `created_at` |
| **wallets** | `id`, `user_id`, `balance` (integer paise or `DECIMAL(12,2)`), `is_frozen`, `daily_limit`, `updated_at` |
| **merchants** | `id`, `user_id`, `shop_name`, `category` (`CANTEEN` \| `STATIONERY` \| `FEST` \| `MESS`), `qr_code_id`, `is_active` |
| **transactions** | `id`, `idempotency_key` (unique), `from_wallet_id`, `to_wallet_id`, `amount`, `type` (`DEPOSIT` \| `PAYMENT` \| `SPLIT` \| `REFUND`), `status` (`PENDING` \| `SUCCESS` \| `FAILED`), `note`, `created_at` |
| **spend_controls** | `wallet_id`, `daily_limit`, `blocked_categories`, `updated_by` |

### 6.3 Folder Structure

```
/
├── PRD.md
├── CLAUDE.md
├── .env.example
├── src/
│   ├── config/          # DB connection, env loader
│   ├── models/          # Schema / ORM definitions
│   ├── middleware/      # Auth (JWT), RBAC, error handler
│   ├── routes/          # auth, wallet, payments, parent, merchant, admin
│   ├── services/        # ledgerService, limitService, qrService
│   └── app.ts           # Entry point
└── tests/               # Unit & integration tests for ledger & limits
```

### 6.4 MVP Build Order

1. Initialize project, dependencies, and `.env.example`
2. Implement database schema & seed script (sample student, parent, canteen merchant, admin)
3. Build Auth endpoints (Phone + OTP mock login, 4-digit PIN verification, JWT)
4. Build Wallet Deposit endpoint (Parent one-time deposit / Admin cash-in)
5. Build `ledgerService` + Scan & Pay endpoint (with atomic balance check, daily limit check, freeze check, and idempotency)
6. Build Frontend dashboards: Student Home (Digital ID + Balance + Scan & Pay), Parent Control Panel, Merchant Sales View
7. Write automated tests covering: insufficient balance, exceeding daily limit, frozen wallet block, and duplicate idempotency key

### 6.5 Coding Conventions

- Use integer paise (or strict `DECIMAL`) for all money math — never floating-point arithmetic
- Return clear, structured JSON errors (e.g., `{ "error": "DAILY_LIMIT_EXCEEDED", "message": "..." }`)
- Keep functions small, well-typed, and tested
- Hash all 4-digit PINs and passwords using bcrypt or equivalent

---

## 7. Out of Scope (Pilot Frozen — Explicit)

- No bank account linking
- No debit card storage
- No ATM cash-out flows
- No external P2P transfers (closed-loop only within campus ecosystem)
- No loans, BNPL, mutual funds, stock trading
- No AI-based spending predictions
- No live real-money bank escrow integration

---

## 8. Success Metrics (MVP)

- Successful parent deposits without ledger errors (target: 100%)
- Payment fails gracefully when wallet frozen/insufficient balance (target: 100% correct rejection)
- Idempotency key prevents double-charge on retry (target: 100% idempotent)
- All role-based routes correctly restricted (target: 100% RBAC compliance)
- No floating-point money math bugs in tests
- Checkout speed under target threshold during peak break traffic

---

## 9. Future Considerations (Post-MVP)

- Rewards/loyalty points for students
- Multi-campus support
- Parent-to-parent transfers (still wallet-only)
- Analytics dashboard for admin
- Integration with school management systems
- Scheduled allowance deposits (weekly/monthly)
- Transaction categorization & spending insights