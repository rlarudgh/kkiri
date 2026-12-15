import { Global, Module } from '@nestjs/common';
import { ENV, loadEnv, type Env } from '../config/env';
import { CLOCK, systemClock } from './clock';
import { createLogger, LOGGER } from './logger';
import { PrismaService } from './prisma.service';
import { RedisService } from './redis';

/** Process-wide infrastructure: env, clock, logger, Postgres, Redis. */
@Global()
@Module({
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
  ],
  exports: [ENV, CLOCK, LOGGER, PrismaService, RedisService],
})
export class InfraModule {}
