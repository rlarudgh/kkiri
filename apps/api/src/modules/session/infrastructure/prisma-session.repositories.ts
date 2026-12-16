import { Injectable } from '@nestjs/common';
import type { StreakState } from '@kkiri/domain';
import type { CheckIn as CheckInDto, CheckInMethod } from '@kkiri/schema';
import type {
  Goal as GoalRow,
  Recurrence as RecurrenceRow,
  StudySession as SessionRow,
} from '../../../generated/prisma/client';
import { DomainError } from '../../../shared/domain/domain-error';
import { fromLocalDateString, toLocalDateString } from '../../../shared/infrastructure/dates';
import { isUniqueViolation, PrismaDb } from '../../../shared/infrastructure/prisma-unit-of-work';
import { Goal, type GoalProps } from '../domain/goal';
import { Recurrence, type RecurrenceDraft } from '../domain/recurrence';
import {
  ActivityRepository,
  CheckInRepository,
  GoalRepository,
  RecurrenceRepository,
  StudySessionRepository,
} from '../domain/repositories';
import { StudySession } from '../domain/study-session';
import { toPublicUser } from './prisma-session.queries';

const toSession = (r: SessionRow) =>
  StudySession.restore({
    id: r.id,
    studyId: r.studyId,
    recurrenceId: r.recurrenceId,
    startsAt: r.startsAt,
    endsAt: r.endsAt,
    canceledAt: r.canceledAt,
    goalVersion: r.goalVersion,
  });

export const toGoal = (r: GoalRow) =>
  Goal.restore({
    id: r.id,
    sessionId: r.sessionId,
    userId: r.userId,
    content: r.content,
    position: r.position,
    doneAt: r.doneAt,
    version: r.version,
    deletedAt: r.deletedAt,
    createdAt: r.createdAt,
  });

const toRecurrence = (r: RecurrenceRow) =>
  Recurrence.restore({
    id: r.id,
    studyId: r.studyId,
    weekdays: r.weekdays,
    startTime: r.startTime,
    durationMin: r.durationMin,
    startsOn: toLocalDateString(r.startsOn),
    until: r.until ? toLocalDateString(r.until) : null,
  });

@Injectable()
export class PrismaStudySessionRepository extends StudySessionRepository {
  constructor(private readonly db: PrismaDb) {
    super();
  }

  async findById(id: string): Promise<StudySession | null> {
    const row = await this.db.client.studySession.findUnique({ where: { id } });
    return row ? toSession(row) : null;
  }

  async create(studyId: string, startsAt: Date, endsAt: Date): Promise<StudySession> {
    return toSession(
      await this.db.client.studySession.create({ data: { studyId, startsAt, endsAt } }),
    );
  }

  /** Idempotent thanks to @@unique([recurrenceId, startsAt]). */
  async createForRecurrence(
    recurrence: Recurrence,
    occurrences: { startsAt: Date; endsAt: Date }[],
  ): Promise<number> {
    if (occurrences.length === 0) return 0;
    const { count } = await this.db.client.studySession.createMany({
      data: occurrences.map((o) => ({
        studyId: recurrence.studyId,
        recurrenceId: recurrence.id,
        ...o,
      })),
      skipDuplicates: true,
    });
    return count;
  }

  async save(session: StudySession): Promise<StudySession> {
    const s = session.snapshot();
    return toSession(
      await this.db.client.studySession.update({
        where: { id: s.id },
        data: { startsAt: s.startsAt, endsAt: s.endsAt, canceledAt: s.canceledAt },
      }),
    );
  }

  async nextGoalVersion(sessionId: string): Promise<number> {
    const [row] = await this.db.client.$queryRaw<{ goalVersion: number }[]>`
      UPDATE "StudySession" SET "goalVersion" = "goalVersion" + 1
      WHERE id = ${sessionId} RETURNING "goalVersion"`;
    if (!row) throw new DomainError('NOT_FOUND', 'Session not found');
    return row.goalVersion;
  }
}

@Injectable()
export class PrismaGoalRepository extends GoalRepository {
  constructor(private readonly db: PrismaDb) {
    super();
  }

  async findById(id: string): Promise<Goal | null> {
    const row = await this.db.client.goal.findUnique({ where: { id } });
    return row ? toGoal(row) : null;
  }

  async tally(sessionId: string, userId: string) {
    const agg = await this.db.client.goal.aggregate({
      where: { sessionId, userId, deletedAt: null },
      _count: { _all: true },
      _max: { position: true },
    });
    return { count: agg._count._all, maxPosition: agg._max.position };
  }

  async create(
    g: Pick<GoalProps, 'sessionId' | 'userId' | 'content' | 'position' | 'version'>,
  ): Promise<Goal> {
    return toGoal(await this.db.client.goal.create({ data: g }));
  }

  async save(goal: Goal): Promise<Goal> {
    const g = goal.snapshot();
    return toGoal(
      await this.db.client.goal.update({
        where: { id: g.id },
        data: {
          content: g.content,
          position: g.position,
          doneAt: g.doneAt,
          version: g.version,
          deletedAt: g.deletedAt,
        },
      }),
    );
  }

  async changedSince(sessionId: string, version: number, limit: number): Promise<Goal[]> {
    const rows = await this.db.client.goal.findMany({
      where: { sessionId, version: { gt: version } },
      orderBy: { version: 'asc' },
      take: limit,
    });
    return rows.map(toGoal);
  }

  async live(sessionId: string): Promise<Goal[]> {
    const rows = await this.db.client.goal.findMany({
      where: { sessionId, deletedAt: null },
      orderBy: [{ userId: 'asc' }, { position: 'asc' }],
    });
    return rows.map(toGoal);
  }

  async purgeTombstones(cutoff: Date): Promise<number> {
    const { count } = await this.db.client.goal.deleteMany({
      where: { deletedAt: { not: null }, session: { endsAt: { lt: cutoff } } },
    });
    return count;
  }
}

@Injectable()
export class PrismaCheckInRepository extends CheckInRepository {
  constructor(private readonly db: PrismaDb) {
    super();
  }

  /** The (sessionId, userId) primary key makes a second check-in fail atomically. */
  async create(
    sessionId: string,
    userId: string,
    method: CheckInMethod,
    at: Date,
  ): Promise<CheckInDto> {
    try {
      const row = await this.db.client.checkIn.create({
        data: { sessionId, userId, method, checkedAt: at },
        include: { user: true },
      });
      return {
        sessionId: row.sessionId,
        user: toPublicUser(row.user),
        method: row.method,
        checkedAt: row.checkedAt.toISOString(),
      };
    } catch (e) {
      if (isUniqueViolation(e)) throw new DomainError('ALREADY_CHECKED_IN', '이미 체크인했습니다.');
      throw e;
    }
  }
}

@Injectable()
export class PrismaRecurrenceRepository extends RecurrenceRepository {
  constructor(private readonly db: PrismaDb) {
    super();
  }

  async create(d: RecurrenceDraft): Promise<Recurrence> {
    return toRecurrence(
      await this.db.client.recurrence.create({
        data: {
          studyId: d.studyId,
          weekdays: d.weekdays,
          startTime: d.startTime,
          durationMin: d.durationMin,
          startsOn: fromLocalDateString(d.startsOn),
          until: d.until ? fromLocalDateString(d.until) : null,
        },
      }),
    );
  }

  async allActive() {
    const rows = await this.db.client.recurrence.findMany({
      where: { study: { status: { not: 'archived' } } },
      include: { study: { select: { timezone: true } } },
    });
    return rows.map((r) => ({ recurrence: toRecurrence(r), timezone: r.study.timezone }));
  }
}

@Injectable()
export class PrismaActivityRepository extends ActivityRepository {
  constructor(private readonly db: PrismaDb) {
    super();
  }

  async bump(userId: string, localDate: string): Promise<void> {
    const date = fromLocalDateString(localDate);
    await this.db.client.dailyActivity.upsert({
      where: { userId_date: { userId, date } },
      create: { userId, date, count: 1 },
      update: { count: { increment: 1 } },
    });
  }

  /** Creates the row if needed, then locks it against concurrent check-ins. */
  async lockStreak(userId: string): Promise<StreakState> {
    const db = this.db.client;
    await db.$executeRaw`INSERT INTO "UserStreak" ("userId") VALUES (${userId}) ON CONFLICT DO NOTHING`;
    const [row] = await db.$queryRaw<
      { current: number; longest: number; lastActiveDate: Date | null }[]
    >`
      SELECT current, longest, "lastActiveDate" FROM "UserStreak" WHERE "userId" = ${userId} FOR UPDATE`;
    return {
      current: row!.current,
      longest: row!.longest,
      lastActiveDate: row!.lastActiveDate ? toLocalDateString(row!.lastActiveDate) : null,
    };
  }

  async saveStreak(userId: string, s: StreakState): Promise<void> {
    await this.db.client.userStreak.update({
      where: { userId },
      data: {
        current: s.current,
        longest: s.longest,
        lastActiveDate: s.lastActiveDate ? fromLocalDateString(s.lastActiveDate) : null,
      },
    });
  }
}
