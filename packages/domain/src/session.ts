export interface SessionTimes {
  startsAt: Date;
  endsAt: Date;
  canceledAt: Date | null;
}

export type SessionStatus = 'scheduled' | 'open' | 'live' | 'ended' | 'canceled';

/** Check-in opens this long before the session starts. */
export const CHECK_IN_OPENS_BEFORE_MS = 10 * 60_000;
/** Goals stay editable this long after the session ends (time to write a retro). */
export const GOAL_EDIT_GRACE_MS = 24 * 60 * 60_000;

/** Lifecycle state of a session at `now`. */
export function getSessionStatus(s: SessionTimes, now: Date): SessionStatus {
  if (s.canceledAt) return 'canceled';
  const t = now.getTime();
  if (t > s.endsAt.getTime()) return 'ended';
  if (t >= s.startsAt.getTime()) return 'live';
  if (t >= s.startsAt.getTime() - CHECK_IN_OPENS_BEFORE_MS) return 'open';
  return 'scheduled';
}

/** Check-in is allowed from 10 minutes before start until the end (inclusive). */
export function canCheckIn(s: SessionTimes, now: Date): boolean {
  const status = getSessionStatus(s, now);
  return status === 'open' || status === 'live';
}

/** Goals can be changed until 24h after the session ends, unless canceled. */
export function canEditGoals(s: SessionTimes, now: Date): boolean {
  if (s.canceledAt) return false;
  return now.getTime() <= s.endsAt.getTime() + GOAL_EDIT_GRACE_MS;
}
