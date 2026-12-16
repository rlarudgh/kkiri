import { InjectQueue } from '@nestjs/bullmq';
import { Module, type OnApplicationBootstrap } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { IdentityModule } from '../modules/identity';
import { SESSION_CORE_PROVIDERS } from '../modules/session';
import { StudyModule } from '../modules/study';
import { InfrastructureModule } from '../shared/infrastructure/infrastructure.module';
import { QUEUES } from '../shared/infrastructure/queues';
import { CleanupProcessor, RecurrenceProcessor, RevalidateProcessor } from './processors';

const TZ = 'Asia/Seoul';

/** Worker process: consumes queues and registers daily schedules. No HTTP or socket server. */
@Module({
  imports: [InfrastructureModule, IdentityModule, StudyModule],
  providers: [
    ...SESSION_CORE_PROVIDERS,
    RevalidateProcessor,
    RecurrenceProcessor,
    CleanupProcessor,
  ],
})
export class WorkerModule implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(QUEUES.recurrence) private readonly recurrence: Queue,
    @InjectQueue(QUEUES.cleanup) private readonly cleanup: Queue,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.recurrence.upsertJobScheduler(
      'daily-materialize',
      { pattern: '0 3 * * *', tz: TZ },
      { name: 'materialize' },
    );
    await this.cleanup.upsertJobScheduler(
      'daily-cleanup',
      { pattern: '0 4 * * *', tz: TZ },
      { name: 'purge-tombstones' },
    );
  }
}
