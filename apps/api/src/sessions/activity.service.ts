import { Injectable } from '@nestjs/common';
import { nextStreak, toLocalDate } from '@kkiri/domain';
import { fromLocalDateString, toLocalDateString } from '../common/serialize';
import type { Prisma } from '../generated/prisma/client';

type Tx = Prisma.TransactionClient;

/**
 * Contribution heatmap and streak bookkeeping, always inside the caller's transaction.
 * Streaks update in O(1) from the previous row instead of scanning history (docs/04-data-model.md).
 */
@Injectable()
export class ActivityService {
  /** +1 on the user's local-date cell of the heatmap. */
  async bump(tx: Tx, userId: string, at: Date, timezone: string): Promise<void> {
    const date = fromLocalDateString(toLocalDate(at, timezone));
    await tx.dailyActivity.upsert({
      where: { userId_date: { userId, date } },
      create: { userId, date, count: 1 },
      update: { count: { increment: 1 } },
    });
  }

  /** Check-in: heatmap +1 and streak update, with the streak row locked against concurrent check-ins. */
  async recordCheckIn(tx: Tx, userId: string, at: Date, timezone: string) {
    await this.bump(tx, userId, at, timezone);
    await tx.$executeRaw`INSERT INTO "UserStreak" ("userId") VALUES (${userId}) ON CONFLICT DO NOTHING`;
    const [row] = await tx.$queryRaw<
      { current: number; longest: number; lastActiveDate: Date | null }[]
    >`
      SELECT current, longest, "lastActiveDate" FROM "UserStreak" WHERE "userId" = ${userId} FOR UPDATE`;
    const prev = {
      current: row!.current,
      longest: row!.longest,
      lastActiveDate: row!.lastActiveDate ? toLocalDateString(row!.lastActiveDate) : null,
    };
    const next = nextStreak(prev, toLocalDate(at, timezone));
    if (next !== prev) {
      await tx.userStreak.update({
        where: { userId },
        data: {
          current: next.current,
          longest: next.longest,
          lastActiveDate: fromLocalDateString(next.lastActiveDate!),
        },
      });
    }
    return { current: next.current, longest: next.longest };
  }
}
