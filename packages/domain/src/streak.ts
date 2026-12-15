import { addDays, type LocalDateString } from './time';

export interface StreakState {
  current: number;
  longest: number;
  lastActiveDate: LocalDateString | null;
}

/**
 * Streak after the user is active on `today` (a date in the user's timezone).
 * O(1): looks only at the previous state, never at the full history.
 * - active yesterday → current + 1
 * - already active today (or today is earlier after a timezone change) → unchanged
 * - otherwise (gap, first activity, or clock moved backwards) → 1
 */
export function nextStreak(prev: StreakState, today: LocalDateString): StreakState {
  // Same day, or "today" is earlier because the user moved timezone west: nothing to add.
  if (prev.lastActiveDate !== null && today <= prev.lastActiveDate) return prev;
  const continues = prev.lastActiveDate !== null && addDays(prev.lastActiveDate, 1) === today;
  const current = continues ? prev.current + 1 : 1;
  return { current, longest: Math.max(prev.longest, current), lastActiveDate: today };
}

/** Streak to display: a streak whose last day is before yesterday has already broken. */
export function displayStreak(state: StreakState, today: LocalDateString): number {
  if (state.lastActiveDate === null) return 0;
  return state.lastActiveDate >= addDays(today, -1) ? state.current : 0;
}
