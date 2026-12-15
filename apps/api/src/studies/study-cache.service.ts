import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { QUEUES, type RevalidateJob } from '../jobs/queues';

/**
 * Tells the web app to drop cached public pages after data changes.
 * Queued (not called inline) so API responses never wait on, or fail because of, the web app.
 */
@Injectable()
export class StudyCacheService {
  constructor(@InjectQueue(QUEUES.revalidate) private readonly queue: Queue<RevalidateJob>) {}

  async invalidateStudy(slug: string, previousSlug?: string): Promise<void> {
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
