import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity';
import { StudyModule } from '../study';
import {
  ActivityRepository,
  CheckInRepository,
  GoalRepository,
  RecurrenceRepository,
  StudySessionRepository,
} from './domain/repositories';
import { ActivityService } from './application/activity.service';
import { CheckInsService } from './application/check-ins.service';
import { GoalsService } from './application/goals.service';
import { QrTokens } from './application/ports/qr-tokens';
import { RealtimeEvents } from './application/ports/realtime-events';
import { LatencyRecorder, PresenceStore, TimerStore } from './application/ports/room-state';
import { SessionQueries } from './application/ports/session.queries';
import { SessionAccess } from './application/session-access.service';
import { SessionMaintenance } from './application/session-maintenance.service';
import { SessionRoomService } from './application/session-room.service';
import { SessionsService } from './application/sessions.service';
import { HmacQrTokens } from './infrastructure/hmac-qr-tokens';
import {
  PrismaActivityRepository,
  PrismaCheckInRepository,
  PrismaGoalRepository,
  PrismaRecurrenceRepository,
  PrismaStudySessionRepository,
} from './infrastructure/prisma-session.repositories';
import { PrismaSessionQueries } from './infrastructure/prisma-session.queries';
import {
  RedisLatencyRecorder,
  RedisPresenceStore,
  RedisTimerStore,
} from './infrastructure/redis-room-state';
import { SessionGateway } from './presentation/session.gateway';
import { SessionsController } from './presentation/sessions.controller';
import { SocketIoRealtimeEvents } from './presentation/socket-io.realtime-events';

/** Providers shared by the API process and the worker (no transport). */
export const SESSION_CORE_PROVIDERS = [
  ActivityService,
  CheckInsService,
  GoalsService,
  SessionsService,
  SessionAccess,
  SessionMaintenance,
  SessionRoomService,
  { provide: StudySessionRepository, useClass: PrismaStudySessionRepository },
  { provide: GoalRepository, useClass: PrismaGoalRepository },
  { provide: CheckInRepository, useClass: PrismaCheckInRepository },
  { provide: RecurrenceRepository, useClass: PrismaRecurrenceRepository },
  { provide: ActivityRepository, useClass: PrismaActivityRepository },
  { provide: SessionQueries, useClass: PrismaSessionQueries },
  { provide: QrTokens, useClass: HmacQrTokens },
  { provide: PresenceStore, useClass: RedisPresenceStore },
  { provide: TimerStore, useClass: RedisTimerStore },
  { provide: LatencyRecorder, useClass: RedisLatencyRecorder },
  SocketIoRealtimeEvents,
  { provide: RealtimeEvents, useExisting: SocketIoRealtimeEvents },
];

/** Session context: schedule, check-ins, the goal board and its realtime room. */
@Module({
  imports: [IdentityModule, StudyModule],
  controllers: [SessionsController],
  providers: [...SESSION_CORE_PROVIDERS, SessionGateway],
})
export class SessionModule {}
