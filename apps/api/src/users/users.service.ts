import { Inject, Injectable } from '@nestjs/common';
import { displayStreak, toLocalDate } from '@kkiri/domain';
import type { DailyActivity, Me, PublicProfile, Streak, UpdateMeInput } from '@kkiri/schema';
import { notFound } from '../common/app-error';
import { toLocalDateString, toPublicUser } from '../common/serialize';
import type { User, UserStreak } from '../generated/prisma/client';
import { CLOCK, type Clock } from '../infra/clock';
import { PrismaService } from '../infra/prisma.service';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  private streak(user: User, row: UserStreak | null): Streak {
    const lastActiveDate = row?.lastActiveDate ? toLocalDateString(row.lastActiveDate) : null;
    const today = toLocalDate(this.clock.now(), user.timezone);
    return {
      current: displayStreak(
        { current: row?.current ?? 0, longest: row?.longest ?? 0, lastActiveDate },
        today,
      ),
      longest: row?.longest ?? 0,
      lastActiveDate,
    };
  }

  async me(userId: string): Promise<Me> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { streak: true },
    });
    if (!user) throw notFound('User');
    return {
      ...toPublicUser(user),
      timezone: user.timezone,
      streak: this.streak(user, user.streak),
      createdAt: user.createdAt.toISOString(),
    };
  }

  async update(userId: string, input: UpdateMeInput): Promise<Me> {
    await this.prisma.user.update({ where: { id: userId }, data: input });
    return this.me(userId);
  }

  async profile(username: string): Promise<PublicProfile> {
    const user = await this.prisma.user.findUnique({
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
    if (!user) throw notFound('User');
    return {
      ...toPublicUser(user),
      streak: this.streak(user, user.streak),
      studies: user.memberships.map((m) => m.study),
    };
  }

  async activity(username: string, year: number): Promise<DailyActivity[]> {
    const user = await this.prisma.user.findUnique({ where: { username }, select: { id: true } });
    if (!user) throw notFound('User');
    const rows = await this.prisma.dailyActivity.findMany({
      where: {
        userId: user.id,
        date: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) },
      },
      orderBy: { date: 'asc' },
    });
    return rows.map((r) => ({ date: toLocalDateString(r.date), count: r.count }));
  }
}
