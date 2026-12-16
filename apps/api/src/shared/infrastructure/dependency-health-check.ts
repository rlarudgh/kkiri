import { Injectable } from '@nestjs/common';
import { HealthCheck } from '../application/health-check';
import { PrismaService } from './prisma.service';
import { RedisService } from './redis.service';

/** Ready when Postgres and Redis both answer. */
@Injectable()
export class DependencyHealthCheck extends HealthCheck {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {
    super();
  }

  async ready(): Promise<boolean> {
    try {
      await Promise.all([this.prisma.$queryRaw`SELECT 1`, this.redis.ping()]);
      return true;
    } catch {
      return false;
    }
  }
}
