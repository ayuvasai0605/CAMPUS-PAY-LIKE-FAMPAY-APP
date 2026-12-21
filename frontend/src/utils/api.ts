const apiBase = 'http://localhost:3000/api/v1'

export interface ApiError {
  error: string
  message: string
}

export async function apiFetch(
  input: RequestInfo,
  init?: RequestInit
): Promise<Response> {
  const token = localStorage.getItem('campuspay-token')
  const headers = new Headers(init?.headers)
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }
  return fetch(input, { ...init, headers })
}

export async function json<Response>(
  input: RequestInfo,
  init?: RequestInit
): Promise<Response> {
  const res = await apiFetch(input, init)
  if (!res.ok) {
    const errData: ApiError = await res.json()
    throw new Error(errData.message || `HTTP ${res.status}`)
  }
  return res.json()
}

// Auth endpoints
export async function sendOtp(phone: string) {
  return json(`${apiBase}/auth/send-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone }),
  })
}

export async function verifyOtp(phone: string, code: string) {
  return json(`${apiBase}/auth/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, code }),
  })
}

// Wallet endpoints (Student)
export async function getStudentWallet() {
  return json(`${apiBase}/wallet/me`)
}

export async function studentPay(params: {
  merchantQrCodeId: string
  amount: string
  idempotencyKey: string
  pinToken: string
}) {
  return json(`${apiBase}/wallet/me/pay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  })
}

// Wallet endpoints (Parent)
export async function getParentWallet(studentId: string) {
  return json(`${apiBase}/wallet/${studentId}`, {
    headers: { Authorization: `Bearer ${localStorage.getItem('campuspay-token') || ''}` },
  })
}

export async function parentDeposit(params: {
  amount: string
  idempotencyKey: string
  note?: string
}) {
  return json(`${apiBase}/wallet/${params.idempotencyKey.split('_')[0] || 'student'}/deposit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  })
}

// Merchant endpoints
export async function getMerchantSales() {
  return json(`${apiBase}/merchant/me/sales`)
}

export async function getMerchantQr() {
  return json(`${apiBase}/merchant/me/qr`)
}

// Admin endpoints
export async function adminCreateStudent(params: any) {
  return json(`${apiBase}/admin/students`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  })
}

export async function adminCreateMerchant(params: any) {
  return json(`${apiBase}/admin/merchants`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  })
}