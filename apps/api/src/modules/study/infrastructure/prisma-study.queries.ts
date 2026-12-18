import { Inject, Injectable } from '@nestjs/common';
import type {
  Invite as InviteDto,
  MemberWithStats,
  MyMembership,
  Study as StudyDto,
  StudyListQuery,
  StudySummary,
} from '@kkiri/schema';
import { Prisma, type Study as StudyRow } from '../../../generated/prisma/client';
import { decodeCursor, toPage } from '../../../shared/application/pagination';
import { CLOCK, type Clock } from '../../../shared/domain/clock';
import { PrismaDb } from '../../../shared/infrastructure/prisma-unit-of-work';
import { StudyQueries } from '../application/ports/study.queries';
import type { StudyProps } from '../domain/study';

const VISIBLE: Prisma.StudyWhereInput = { status: { in: ['recruiting', 'active'] } };
const iso = (d: Date) => d.toISOString();
const isoOrNull = (d: Date | null) => (d ? d.toISOString() : null);

interface Extras {
  memberCount: number;
  owner: { username: string; avatarUrl: string | null };
  nextSessionAt: Date | null;
}

const toSummary = (s: StudyProps, x: Extras): StudySummary => ({
  id: s.id,
  slug: s.slug,
  title: s.title,
  tags: s.tags,
  mode: s.mode,
  region: s.region,
  capacity: s.capacity,
  status: s.status,
  memberCount: x.memberCount,
  nextSessionAt: isoOrNull(x.nextSessionAt),
  createdAt: iso(s.createdAt),
});

const toMembershipFields = (m: {
  id: string;
  studyId: string;
  role: MyMembership['role'];
  status: MyMembership['status'];
  appliedMessage: string | null;
  createdAt: Date;
  decidedAt: Date | null;
}) => ({
  id: m.id,
  studyId: m.studyId,
  role: m.role,
  status: m.status,
  appliedMessage: m.appliedMessage,
  createdAt: iso(m.createdAt),
  decidedAt: isoOrNull(m.decidedAt),
});

@Injectable()
export class PrismaStudyQueries extends StudyQueries {
  constructor(
    private readonly db: PrismaDb,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {
    super();
  }

  /** Member count, owner and next session for a set of studies, in 3 queries. */
  private async extras(ids: string[]): Promise<(id: string) => Extras> {
    const now = this.clock.now();
    const db = this.db.client;
    const [counts, owners, next] = await Promise.all([
      db.membership.groupBy({
        by: ['studyId'],
        where: { studyId: { in: ids }, status: 'approved' },
        _count: { _all: true },
      }),
      db.membership.findMany({
        where: { studyId: { in: ids }, role: 'owner' },
        select: { studyId: true, user: { select: { username: true, avatarUrl: true } } },
      }),
      db.studySession.groupBy({
        by: ['studyId'],
        where: { studyId: { in: ids }, startsAt: { gt: now }, canceledAt: null },
        _min: { startsAt: true },
      }),
    ]);
    const countBy = new Map(counts.map((c) => [c.studyId, c._count._all]));
    const ownerBy = new Map(owners.map((o) => [o.studyId, o.user]));
    const nextBy = new Map(next.map((n) => [n.studyId, n._min.startsAt]));
    return (id) => ({
      memberCount: countBy.get(id) ?? 0,
      owner: ownerBy.get(id) ?? { username: 'unknown', avatarUrl: null },
      nextSessionAt: nextBy.get(id) ?? null,
    });
  }

  private async summaries(rows: StudyRow[]) {
    const x = await this.extras(rows.map((r) => r.id));
    return (s: StudyRow) => toSummary(s, x(s.id));
  }

  async list(q: StudyListQuery) {
    const cursor = decodeCursor(q.cursor);
    const where: Prisma.StudyWhereInput = {
      AND: [
        VISIBLE,
        q.tag?.length ? { tags: { hasEvery: q.tag } } : {},
        q.region ? { region: q.region } : {},
        q.mode ? { mode: q.mode } : {},
        q.q ? { title: { contains: q.q, mode: 'insensitive' } } : {},
        cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.createdAt } },
                { createdAt: cursor.createdAt, id: { lt: cursor.id } },
              ],
            }
          : {},
      ],
    };
    const rows = await this.db.client.study.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
    });
    return toPage(rows, q.limit, await this.summaries(rows));
  }

  async featured(): Promise<StudySummary[]> {
    const rows = await this.db.client.study.findMany({
      where: { status: 'recruiting' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 6,
    });
    return rows.map(await this.summaries(rows));
  }

  async detail(s: Readonly<StudyProps>): Promise<StudyDto> {
    const x = (await this.extras([s.id]))(s.id);
    return {
      id: s.id,
      slug: s.slug,
      title: s.title,
      description: s.description,
      tags: [...s.tags],
      mode: s.mode,
      region: s.region,
      capacity: s.capacity,
      status: s.status,
      timezone: s.timezone,
      memberCount: x.memberCount,
      owner: { username: x.owner.username, avatarUrl: x.owner.avatarUrl },
      nextSessionAt: isoOrNull(x.nextSessionAt),
      createdAt: iso(s.createdAt),
      updatedAt: iso(s.updatedAt),
    };
  }

  async members(studyId: string, includePending: boolean, now: Date): Promise<MemberWithStats[]> {
    const db = this.db.client;
    const rows = await db.membership.findMany({
      where: { studyId, status: includePending ? { in: ['pending', 'approved'] } : 'approved' },
      include: { user: true },
      orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
    });
    const [attended, sessions] = await Promise.all([
      db.checkIn.groupBy({
        by: ['userId'],
        where: { session: { studyId } },
        _count: { _all: true },
      }),
      db.studySession.findMany({
        where: { studyId, canceledAt: null, startsAt: { lte: now } },
        select: { startsAt: true },
      }),
    ]);
    const attendedBy = new Map(attended.map((a) => [a.userId, a._count._all]));
    return rows.map((m) => {
      const since = m.decidedAt ?? m.createdAt;
      return {
        ...toMembershipFields(m),
        user: {
          id: m.user.id,
          username: m.user.username,
          displayName: m.user.displayName,
          avatarUrl: m.user.avatarUrl,
        },
        attendance: {
          attended: attendedBy.get(m.userId) ?? 0,
          total: sessions.filter((s) => s.startsAt >= since).length,
        },
      };
    });
  }

  async mine(userId: string): Promise<MyMembership[]> {
    const rows = await this.db.client.membership.findMany({
      where: {
        userId,
        status: { in: ['pending', 'approved'] },
        study: { status: { not: 'archived' } },
      },
      include: { study: { select: { id: true, slug: true, title: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((m) => ({ ...toMembershipFields(m), study: m.study }));
  }

  async invites(studyId: string, now: Date): Promise<InviteDto[]> {
    const rows = await this.db.client.invite.findMany({
      where: { studyId, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => ({
      code: r.code,
      studyId: r.studyId,
      expiresAt: isoOrNull(r.expiresAt),
      createdAt: iso(r.createdAt),
    }));
  }
}
