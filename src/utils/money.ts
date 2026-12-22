// src/utils/money.ts
import { config } from '../config/index';

export const PAISE_PER_RUPEE = 100n;

/** Convert a rupee amount (string) to paise (bigint). */
export function rupeesToPaise(amount: string): bigint {
  const match = amount.match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) throw new Error('INVALID_AMOUNT');
  const rupees = BigInt(match[1]);
  const paise = match[2] ? BigInt(match[2].padEnd(2, '0')) : 0n;
  return rupees * PAISE_PER_RUPEE + paise;
}

/** Convert paise (bigint) to rupees string with 2 decimal places. */
export function paiseToRupees(paise: bigint): string {
  const sign = paise < 0n ? '-' : '';
  const abs = paise < 0n ? -paise : paise;
  const rupees = abs / PAISE_PER_RUPEE;
  const remainder = abs % PAISE_PER_RUPEE;
  const paiseStr = remainder.toString().padStart(2, '0');
  return `${sign}${rupees}.${paiseStr}`;
}

/** Format paise as a plain integer string (for API responses). */
export function paiseToString(paise: bigint): string {
  return paise.toString();
}
