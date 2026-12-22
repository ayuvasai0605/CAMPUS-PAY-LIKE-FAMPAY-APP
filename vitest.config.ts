import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['./tests/setup.ts'],
    // Tests clear all tables, so run files one at a time and use a separate test database.
    fileParallelism: false,
    testTimeout: 30000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ??
        'postgresql://campuspay:password@localhost:5432/campuspay_test?schema=public',
      JWT_SECRET: process.env.JWT_SECRET ?? 'test-secret-key-at-least-32-characters-long'
    }
  }
});
