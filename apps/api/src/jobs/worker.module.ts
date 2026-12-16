import { InjectQueue } from '@nestjs/bullmq';
import { Module, type OnApplicationBootstrap } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { CoreModule } from '../core/core.module';
import { InfraModule } from '../infra/infra.module';
import { ActivityService } from '../sessions/activity.service';
import { GoalsService } from '../sessions/goals.service';
import { RealtimePublisher } from '../sessions/realtime/realtime.publisher';
import { RecurrenceService } from '../sessions/recurrence.service';
import { CleanupProcessor, RecurrenceProcessor, RevalidateProcessor } from './processors';
import { QUEUES } from './queues';

const TZ = 'Asia/Seoul';

/** Worker process: consumes queues and registers daily schedules. No HTTP server. */
@Module({
  imports: [InfraModule, CoreModule],
  providers: [
    RevalidateProcessor,
    RecurrenceProcessor,
    CleanupProcessor,
    RecurrenceService,
    GoalsService,
    ActivityService,
    RealtimePublisher,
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
