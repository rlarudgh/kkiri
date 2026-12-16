import { Inject, Injectable } from '@nestjs/common';
import type {
  CreateRecurrenceInput,
  CreateSessionInput,
  QrToken,
  SessionRoom,
  StudySession as SessionDto,
  UpcomingSession,
  UpdateSessionInput,
} from '@kkiri/schema';
import { CLOCK, type Clock } from '../../../shared/domain/clock';
import { StudyAccess } from '../../study';
import { Recurrence } from '../domain/recurrence';
import { RecurrenceRepository, StudySessionRepository } from '../domain/repositories';
import { StudySession } from '../domain/study-session';
import { toSessionDto } from './mappers';
import { QrTokens } from './ports/qr-tokens';
import { RealtimeEvents } from './ports/realtime-events';
import { SessionQueries } from './ports/session.queries';
import { SessionAccess } from './session-access.service';

@Injectable()
export class SessionsService {
  constructor(
    private readonly sessions: StudySessionRepository,
    private readonly recurrences: RecurrenceRepository,
    private readonly queries: SessionQueries,
    private readonly studyAccess: StudyAccess,
    private readonly access: SessionAccess,
    private readonly qr: QrTokens,
    private readonly events: RealtimeEvents,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async listForStudy(
    userId: string,
    studyId: string,
    range: { from: string; to: string },
  ): Promise<SessionDto[]> {
    await this.studyAccess.requireStudy(userId, studyId, 'session:join');
    return this.queries.forStudy(studyId, new Date(range.from), new Date(range.to));
  }

  async create(userId: string, studyId: string, input: CreateSessionInput): Promise<SessionDto> {
    await this.studyAccess.requireStudy(userId, studyId, 'study:schedule');
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    StudySession.assertValidWindow(startsAt, endsAt);
    return toSessionDto(await this.sessions.create(studyId, startsAt, endsAt));
  }

  /** Saves a weekly rule and creates its sessions for the next 8 weeks right away. */
  async createRecurrence(userId: string, studyId: string, input: CreateRecurrenceInput) {
    const { study } = await this.studyAccess.requireStudy(userId, studyId, 'study:schedule');
    const recurrence = await this.recurrences.create(
      Recurrence.draft({
        studyId,
        weekdays: input.weekdays,
        startTime: input.startTime,
        durationMin: input.durationMin,
        startsOn: input.startsOn,
        until: input.until ?? null,
      }),
    );
    const created = await this.sessions.createForRecurrence(
      recurrence,
      recurrence.upcoming(study.timezone, this.clock.now()),
    );
    return { id: recurrence.id, created };
  }

  async update(userId: string, sessionId: string, input: UpdateSessionInput): Promise<SessionDto> {
    const { session } = await this.access.requireSession(userId, sessionId, 'study:schedule');
    session.reschedule(
      {
        startsAt: input.startsAt ? new Date(input.startsAt) : undefined,
        endsAt: input.endsAt ? new Date(input.endsAt) : undefined,
        canceled: input.canceled,
      },
      this.clock.now(),
    );
    const dto = toSessionDto(await this.sessions.save(session));
    this.events.sessionUpdated(dto);
    return dto;
  }

  /** Everything the session room needs on first paint, in one round trip. */
  async room(userId: string, sessionId: string): Promise<SessionRoom> {
    const { session, membership } = await this.access.requireSession(
      userId,
      sessionId,
      'session:join',
    );
    const contents = await this.queries.room(sessionId, session.studyId);
    return {
      session: toSessionDto(session),
      study: contents.study,
      myRole: membership.role,
      members: contents.members,
      goals: contents.goals,
      version: session.goalVersion,
      checkIns: contents.checkIns,
    };
  }

  async qrToken(userId: string, sessionId: string): Promise<QrToken> {
    await this.access.requireSession(userId, sessionId, 'session:show-qr');
    const { token, expiresAt } = this.qr.current(sessionId, this.clock.now());
    return { token, expiresAt: expiresAt.toISOString() };
  }

  /** Dashboard: next sessions across all my studies, with check-in state. */
  upcoming(userId: string): Promise<UpcomingSession[]> {
    return this.queries.upcoming(userId, this.clock.now());
  }
}
