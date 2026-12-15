import { describe, expect, it } from 'vitest';
import { canCheckIn, canEditGoals, getSessionStatus } from './session';

const s = {
  startsAt: new Date('2026-12-15T11:00:00Z'),
  endsAt: new Date('2026-12-15T13:00:00Z'),
  canceledAt: null,
};
const at = (iso: string) => new Date(iso);

describe('getSessionStatus', () => {
  it.each([
    ['2026-12-15T10:49:59Z', 'scheduled'],
    ['2026-12-15T10:50:00Z', 'open'],
    ['2026-12-15T11:00:00Z', 'live'],
    ['2026-12-15T13:00:00Z', 'live'],
    ['2026-12-15T13:00:01Z', 'ended'],
  ])('at %s is %s', (iso, status) => {
    expect(getSessionStatus(s, at(iso))).toBe(status);
  });

  it('is canceled regardless of time', () => {
    expect(
      getSessionStatus(
        { ...s, canceledAt: at('2026-12-14T00:00:00Z') },
        at('2026-12-15T11:30:00Z'),
      ),
    ).toBe('canceled');
  });
});

describe('canCheckIn', () => {
  it('opens exactly 10 minutes before start and closes at end', () => {
    expect(canCheckIn(s, at('2026-12-15T10:49:59Z'))).toBe(false);
    expect(canCheckIn(s, at('2026-12-15T10:50:00Z'))).toBe(true);
    expect(canCheckIn(s, at('2026-12-15T13:00:00Z'))).toBe(true);
    expect(canCheckIn(s, at('2026-12-15T13:00:01Z'))).toBe(false);
  });
  it('is closed for canceled sessions', () => {
    expect(
      canCheckIn({ ...s, canceledAt: at('2026-12-14T00:00:00Z') }, at('2026-12-15T11:30:00Z')),
    ).toBe(false);
  });
});

describe('canEditGoals', () => {
  it('allows edits until 24h after the end', () => {
    expect(canEditGoals(s, at('2026-12-14T00:00:00Z'))).toBe(true);
    expect(canEditGoals(s, at('2026-12-16T13:00:00Z'))).toBe(true);
    expect(canEditGoals(s, at('2026-12-16T13:00:01Z'))).toBe(false);
  });
  it('blocks canceled sessions', () => {
    expect(
      canEditGoals({ ...s, canceledAt: at('2026-12-14T00:00:00Z') }, at('2026-12-15T11:30:00Z')),
    ).toBe(false);
  });
});
