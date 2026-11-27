import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['./tests/globalSetup.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 120_000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/mmotakas_test?schema=public',
      JWT_ACCESS_SECRET: 'test-access-secret-test-access-secret-test-access-secret-0001',
      JWT_REFRESH_SECRET: 'test-refresh-secret-test-refresh-secret-test-refresh-secret-01',
      PUBLIC_URL: 'http://localhost:4000',
      UPLOAD_DIR: './tests/.uploads',
      CAPTCHA_PROVIDER: 'none',
      PUSH_ENABLED: 'false',
      REDIS_URL: '',
    },
  },
});
