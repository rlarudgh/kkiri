import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';
import { LOGGER, PinoNestLogger } from './shared/infrastructure/logger';

async function main() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    bodyParser: false,
  });
  app.useBodyParser('json', { limit: '100kb' });
  app.useLogger(new PinoNestLogger(app.get(LOGGER)));
  const env = configureApp(app);
  await app.listen(env.PORT);
}

void main();
