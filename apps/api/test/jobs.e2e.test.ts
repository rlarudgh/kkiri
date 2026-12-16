import type { Job } from 'bullmq';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENV, type Env } from '../src/config/env';
import { LOGGER } from '../src/infra/logger';
import { CleanupProcessor, RecurrenceProcessor, RevalidateProcessor } from '../src/jobs/processors';
import type { RevalidateJob } from '../src/jobs/queues';
import { GoalsService } from '../src/sessions/goals.service';
import { RecurrenceService } from '../src/sessions/recurrence.service';
import { createTestApp, type TestApp } from './app';
import { sessionFixture } from './fixtures';

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());
beforeEach(() => t.reset());

describe('worker processors', () => {
  it('posts tags to the web revalidate route with the shared secret', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{}', { status: 200 }));
    const p = new RevalidateProcessor(t.app.get<Env>(ENV), t.app.get(LOGGER));
    await expect(p.process({ data: { tags: ['study:a'] } } as Job<RevalidateJob>)).resolves.toEqual(
      { revalidated: 1 },
    );
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('http://web.test/api/revalidate');
    expect((init?.headers as Record<string, string>)['x-revalidate-secret']).toBe(
      t.app.get<Env>(ENV).REVALIDATE_SECRET,
    );

    fetch.mockResolvedValue(new Response('no', { status: 500 }));
    await expect(p.process({ data: { tags: ['study:a'] } } as Job<RevalidateJob>)).rejects.toThrow(
      '500',
    );
    fetch.mockRestore();
  });

  it('extends recurrence windows idempotently as days pass', async () => {
    const { owner, study } = await sessionFixture(t);
    await t
      .http()
      .post(`/v1/studies/${study.id}/recurrences`)
      .set(owner.auth)
      .send({ weekdays: [1], startTime: '09:00', durationMin: 60, startsOn: '2026-12-15' })
      .expect(201);
    const p = new RecurrenceProcessor(t.app.get(RecurrenceService));
    expect(await p.process()).toEqual({ created: 0 });
    t.clock.advance(7 * 86_400_000);
    expect(await p.process()).toEqual({ created: 1 });
  });

  it('runs tombstone cleanup', async () => {
    const p = new CleanupProcessor(t.app.get(GoalsService));
    expect(await p.process()).toEqual({ purged: 0 });
  });
});
