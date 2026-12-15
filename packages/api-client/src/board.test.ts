import { describe, expect, it } from 'vitest';
import {
  applyChange,
  applySync,
  boardFromSnapshot,
  patchGoal,
  reconcileMutation,
  restoreGoal,
  sortedGoals,
} from './board';
import { goal } from './test-utils';

const board = boardFromSnapshot([goal('a', 1), goal('b', 2)], 2);

describe('applyChange', () => {
  it('applies the next version', () => {
    const r = applyChange(board, 3, { type: 'upsert', goal: goal('c', 3) });
    expect(r.kind).toBe('applied');
    if (r.kind === 'applied') {
      expect(r.board.version).toBe(3);
      expect(r.board.goals.has('c')).toBe(true);
    }
  });

  it('ignores old or duplicate versions', () => {
    expect(applyChange(board, 2, { type: 'upsert', goal: goal('x', 2) })).toEqual({
      kind: 'stale',
    });
    expect(
      applyChange(board, 1, { type: 'delete', goalId: 'a', userId: 'u1', version: 1 }),
    ).toEqual({ kind: 'stale' });
  });

  it('detects gaps', () => {
    expect(applyChange(board, 5, { type: 'upsert', goal: goal('x', 5) })).toEqual({
      kind: 'gap',
      from: 2,
    });
  });

  it('applies deletes', () => {
    const r = applyChange(board, 3, { type: 'delete', goalId: 'a', userId: 'u1', version: 3 });
    expect(r.kind === 'applied' && r.board.goals.has('a')).toBe(false);
  });

  it('does not mutate the original board', () => {
    applyChange(board, 3, { type: 'upsert', goal: goal('c', 3) });
    expect(board.goals.size).toBe(2);
  });
});

describe('applySync', () => {
  it('replaces everything on snapshot', () => {
    const b = applySync(board, { mode: 'snapshot', goals: [goal('z', 9)], version: 9 });
    expect([...b.goals.keys()]).toEqual(['z']);
    expect(b.version).toBe(9);
  });

  it('merges deltas including deletes', () => {
    const b = applySync(board, {
      mode: 'delta',
      version: 4,
      changes: [
        { type: 'upsert', goal: goal('a', 3, { doneAt: '2026-12-15T12:00:00.000Z' }) },
        { type: 'delete', goalId: 'b', userId: 'u1', version: 4 },
      ],
    });
    expect(b.version).toBe(4);
    expect(b.goals.get('a')?.doneAt).not.toBeNull();
    expect(b.goals.has('b')).toBe(false);
  });

  it('works without an existing board and never lowers the version', () => {
    expect(applySync(undefined, { mode: 'delta', changes: [], version: 3 }).version).toBe(3);
    expect(applySync(board, { mode: 'delta', changes: [], version: 1 }).version).toBe(2);
  });
});

describe('optimistic helpers', () => {
  it('patches a goal without changing the version', () => {
    const b = patchGoal(board, 'a', (g) => ({ ...g, content: 'edited' }));
    expect(b.goals.get('a')?.content).toBe('edited');
    expect(b.version).toBe(2);
  });

  it('removes a goal when the patch returns null and ignores unknown ids', () => {
    expect(patchGoal(board, 'a', () => null).goals.has('a')).toBe(false);
    expect(patchGoal(board, 'nope', () => null)).toBe(board);
  });

  it('restores only the given goal', () => {
    const withOther = applyChange(board, 3, { type: 'upsert', goal: goal('c', 3) });
    if (withOther.kind !== 'applied') throw new Error('setup');
    const edited = patchGoal(withOther.board, 'a', (g) => ({ ...g, content: 'edited' }));
    const restored = restoreGoal(edited, 'a', board.goals.get('a'));
    expect(restored.goals.get('a')?.content).toBe('goal a');
    expect(restored.goals.has('c')).toBe(true);
    expect(restoreGoal(edited, 'temp', undefined).goals.has('temp')).toBe(false);
  });
});

describe('reconcileMutation', () => {
  it('applies the next version', () => {
    const r = reconcileMutation(board, {
      version: 3,
      change: { type: 'upsert', goal: goal('c', 3) },
    });
    expect(r).toMatchObject({ needsSync: false });
    expect(r.board.version).toBe(3);
  });

  it('keeps the board when the broadcast already arrived', () => {
    const r = reconcileMutation(board, {
      version: 2,
      change: { type: 'upsert', goal: goal('b', 2) },
    });
    expect(r.board).toBe(board);
    expect(r.needsSync).toBe(false);
  });

  it('applies the change but asks for a sync on gaps', () => {
    const r = reconcileMutation(board, {
      version: 6,
      change: { type: 'upsert', goal: goal('c', 6) },
    });
    expect(r.needsSync).toBe(true);
    expect(r.board.goals.has('c')).toBe(true);
    expect(r.board.version).toBe(2);
  });
});

describe('sortedGoals', () => {
  it('orders by user, position, then creation time', () => {
    const b = boardFromSnapshot(
      [
        goal('1', 1, { userId: 'u2', position: 0 }),
        goal('2', 1, { userId: 'u1', position: 1 }),
        goal('3', 1, { userId: 'u1', position: 0, createdAt: '2026-12-15T12:00:00.000Z' }),
        goal('4', 1, { userId: 'u1', position: 0, createdAt: '2026-12-15T11:00:00.000Z' }),
      ],
      1,
    );
    expect(sortedGoals(b).map((g) => g.id)).toEqual(['4', '3', '2', '1']);
  });
});
