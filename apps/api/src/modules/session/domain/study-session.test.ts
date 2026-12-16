import { describe, expect, it } from 'vitest';
import type { DomainError } from '../../../shared/domain/domain-error';
import { StudySession, TOMBSTONE_RETENTION_MS } from './study-session';

const START = new Date('2026-12-15T11:00:00.000Z');
const END = new Date('2026-12-15T13:00:00.000Z');
const at = (ms: number) => new Date(START.getTime() + ms);
const make = (canceledAt: Date | null = null) =>
  StudySession.restore({
    id: 'x',
    studyId: 's',
    recurrenceId: null,
    startsAt: START,
    endsAt: END,
    canceledAt,
    goalVersion: 3,
  });

const code = (fn: () => void) => {
  try {
    fn();
  } catch (e) {
    return (e as DomainError).code;
  }
  return null;
};

describe('StudySession', () => {
  it('rejects windows that end before they start', () => {
    expect(code(() => StudySession.assertValidWindow(END, START))).toBe('VALIDATION_FAILED');
    expect(code(() => StudySession.assertValidWindow(START, START))).toBe('VALIDATION_FAILED');
    expect(code(() => StudySession.assertValidWindow(START, END))).toBeNull();
  });

  it('reschedules against the stored times and toggles cancellation idempotently', () => {
    const s = make();
    expect(code(() => s.reschedule({ endsAt: at(-1) }, START))).toBe('VALIDATION_FAILED');
    s.reschedule({ canceled: true }, at(5));
    s.reschedule({ canceled: true }, at(9));
    expect(s.snapshot().canceledAt).toEqual(at(5));
    s.reschedule({ startsAt: at(60_000) }, at(10));
    expect(s.snapshot()).toMatchObject({ startsAt: at(60_000), canceledAt: at(5) });
    s.reschedule({ canceled: false }, at(11));
    expect(s.snapshot().canceledAt).toBeNull();
  });

  it('opens check-in 10 minutes before the start until the end', () => {
    const s = make();
    expect(code(() => s.assertCheckInOpen(at(-11 * 60_000)))).toBe('CHECK_IN_WINDOW_CLOSED');
    expect(code(() => s.assertCheckInOpen(at(-10 * 60_000)))).toBeNull();
    expect(code(() => s.assertCheckInOpen(at(3 * 3_600_000)))).toBe('CHECK_IN_WINDOW_CLOSED');
  });

  it('locks goals 24h after the end and immediately when canceled', () => {
    expect(code(() => make().assertGoalsEditable(new Date(END.getTime() + 3_600_000)))).toBeNull();
    expect(code(() => make().assertGoalsEditable(new Date(END.getTime() + 25 * 3_600_000)))).toBe(
      'SESSION_LOCKED',
    );
    expect(code(() => make(START).assertGoalsEditable(START))).toBe('SESSION_LOCKED');
  });

  it('knows when tombstones may already be purged', () => {
    const s = make();
    expect(s.tombstonesMayBeGone(new Date(END.getTime() + TOMBSTONE_RETENTION_MS))).toBe(false);
    expect(s.tombstonesMayBeGone(new Date(END.getTime() + TOMBSTONE_RETENTION_MS + 1))).toBe(true);
    expect([s.id, s.studyId, s.goalVersion]).toEqual(['x', 's', 3]);
  });
});
