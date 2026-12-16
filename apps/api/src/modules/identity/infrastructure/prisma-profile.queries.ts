import { Injectable } from '@nestjs/common';
import type { StreakState } from '@kkiri/domain';
import type { DailyActivity } from '@kkiri/schema';
import type { UserStreak } from '../../../generated/prisma/client';
import { toLocalDateString } from '../../../shared/infrastructure/dates';
import { PrismaDb } from '../../../shared/infrastructure/prisma-unit-of-work';
import { ProfileQueries, type UserWithStreak } from '../application/ports/profile.queries';
import { toUser } from './prisma-user.repository';

const toStreak = (row: UserStreak | null): StreakState | null =>
  row
    ? {
        current: row.current,
        longest: row.longest,
        lastActiveDate: row.lastActiveDate ? toLocalDateString(row.lastActiveDate) : null,
      }
    : null;

@Injectable()
export class PrismaProfileQueries extends ProfileQueries {
  constructor(private readonly db: PrismaDb) {
    super();
  }

  async me(userId: string): Promise<UserWithStreak | null> {
    const row = await this.db.client.user.findUnique({
      where: { id: userId },
      include: { streak: true },
    });
    return row ? { user: toUser(row), streak: toStreak(row.streak) } : null;
  }

  async profile(username: string) {
    const row = await this.db.client.user.findUnique({
      where: { username },
      include: {
        streak: true,
        memberships: {
          where: { status: 'approved', study: { status: { not: 'archived' } } },
          include: { study: { select: { slug: true, title: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!row) return null;
    return {
      user: toUser(row),
      streak: toStreak(row.streak),
      studies: row.memberships.map((m) => m.study),
    };
  }

  async activity(username: string, year: number): Promise<DailyActivity[] | null> {
    const user = await this.db.client.user.findUnique({
      where: { username },
      select: { id: true },
    });
    if (!user) return null;
    const rows = await this.db.client.dailyActivity.findMany({
      where: {
        userId: user.id,
        date: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) },
      },
      orderBy: { date: 'asc' },
    });
    return rows.map((r) => ({ date: toLocalDateString(r.date), count: r.count }));
  }
}
