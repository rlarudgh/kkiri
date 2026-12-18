import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { CLOCK, type Clock } from '../src/shared/domain/clock';
import { PrismaService } from '../src/shared/infrastructure/prisma.service';
import { RedisService } from '../src/shared/infrastructure/redis.service';

/** Controllable clock for check-in windows and streaks. */
export class FakeClock implements Clock {
  constructor(private current = new Date('2026-12-15T11:00:00.000Z')) {}
  now(): Date {
    return new Date(this.current);
  }
  set(iso: string | Date): void {
    this.current = new Date(iso);
  }
  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

const TABLES = [
  'AiUsage',
  'UserAiCredential',
  'PushToken',
  'UserStreak',
  'DailyActivity',
  'Retro',
  'Goal',
  'CheckIn',
  'StudySession',
  'Recurrence',
  'Invite',
  'Membership',
  'StudySlugHistory',
  'Study',
  'User',
];

export interface TestApp {
  app: INestApplication;
  http: () => ReturnType<typeof request>;
  prisma: PrismaService;
  redis: RedisService;
  clock: FakeClock;
  /** Logs in (creating the user if needed) and returns a bearer token. */
  login: (
    username: string,
  ) => Promise<{ token: string; userId: string; auth: { authorization: string } }>;
  /** Makes the user an admin and returns an admin console session (as apps/admin holds it). */
  loginAdmin: (
    username: string,
  ) => Promise<{ token: string; userId: string; auth: { authorization: string } }>;
  reset: () => Promise<void>;
  close: () => Promise<void>;
}

export async function createTestApp(): Promise<TestApp> {
  const clock = new FakeClock();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CLOCK)
    .useValue(clock)
    .compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();

  const prisma = app.get(PrismaService);
  const redis = app.get(RedisService);
  const server = app.getHttpServer() as App;
  const http = () => request(server);

  const devLogin = async (username: string, client: 'web' | 'admin') => {
    const res = await http()
      .post('/v1/auth/dev-login')
      .set('x-kkiri-client', 'server')
      .send({ username, client })
      .expect(200);
    const { token, userId } = res.body as { token: string; userId: string };
    return { token, userId, auth: { authorization: `Bearer ${token}` } };
  };

  return {
    app,
    http,
    prisma,
    redis,
    clock,
    login: (username) => devLogin(username, 'web'),
    loginAdmin: async (username) => {
      await devLogin(username, 'web');
      await prisma.user.update({ where: { username }, data: { role: 'admin' } });
      return devLogin(username, 'admin');
    },
    reset: async () => {
      await prisma.$executeRawUnsafe(`TRUNCATE ${TABLES.map((t) => `"${t}"`).join(', ')} CASCADE`);
      await redis.flushdb();
      clock.set('2026-12-15T11:00:00.000Z');
    },
    close: () => app.close(),
  };
}

export const studyInput = (slug: string, extra: Record<string, unknown> = {}) => ({
  slug,
  title: `${slug} 모각코`,
  description: '매주 화요일 저녁에 모여서 각자 코딩합니다.',
  tags: ['react', 'typescript'],
  mode: 'online',
  capacity: 5,
  ...extra,
});
