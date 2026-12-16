import { Injectable } from '@nestjs/common';
import { nextStreak, toLocalDate } from '@kkiri/domain';
import type { Streak } from '@kkiri/schema';
import { ActivityRepository } from '../domain/repositories';

/**
 * Heatmap and streak bookkeeping. Always called inside the caller's unit of work so activity
 * commits together with the check-in or goal change that caused it.
 */
@Injectable()
export class ActivityService {
  constructor(private readonly activity: ActivityRepository) {}

  /** A completed goal: +1 on the heatmap. */
  async recordGoalDone(userId: string, at: Date, timezone: string): Promise<void> {
    await this.activity.bump(userId, toLocalDate(at, timezone));
  }

  /** A check-in: +1 on the heatmap and the streak moves (O(1) from the previous state). */
  async recordCheckIn(
    userId: string,
    at: Date,
    timezone: string,
  ): Promise<Omit<Streak, 'lastActiveDate'>> {
    const today = toLocalDate(at, timezone);
    await this.activity.bump(userId, today);
    const prev = await this.activity.lockStreak(userId);
    const next = nextStreak(prev, today);
    if (next !== prev) await this.activity.saveStreak(userId, next);
    return { current: next.current, longest: next.longest };
  }
}
