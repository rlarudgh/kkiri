import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject } from '@nestjs/common';
import type { Job } from 'bullmq';
import type { Logger } from 'pino';
import { ENV, type Env } from '../config/env';
import { LOGGER } from '../infra/logger';
import { GoalsService } from '../sessions/goals.service';
import { RecurrenceService } from '../sessions/recurrence.service';
import { QUEUES, type RevalidateJob } from './queues';

/** Calls the web app's on-demand revalidation route; retried with backoff by BullMQ. */
@Processor(QUEUES.revalidate, { concurrency: 5 })
export class RevalidateProcessor extends WorkerHost {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {
    super();
  }

  async process(job: Job<RevalidateJob>): Promise<{ revalidated: number }> {
    const res = await fetch(`${this.env.WEB_ORIGIN}/api/revalidate`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-revalidate-secret': this.env.REVALIDATE_SECRET,
      },
      body: JSON.stringify({ tags: job.data.tags }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`revalidate failed: ${res.status}`);
    this.logger.info({ tags: job.data.tags }, 'revalidated');
    return { revalidated: job.data.tags.length };
  }
}

/** Daily: keeps 8 weeks of concrete sessions ahead of every weekly rule. */
@Processor(QUEUES.recurrence, { concurrency: 1 })
export class RecurrenceProcessor extends WorkerHost {
  constructor(private readonly recurrences: RecurrenceService) {
    super();
  }

  async process(): Promise<{ created: number }> {
    return { created: await this.recurrences.materializeAll() };
  }
}

/** Daily: purges goal tombstones that delta sync no longer needs. */
@Processor(QUEUES.cleanup, { concurrency: 1 })
export class CleanupProcessor extends WorkerHost {
  constructor(private readonly goals: GoalsService) {
    super();
  }

  async process(): Promise<{ purged: number }> {
    return { purged: await this.goals.purgeTombstones() };
  }
}
