// src/lib/money.ts

/** Convert rupees (string or number) to paise (bigint) */
export function toPaise(rupees: string | number): bigint {
  const str = String(rupees)
  const [whole = '0', fraction = ''] = str.split('.')
  const padded = (fraction + '00').slice(0, 2)
  return BigInt(whole) * 100n + BigInt(padded)
}

/** Convert paise to rupees string (e.g., "45.50") */
export function toRupees(paise: bigint): string {
  const sign = paise < 0 ? '-' : ''
  const abs = paise < 0 ? -paise : paise
  const whole = abs / 100n
  const fraction = abs % 100n
  return `${sign}${whole}.${fraction.toString().padStart(2, '0')}`
}

/** Add two paise values with overflow check */
export function addPaise(a: bigint, b: bigint): bigint {
  const result = a + b
  if (result > 999999999999n) throw new Error('AMOUNT_OVERFLOW')
  return result
}

/** Subtract with underflow check */
export function subtractPaise(a: bigint, b: bigint): bigint {
  if (a < b) throw new Error('INSUFFICIENT_BALANCE')
  return a - b
}

const MAX_PAISA = 999999999999n // ₹9,999,999,999.99