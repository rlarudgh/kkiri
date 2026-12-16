import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { QUEUES, type RevalidateJob } from '../../../shared/infrastructure/queues';
import { StudyCache } from '../application/ports/study-cache';

/** Queues a web revalidation so API responses never wait on, or fail because of, the web app. */
@Injectable()
export class BullmqStudyCache extends StudyCache {
  constructor(@InjectQueue(QUEUES.revalidate) private readonly queue: Queue<RevalidateJob>) {
    super();
  }

  async invalidate(slug: string, previousSlug?: string | null): Promise<void> {
    const tags = [`study:${slug}`, 'studies:featured', 'studies:sitemap'];
    if (previousSlug && previousSlug !== slug) tags.push(`study:${previousSlug}`);
    await this.queue.add(
      'revalidate-tags',
      { tags },
      {
        attempts: 5,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: { age: 86_400, count: 1000 },
        removeOnFail: { age: 7 * 86_400 },
      },
    );
  }
}
