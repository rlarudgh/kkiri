import { displayStreak, type StreakState } from '@kkiri/domain';
import type { Streak } from '@kkiri/schema';

export interface User {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  timezone: string;
  createdAt: Date;
}

/** Who a GitHub login says the user is. */
export interface GithubIdentity {
  githubId: bigint;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export type ProfilePatch = Partial<Pick<User, 'displayName' | 'timezone'>>;

/**
 * The streak as shown today: a streak whose last active day is before yesterday reads as 0,
 * even though the stored row only resets on the next check-in.
 */
export function visibleStreak(stored: StreakState | null, today: string): Streak {
  const state = stored ?? { current: 0, longest: 0, lastActiveDate: null };
  return {
    current: displayStreak(state, today),
    longest: state.longest,
    lastActiveDate: state.lastActiveDate,
  };
}
