import { Injectable } from '@nestjs/common';
import type { PublicUser, StudySession as SessionDto, UpcomingSession } from '@kkiri/schema';
import type { StudySession as SessionRow, User } from '../../../generated/prisma/client';
import { PrismaDb } from '../../../shared/infrastructure/prisma-unit-of-work';
import { type RoomContents, SessionQueries } from '../application/ports/session.queries';

const isoOrNull = (d: Date | null) => (d ? d.toISOString() : null);

export const toPublicUser = (
  u: Pick<User, 'id' | 'username' | 'displayName' | 'avatarUrl'>,
): PublicUser => ({
  id: u.id,
  username: u.username,
  displayName: u.displayName,
  avatarUrl: u.avatarUrl,
});

const toSessionDto = (s: SessionRow): SessionDto => ({
  id: s.id,
  studyId: s.studyId,
  recurrenceId: s.recurrenceId,
  startsAt: s.startsAt.toISOString(),
  endsAt: s.endsAt.toISOString(),
  canceledAt: isoOrNull(s.canceledAt),
});

@Injectable()
export class PrismaSessionQueries extends SessionQueries {
  constructor(private readonly db: PrismaDb) {
    super();
  }

  async forStudy(studyId: string, from: Date, to: Date): Promise<SessionDto[]> {
    const rows = await this.db.client.studySession.findMany({
      where: { studyId, startsAt: { gte: from, lt: to } },
      orderBy: { startsAt: 'asc' },
    });
    return rows.map(toSessionDto);
  }

  async upcoming(userId: string, now: Date): Promise<UpcomingSession[]> {
    const rows = await this.db.client.studySession.findMany({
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
    return rows.map((s) => ({
      ...toSessionDto(s),
      study: s.study,
      checkedIn: s.checkIns.length > 0,
    }));
  }

  async room(sessionId: string, studyId: string): Promise<RoomContents> {
    const db = this.db.client;
    const [study, goals, checkIns, members] = await Promise.all([
      db.study.findUniqueOrThrow({
        where: { id: studyId },
        select: { id: true, slug: true, title: true, timezone: true },
      }),
      db.goal.findMany({
        where: { sessionId, deletedAt: null },
        orderBy: [{ userId: 'asc' }, { position: 'asc' }],
      }),
      db.checkIn.findMany({
        where: { sessionId },
        include: { user: true },
        orderBy: { checkedAt: 'asc' },
      }),
      db.membership.findMany({
        where: { studyId, status: 'approved' },
        include: { user: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    return {
      study,
      members: members.map((m) => toPublicUser(m.user)),
      goals: goals.map((g) => ({
        id: g.id,
        sessionId: g.sessionId,
        userId: g.userId,
        content: g.content,
        position: g.position,
        doneAt: isoOrNull(g.doneAt),
        version: g.version,
        createdAt: g.createdAt.toISOString(),
      })),
      checkIns: checkIns.map((c) => ({
        sessionId: c.sessionId,
        user: toPublicUser(c.user),
        method: c.method,
        checkedAt: c.checkedAt.toISOString(),
      })),
    };
  }

  async users(ids: string[]): Promise<PublicUser[]> {
    const rows = await this.db.client.user.findMany({ where: { id: { in: ids } } });
    return rows.map(toPublicUser);
  }

  async timezoneOf(userId: string): Promise<string> {
    const user = await this.db.client.user.findUniqueOrThrow({
      where: { id: userId },
      select: { timezone: true },
    });
    return user.timezone;
  }
}
