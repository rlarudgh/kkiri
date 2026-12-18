import 'dotenv/config';

/** Environment for integration tests: separate Postgres database and Redis DB index. */
export const TEST_ENV: Record<string, string> = {
  NODE_ENV: 'test',
  DATABASE_URL:
    process.env.TEST_DATABASE_URL ?? 'postgresql://kkiri:kkiri@localhost:5432/kkiri_test',
  REDIS_URL: process.env.TEST_REDIS_URL ?? 'redis://localhost:6379/15',
  WEB_ORIGIN: 'http://web.test',
  API_PUBLIC_URL: 'http://api.test',
  ADMIN_ORIGIN: 'http://admin.test',
  COOKIE_DOMAIN: '',
  GITHUB_CLIENT_ID: 'test-client',
  GITHUB_CLIENT_SECRET: 'test-secret',
  QR_SECRET: 'test-qr-secret-0123456789abcdef0123',
  REVALIDATE_SECRET: 'test-revalidate-secret-0123456789abc',
  DEV_LOGIN: 'true',
  LOG_LEVEL: 'silent',
};
