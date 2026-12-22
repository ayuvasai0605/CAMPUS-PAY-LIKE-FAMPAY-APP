// src/utils/idempotency.ts
import { prisma } from '../config/database';

/**
 * Advisory lock helpers for idempotency key serialization.
 *
 * Uses PostgreSQL session-level advisory locks (pg_advisory_lock /
 * pg_advisory_unlock) so the lock persists across the transaction boundary.
 * Acquired outside the Prisma transaction to serialize retries on the same
 * idempotency key, then released in a finally block.
 */

export class AdvisoryLock {
  /** Derive two stable int32s from the idempotency key for pg_advisory_lock(int, int). */
  private static hashKey(key: string): [number, number] {
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
      const char = key.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash = hash | 0; // Convert to signed 32-bit integer
    }
    const a = Math.abs(hash) % 0x7fffffff;
    const b = (a * 2654435761) % 0x7fffffff; // second disjoint int
    return [a, b];
  }

  static async acquire(key: string): Promise<void> {
    const [a, b] = this.hashKey(key);
    await prisma.$queryRawUnsafe(
      'SELECT 1::int AS locked FROM (SELECT pg_advisory_lock($1::int, $2::int)) AS l',
      a,
      b
    );
  }

  static async release(key: string): Promise<void> {
    const [a, b] = this.hashKey(key);
    await prisma.$queryRawUnsafe(
      'SELECT 1::int AS unlocked FROM (SELECT pg_advisory_unlock($1::int, $2::int)) AS l',
      a,
      b
    );
  }
}
