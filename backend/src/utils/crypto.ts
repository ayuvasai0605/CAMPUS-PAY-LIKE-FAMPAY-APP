// src/utils/crypto.ts
import { hash, compare } from 'bcryptjs';

export const SALT_ROUNDS = 10;

export async function hashPassword(plain: string): Promise<string> {
  return hash(plain, SALT_ROUNDS);
}

export async function comparePassword(plain: string, hashed: string): Promise<boolean> {
  return compare(plain, hashed);
}
