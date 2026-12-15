import type { Goal } from '@kkiri/schema';

/** Builds a goal for tests. */
export function goal(id: string, version: number, extra: Partial<Goal> = {}): Goal {
  return {
    id,
    sessionId: 's1',
    userId: 'u1',
    content: `goal ${id}`,
    position: 0,
    doneAt: null,
    version,
    createdAt: '2026-12-15T11:00:00.000Z',
    ...extra,
  };
}
