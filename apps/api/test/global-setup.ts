import { execSync } from 'node:child_process';
import { Redis } from 'ioredis';
import { TEST_ENV } from './test-env';

/** Brings the test database to the latest migration and empties the test Redis DB once per run. */
export default async function setup(): Promise<void> {
  execSync('pnpm prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: TEST_ENV.DATABASE_URL },
    stdio: 'pipe',
  });
  const redis = new Redis(TEST_ENV.REDIS_URL!);
  await redis.flushdb();
  await redis.quit();
}
