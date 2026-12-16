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
import { AppError } from '../common/app-error';
import {
  fromLocalDateString,
  toCheckIn,
  toGoal,
  toPublicUser,
  toSession,
} from '../common/serialize';
import { CLOCK, type Clock } from '../infra/clock';
import { PrismaService } from '../infra/prisma.service';
import { AccessService } from '../memberships/access.service';
import { QrService } from './qr.service';
import { RealtimePublisher } from './realtime/realtime.publisher';
import { RecurrenceService } from './recurrence.service';

@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly recurrences: RecurrenceService,
    private readonly qr: QrService,
    private readonly publisher: RealtimePublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async listForStudy(
    userId: string,
    studyId: string,
    range: { from: string; to: string },
  ): Promise<SessionDto[]> {
    await this.access.requireStudy(userId, studyId, 'session:join');
    const rows = await this.prisma.studySession.findMany({
      where: { studyId, startsAt: { gte: new Date(range.from), lt: new Date(range.to) } },
      orderBy: { startsAt: 'asc' },
    });
    return rows.map(toSession);
  }

  async create(userId: string, studyId: string, input: CreateSessionInput): Promise<SessionDto> {
    await this.access.requireStudy(userId, studyId, 'study:schedule');
    const session = await this.prisma.studySession.create({
      data: { studyId, startsAt: new Date(input.startsAt), endsAt: new Date(input.endsAt) },
    });
    return toSession(session);
  }

  async createRecurrence(userId: string, studyId: string, input: CreateRecurrenceInput) {
    const { study } = await this.access.requireStudy(userId, studyId, 'study:schedule');
    const recurrence = await this.prisma.recurrence.create({
      data: {
        studyId,
        weekdays: [...new Set(input.weekdays)].sort(),
        startTime: input.startTime,
        durationMin: input.durationMin,
        startsOn: fromLocalDateString(input.startsOn),
        until: input.until ? fromLocalDateString(input.until) : null,
      },
    });
    const created = await this.recurrences.materialize(recurrence, study.timezone);
    return { id: recurrence.id, created };
  }

  async update(userId: string, sessionId: string, input: UpdateSessionInput): Promise<SessionDto> {
    const { session } = await this.access.requireSession(userId, sessionId, 'study:schedule');
    const startsAt = input.startsAt ? new Date(input.startsAt) : session.startsAt;
    const endsAt = input.endsAt ? new Date(input.endsAt) : session.endsAt;
    if (endsAt <= startsAt)
      throw new AppError('VALIDATION_FAILED', '종료 시각은 시작 시각 뒤여야 합니다.');
    const canceledAt =
      input.canceled === undefined
        ? session.canceledAt
        : input.canceled
          ? (session.canceledAt ?? this.clock.now())
          : null;
    const updated = await this.prisma.studySession.update({
      where: { id: sessionId },
      data: { startsAt, endsAt, canceledAt },
    });
    const dto = toSession(updated);
    this.publisher.sessionUpdated(dto);
    return dto;
  }

  /** Everything the session room needs on first paint, in one round trip. */
  async room(userId: string, sessionId: string): Promise<SessionRoom> {
    const { session, membership } = await this.access.requireSession(
      userId,
      sessionId,
      'session:join',
    );
    const [goals, checkIns, members] = await Promise.all([
      this.prisma.goal.findMany({
        where: { sessionId, deletedAt: null },
        orderBy: [{ userId: 'asc' }, { position: 'asc' }],
      }),
      this.prisma.checkIn.findMany({
        where: { sessionId },
        include: { user: true },
        orderBy: { checkedAt: 'asc' },
      }),
      this.prisma.membership.findMany({
        where: { studyId: session.studyId, status: 'approved' },
        include: { user: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    return {
      session: toSession(session),
      study: {
        id: session.study.id,
        slug: session.study.slug,
        title: session.study.title,
        timezone: session.study.timezone,
      },
      myRole: membership.role,
      members: members.map((m) => toPublicUser(m.user)),
      goals: goals.map(toGoal),
      version: session.goalVersion,
      checkIns: checkIns.map(toCheckIn),
    };
  }

  async qrToken(userId: string, sessionId: string): Promise<QrToken> {
    await this.access.requireSession(userId, sessionId, 'session:show-qr');
    const { token, expiresAt } = this.qr.current(sessionId, this.clock.now());
    return { token, expiresAt: expiresAt.toISOString() };
  }

  /** Dashboard: next sessions across all my studies, with today's check-in state. */
  async upcoming(userId: string): Promise<UpcomingSession[]> {
    const now = this.clock.now();
    const rows = await this.prisma.studySession.findMany({
      where: {
        endsAt: { gte: now },
        canceledAt: null,
        study: {
          status: { not: 'archived' },
          memberships: { some: { userId, status: 'approved' } },
        },
      },
      include: {
        study: { select: { id: true, slug: true, title: true } },
        checkIns: { where: { userId }, select: { userId: true } },
      },
      orderBy: { startsAt: 'asc' },
      take: 10,
    });
    return rows.map((s) => ({ ...toSession(s), study: s.study, checkedIn: s.checkIns.length > 0 }));
  }
}
