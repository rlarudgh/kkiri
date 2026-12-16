import type { StreakState } from '@kkiri/domain';
import type { DailyActivity } from '@kkiri/schema';
import type { User } from '../../domain/user';

export interface UserWithStreak {
  user: User;
  streak: StreakState | null;
}

/** Read model for "me" and public profile pages. */
export abstract class ProfileQueries {
  abstract me(userId: string): Promise<UserWithStreak | null>;
  abstract profile(
    username: string,
  ): Promise<(UserWithStreak & { studies: { slug: string; title: string }[] }) | null>;
  /** Heatmap cells of one year; null when the user does not exist. */
  abstract activity(username: string, year: number): Promise<DailyActivity[] | null>;
}
