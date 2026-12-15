import { describe, expect, it } from 'vitest';
import { displayStreak, nextStreak, type StreakState } from './streak';
import { toLocalDate } from './time';

const state = (current: number, longest: number, lastActiveDate: string | null): StreakState => ({
  current,
  longest,
  lastActiveDate,
});

describe('nextStreak', () => {
  it('starts at 1 on first activity', () => {
    expect(nextStreak(state(0, 0, null), '2026-12-15')).toEqual(state(1, 1, '2026-12-15'));
  });

  it('adds one when the last activity was yesterday', () => {
    expect(nextStreak(state(4, 4, '2026-12-14'), '2026-12-15')).toEqual(state(5, 5, '2026-12-15'));
  });

  it('does not change on a second activity the same day', () => {
    const prev = state(5, 7, '2026-12-15');
    expect(nextStreak(prev, '2026-12-15')).toBe(prev);
  });

  it('resets to 1 after a gap but keeps longest', () => {
    expect(nextStreak(state(9, 9, '2026-12-13'), '2026-12-15')).toEqual(state(1, 9, '2026-12-15'));
  });

  it('never goes backwards when the user moves to an earlier timezone', () => {
    const prev = state(3, 3, '2026-12-16');
    expect(nextStreak(prev, '2026-12-15')).toBe(prev);
  });

  it('uses local dates: 23:59 and 00:01 in Seoul are consecutive days', () => {
    const tz = 'Asia/Seoul';
    const d1 = toLocalDate(new Date('2026-12-15T14:59:00Z'), tz); // 23:59 KST
    const d2 = toLocalDate(new Date('2026-12-15T15:01:00Z'), tz); // 00:01 KST next day
    expect(d1).toBe('2026-12-15');
    expect(d2).toBe('2026-12-16');
    expect(nextStreak(nextStreak(state(0, 0, null), d1), d2).current).toBe(2);
  });

  it('counts days correctly over a 23-hour DST day', () => {
    const tz = 'America/New_York';
    const sat = toLocalDate(new Date('2026-03-08T04:00:00Z'), tz); // Sat 23:00 EST
    const sun = toLocalDate(new Date('2026-03-09T03:30:00Z'), tz); // Sun 23:30 EDT
    expect([sat, sun]).toEqual(['2026-03-07', '2026-03-08']);
    expect(nextStreak(state(1, 1, sat), sun).current).toBe(2);
  });

  it('crosses year boundaries', () => {
    expect(nextStreak(state(2, 2, '2026-12-31'), '2027-01-01').current).toBe(3);
  });
});

describe('displayStreak', () => {
  it('shows the streak while today or yesterday is covered', () => {
    expect(displayStreak(state(3, 3, '2026-12-15'), '2026-12-15')).toBe(3);
    expect(displayStreak(state(3, 3, '2026-12-14'), '2026-12-15')).toBe(3);
  });
  it('shows 0 once the streak is broken or never started', () => {
    expect(displayStreak(state(3, 3, '2026-12-13'), '2026-12-15')).toBe(0);
    expect(displayStreak(state(0, 0, null), '2026-12-15')).toBe(0);
  });
});
