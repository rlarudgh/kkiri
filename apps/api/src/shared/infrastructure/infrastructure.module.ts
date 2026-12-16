import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { HealthCheck } from '../application/health-check';
import { IdempotencyStore, RateLimiter } from '../application/request-guards';
import { UnitOfWork } from '../application/unit-of-work';
import { CLOCK, type Clock } from '../domain/clock';
import { ENV, loadEnv, type Env } from '../config/env';
import { DependencyHealthCheck } from './dependency-health-check';
import { createLogger, LOGGER } from './logger';
import { PrismaService } from './prisma.service';
import { PrismaDb, PrismaUnitOfWork } from './prisma-unit-of-work';
import { QUEUES } from './queues';
import { RedisIdempotencyStore, RedisRateLimiter } from './redis-request-guards';
import { RedisService } from './redis.service';

const systemClock: Clock = { now: () => new Date() };

/** Process-wide infrastructure: env, clock, logger, Postgres, Redis, transactions, queues. */
@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({
        connection: { url: env.REDIS_URL },
        prefix: env.NODE_ENV === 'test' ? 'kkiri-test' : 'kkiri',
      }),
    }),
    BullModule.registerQueue(
      { name: QUEUES.revalidate },
      { name: QUEUES.recurrence },
      { name: QUEUES.cleanup },
    ),
  ],
  providers: [
    { provide: ENV, useFactory: loadEnv },
    { provide: CLOCK, useValue: systemClock },
    {
      provide: LOGGER,
      inject: [ENV],
      useFactory: (env: Env) =>
        createLogger(
          env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
          env.NODE_ENV === 'development',
        ),
    },
    PrismaService,
    RedisService,
    PrismaDb,
    { provide: UnitOfWork, useClass: PrismaUnitOfWork },
    { provide: HealthCheck, useClass: DependencyHealthCheck },
    { provide: RateLimiter, useClass: RedisRateLimiter },
    { provide: IdempotencyStore, useClass: RedisIdempotencyStore },
  ],
  exports: [
    ENV,
    CLOCK,
    LOGGER,
    PrismaService,
    RedisService,
    PrismaDb,
    UnitOfWork,
    HealthCheck,
    RateLimiter,
    IdempotencyStore,
    BullModule,
  ],
})
export class InfrastructureModule {}
