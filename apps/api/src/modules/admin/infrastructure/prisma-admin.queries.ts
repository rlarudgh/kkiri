import { Injectable } from '@nestjs/common';
import type {
  AdminStats,
  AdminStudy,
  AdminStudyListQuery,
  AdminUser,
  AdminUserListQuery,
  CursorPage,
} from '@kkiri/schema';
import type { Prisma, Study as StudyRow, User as UserRow } from '../../../generated/prisma/client';
import { decodeCursor, toPage } from '../../../shared/application/pagination';
import { PrismaDb } from '../../../shared/infrastructure/prisma-unit-of-work';
import { AdminQueries } from '../application/ports/admin.queries';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const NEWEST_FIRST = [{ createdAt: 'desc' }, { id: 'desc' }] as const;

/** Rows after the cursor in (createdAt DESC, id DESC) order. */
function afterCursor(raw: string | undefined) {
  const c = decodeCursor(raw);
  return c
    ? { OR: [{ createdAt: { lt: c.createdAt } }, { createdAt: c.createdAt, id: { lt: c.id } }] }
    : {};
}

const contains = (q: string) => ({ contains: q, mode: 'insensitive' as const });

@Injectable()
export class PrismaAdminQueries extends AdminQueries {
  constructor(private readonly db: PrismaDb) {
    super();
  }

  async stats(now: Date): Promise<AdminStats> {
    const db = this.db.client;
    const since = new Date(now.getTime() - WEEK_MS);
    const [total, new7d, suspended, byStatus, sessions7d, checkIns7d] = await Promise.all([
      db.user.count(),
      db.user.count({ where: { createdAt: { gte: since } } }),
      db.user.count({ where: { suspendedAt: { not: null } } }),
      db.study.groupBy({ by: ['status'], _count: { _all: true } }),
      db.studySession.count({
        where: { startsAt: { gte: since, lte: now }, canceledAt: null },
      }),
      db.checkIn.count({ where: { checkedAt: { gte: since, lte: now } } }),
    ]);
    const studies = { recruiting: 0, active: 0, archived: 0 };
    for (const s of byStatus) studies[s.status] = s._count._all;
    return { users: { total, new7d, suspended }, studies, sessions7d, checkIns7d };
  }

  async studies(q: AdminStudyListQuery): Promise<CursorPage<AdminStudy>> {
    const where: Prisma.StudyWhereInput = {
      AND: [
        q.status ? { status: q.status } : {},
        q.q ? { OR: [{ title: contains(q.q) }, { slug: contains(q.q) }] } : {},
        afterCursor(q.cursor),
      ],
    };
    const rows = await this.db.client.study.findMany({
      where,
      orderBy: [...NEWEST_FIRST],
      take: q.limit + 1,
    });
    return toPage(rows, q.limit, await this.studyMapper(rows));
  }

  async study(id: string): Promise<AdminStudy | null> {
    const row = await this.db.client.study.findUnique({ where: { id } });
    return row ? (await this.studyMapper([row]))(row) : null;
  }

  async users(q: AdminUserListQuery): Promise<CursorPage<AdminUser>> {
    const where: Prisma.UserWhereInput = {
      AND: [
        q.suspended === undefined ? {} : { suspendedAt: q.suspended ? { not: null } : null },
        q.q ? { OR: [{ username: contains(q.q) }, { displayName: contains(q.q) }] } : {},
        afterCursor(q.cursor),
      ],
    };
    const rows = await this.db.client.user.findMany({
      where,
      orderBy: [...NEWEST_FIRST],
      take: q.limit + 1,
    });
    return toPage(rows, q.limit, await this.userMapper(rows));
  }

  async user(id: string): Promise<AdminUser | null> {
    const row = await this.db.client.user.findUnique({ where: { id } });
    return row ? (await this.userMapper([row]))(row) : null;
  }

  /** Approved member counts and owners for a page of studies, in 2 queries. */
  private async studyMapper(rows: StudyRow[]): Promise<(s: StudyRow) => AdminStudy> {
    const ids = rows.map((r) => r.id);
    const [counts, owners] = await Promise.all([
      this.db.client.membership.groupBy({
        by: ['studyId'],
        where: { studyId: { in: ids }, status: 'approved' },
        _count: { _all: true },
      }),
      this.db.client.membership.findMany({
        where: { studyId: { in: ids }, role: 'owner' },
        select: { studyId: true, user: { select: { username: true } } },
      }),
    ]);
    const countBy = new Map(counts.map((c) => [c.studyId, c._count._all]));
    const ownerBy = new Map(owners.map((o) => [o.studyId, o.user]));
    return (s) => ({
      id: s.id,
      slug: s.slug,
      title: s.title,
      status: s.status,
      memberCount: countBy.get(s.id) ?? 0,
      owner: ownerBy.get(s.id) ?? null,
      createdAt: s.createdAt.toISOString(),
    });
  }

  /** Approved memberships in non-archived studies for a page of users, in 1 query. */
  private async userMapper(rows: UserRow[]): Promise<(u: UserRow) => AdminUser> {
    const counts = await this.db.client.membership.groupBy({
      by: ['userId'],
      where: {
        userId: { in: rows.map((r) => r.id) },
        status: 'approved',
        study: { status: { not: 'archived' } },
      },
      _count: { _all: true },
    });
    const countBy = new Map(counts.map((c) => [c.userId, c._count._all]));
    return (u) => ({
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      avatarUrl: u.avatarUrl,
      role: u.role,
      suspendedAt: u.suspendedAt?.toISOString() ?? null,
      studyCount: countBy.get(u.id) ?? 0,
      createdAt: u.createdAt.toISOString(),
    });
  }
}
