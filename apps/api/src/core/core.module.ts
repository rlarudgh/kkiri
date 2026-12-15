import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { ENV, type Env } from '../config/env';
import { QUEUES } from '../jobs/queues';
import { AccessService } from '../memberships/access.service';
import { StudyCacheService } from '../studies/study-cache.service';

/** Cross-cutting services every feature module needs: authorization and queue producers. */
@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({
        connection: { url: env.REDIS_URL },
        prefix: env.NODE_ENV === 'test' ? 'kkiri-test' : 'kkiri',
      }),
    }),
    BullModule.registerQueue(
      { name: QUEUES.revalidate },
      { name: QUEUES.recurrence },
      { name: QUEUES.cleanup },
    ),
  ],
  providers: [AccessService, StudyCacheService],
  exports: [AccessService, StudyCacheService, BullModule],
})
export class CoreModule {}
