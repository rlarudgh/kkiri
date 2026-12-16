import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ActivityService } from './activity.service';
import { CheckInsService } from './check-ins.service';
import { GoalsService } from './goals.service';
import { QrService } from './qr.service';
import { PresenceService } from './realtime/presence.service';
import { RealtimePublisher } from './realtime/realtime.publisher';
import { SessionGateway } from './realtime/session.gateway';
import { TimerService } from './realtime/timer.service';
import { RecurrenceService } from './recurrence.service';
import { SessionsController } from './sessions.controller';
import { SessionsService } from './sessions.service';

/** The session room bounded context: schedule, check-ins, goal board and its realtime channel. */
@Module({
  imports: [AuthModule],
  controllers: [SessionsController],
  providers: [
    ActivityService,
    CheckInsService,
    GoalsService,
    QrService,
    RecurrenceService,
    SessionsService,
    PresenceService,
    RealtimePublisher,
    TimerService,
    SessionGateway,
  ],
  exports: [SessionsService],
})
export class SessionsModule {}
