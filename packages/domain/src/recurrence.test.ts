import { describe, expect, it } from 'vitest';
import { expandRecurrence } from './recurrence';

const rule = {
  weekdays: [2, 4],
  startTime: '20:00',
  durationMin: 120,
  startsOn: '2026-12-15',
  until: null,
};

describe('expandRecurrence', () => {
  it('creates Tuesday and Thursday sessions in Seoul time', () => {
    const out = expandRecurrence(rule, 'Asia/Seoul', '2026-12-14', '2026-12-20');
    expect(out.map((o) => o.startsAt.toISOString())).toEqual([
      '2026-12-15T11:00:00.000Z',
      '2026-12-17T11:00:00.000Z',
    ]);
    expect(out[0]!.endsAt.toISOString()).toBe('2026-12-15T13:00:00.000Z');
  });

  it('respects startsOn and until', () => {
    const out = expandRecurrence(
      { ...rule, startsOn: '2026-12-16', until: '2026-12-22' },
      'Asia/Seoul',
      '2026-12-01',
      '2026-12-31',
    );
    expect(out.map((o) => o.startsAt.toISOString().slice(0, 10))).toEqual([
      '2026-12-17',
      '2026-12-22',
    ]);
  });

  it('keeps the same local time across DST', () => {
    const out = expandRecurrence(
      { ...rule, weekdays: [6], startsOn: '2026-03-01' },
      'America/New_York',
      '2026-03-01',
      '2026-03-15',
    );
    expect(out.map((o) => o.startsAt.toISOString())).toEqual([
      '2026-03-08T01:00:00.000Z', // Sat Mar 7, 20:00 EST
      '2026-03-15T00:00:00.000Z', // Sat Mar 14, 20:00 EDT
    ]);
  });

  it('returns nothing for an empty window', () => {
    expect(expandRecurrence(rule, 'Asia/Seoul', '2026-12-20', '2026-12-14')).toEqual([]);
  });
});
