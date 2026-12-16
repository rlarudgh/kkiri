import type { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import type { Express } from 'express';
import helmet from 'helmet';
import { ENV, type Env } from './shared/config/env';
import { RedisIoAdapter } from './shared/infrastructure/redis-io.adapter';

/** Shared HTTP/socket setup for main.ts and integration tests. */
export function configureApp(app: INestApplication): Env {
  const env = app.get<Env>(ENV);
  const express = app.getHttpAdapter().getInstance() as Express;
  express.set('trust proxy', 1);
  express.disable('x-powered-by');
  app.setGlobalPrefix('v1', { exclude: ['health/live', 'health/ready'] });
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({ origin: [env.WEB_ORIGIN], credentials: true });
  app.useWebSocketAdapter(new RedisIoAdapter(app, env.REDIS_URL, env.WEB_ORIGIN));
  app.enableShutdownHooks();
  return env;
}
