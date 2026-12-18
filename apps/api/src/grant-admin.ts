import 'reflect-metadata';
import { Logger, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { IdentityModule, UserModeration } from './modules/identity';
import { InfrastructureModule } from './shared/infrastructure/infrastructure.module';

/**
 * Grants or revokes the admin role: `pnpm --filter @kkiri/api admin:grant <username> [--revoke]`.
 * The user must have logged in once. Revoking takes effect on their next admin request.
 */
@Module({ imports: [InfrastructureModule, IdentityModule] })
class GrantAdminModule {}

async function main() {
  const log = new Logger('admin:grant');
  const args = process.argv.slice(2);
  const username = args.find((a) => !a.startsWith('--'));
  if (!username) {
    log.error('Usage: admin:grant <username> [--revoke]');
    process.exitCode = 1;
    return;
  }
  const role = args.includes('--revoke') ? 'user' : 'admin';
  const app = await NestFactory.createApplicationContext(GrantAdminModule, { logger: ['error'] });
  try {
    const found = await app.get(UserModeration).setRole(username, role);
    if (!found) {
      log.error(`No user "${username}". They need to log in once first.`);
      process.exitCode = 1;
    } else {
      // Nest's logger is limited to errors here to hide bootstrap noise, so print directly.
      process.stdout.write(`${username} is now ${role}.\n`);
    }
  } finally {
    await app.close();
  }
}

void main();
