import { describe, expect, it } from 'vitest';
import { addDays, timezoneOffsetMs, toLocalDate, weekdayOf, zonedTimeToUtc } from './time';

describe('toLocalDate', () => {
  it("uses the user's timezone, not UTC", () => {
    const instant = new Date('2026-12-15T15:30:00Z'); // 00:30 next day in Seoul
    expect(toLocalDate(instant, 'UTC')).toBe('2026-12-15');
    expect(toLocalDate(instant, 'Asia/Seoul')).toBe('2026-12-16');
    expect(toLocalDate(instant, 'America/Los_Angeles')).toBe('2026-12-15');
  });
});

describe('timezoneOffsetMs', () => {
  it('returns +9h for Seoul and follows DST in New York', () => {
    expect(timezoneOffsetMs(new Date('2026-06-01T00:00:00Z'), 'Asia/Seoul')).toBe(9 * 3600_000);
    expect(timezoneOffsetMs(new Date('2026-01-15T12:00:00Z'), 'America/New_York')).toBe(
      -5 * 3600_000,
    );
    expect(timezoneOffsetMs(new Date('2026-07-15T12:00:00Z'), 'America/New_York')).toBe(
      -4 * 3600_000,
    );
  });
});

describe('addDays / weekdayOf', () => {
  it('crosses month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });
  it('returns 0 for Sunday', () => {
    expect(weekdayOf('2026-12-13')).toBe(0);
    expect(weekdayOf('2026-12-15')).toBe(2);
  });
  it('rejects malformed dates', () => {
    expect(() => addDays('2026/12/15', 1)).toThrow(RangeError);
  });
});

describe('zonedTimeToUtc', () => {
  it('converts Seoul wall-clock time', () => {
    expect(zonedTimeToUtc('2026-12-15', '20:00', 'Asia/Seoul').toISOString()).toBe(
      '2026-12-15T11:00:00.000Z',
    );
  });
  it('keeps the local time across New York DST', () => {
    expect(zonedTimeToUtc('2026-03-07', '20:00', 'America/New_York').toISOString()).toBe(
      '2026-03-08T01:00:00.000Z',
    );
    expect(zonedTimeToUtc('2026-03-09', '20:00', 'America/New_York').toISOString()).toBe(
      '2026-03-10T00:00:00.000Z',
    );
  });
  it('moves a skipped time forward on the spring-forward day', () => {
    // 2026-03-08 02:30 does not exist in New York
    expect(zonedTimeToUtc('2026-03-08', '02:30', 'America/New_York').toISOString()).toBe(
      '2026-03-08T07:30:00.000Z',
    );
  });
  it('resolves times just after the spring-forward jump', () => {
    expect(zonedTimeToUtc('2026-03-08', '03:30', 'America/New_York').toISOString()).toBe(
      '2026-03-08T07:30:00.000Z',
    );
  });
  it('rejects malformed times', () => {
    expect(() => zonedTimeToUtc('2026-03-08', '2:30', 'UTC')).toThrow(RangeError);
  });
});
