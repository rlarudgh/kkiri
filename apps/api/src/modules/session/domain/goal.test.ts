import { describe, expect, it } from 'vitest';
import type { DomainError } from '../../../shared/domain/domain-error';
import { Goal, MAX_GOALS_PER_USER } from './goal';
import { Recurrence } from './recurrence';

const NOW = new Date('2026-12-15T12:00:00.000Z');
const make = (doneAt: Date | null = null) =>
  Goal.restore({
    id: 'g',
    sessionId: 's',
    userId: 'u',
    content: '테스트 작성',
    position: 0,
    doneAt,
    version: 1,
    deletedAt: null,
    createdAt: new Date(0),
  });

const code = (fn: () => void) => {
  try {
    fn();
  } catch (e) {
    return (e as DomainError).code;
  }
  return null;
};

describe('Goal', () => {
  it('caps live goals per member', () => {
    expect(code(() => Goal.assertRoomForAnother(MAX_GOALS_PER_USER - 1))).toBeNull();
    expect(code(() => Goal.assertRoomForAnother(MAX_GOALS_PER_USER))).toBe('VALIDATION_FAILED');
  });

  it('only lets the author change it', () => {
    expect(code(() => make().assertOwnedBy('u'))).toBeNull();
    expect(code(() => make().assertOwnedBy('other'))).toBe('FORBIDDEN');
  });

  it('keeps the first completion time and counts only the first completion', () => {
    const g = make();
    expect(g.completes({ done: true })).toBe(true);
    g.edit({ done: true }, 2, NOW);
    expect(g.completes({ done: true })).toBe(false);
    g.edit({ done: true, content: '테스트 더 작성' }, 3, new Date(NOW.getTime() + 1000));
    expect(g.snapshot()).toMatchObject({ doneAt: NOW, version: 3, content: '테스트 더 작성' });
    g.edit({ done: false, position: 2 }, 4, NOW);
    expect(g.snapshot()).toMatchObject({ doneAt: null, position: 2, version: 4 });
    g.edit({}, 5, NOW);
    expect(g.snapshot()).toMatchObject({ doneAt: null, content: '테스트 더 작성', version: 5 });
  });

  it('turns into a versioned tombstone when removed', () => {
    const g = make();
    g.remove(7, NOW);
    expect(g.isDeleted).toBe(true);
    expect(g.snapshot()).toMatchObject({ deletedAt: NOW, version: 7 });
    expect([g.id, g.sessionId]).toEqual(['g', 's']);
  });
});

describe('Recurrence', () => {
  it('normalizes weekdays and lists future occurrences in the study timezone', () => {
    const draft = Recurrence.draft({
      studyId: 's',
      weekdays: [3, 1, 3],
      startTime: '20:00',
      durationMin: 90,
      startsOn: '2026-12-14',
      until: null,
    });
    expect(draft.weekdays).toEqual([1, 3]);
    const rule = Recurrence.restore({ id: 'r', ...draft });
    const next = rule.upcoming('Asia/Seoul', new Date('2026-12-15T00:00:00.000Z'));
    // Tuesday 2026-12-15 → first is Wednesday 12-16 20:00 KST = 11:00Z, 90 minutes long.
    expect(next[0]).toEqual({
      startsAt: new Date('2026-12-16T11:00:00.000Z'),
      endsAt: new Date('2026-12-16T12:30:00.000Z'),
    });
    expect(next.every((o) => o.startsAt > new Date('2026-12-15T00:00:00.000Z'))).toBe(true);
    expect([rule.id, rule.studyId]).toEqual(['r', 's']);
  });
});
