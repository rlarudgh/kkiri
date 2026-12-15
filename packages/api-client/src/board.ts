import type { Goal, GoalChange, GoalSync } from '@kkiri/schema';

/** Client-side goal board: latest goals by id and the last applied server version. */
export interface GoalBoard {
  goals: ReadonlyMap<string, Goal>;
  version: number;
}

export type ApplyResult =
  | { kind: 'applied'; board: GoalBoard }
  /** version <= board.version: already have it (e.g. our own mutation echoed back). */
  | { kind: 'stale' }
  /** Missed one or more versions: fetch changes since `from`. */
  | { kind: 'gap'; from: number };

export function boardFromSnapshot(goals: Goal[], version: number): GoalBoard {
  return { goals: new Map(goals.map((g) => [g.id, g])), version };
}

function applyUnchecked(goals: Map<string, Goal>, change: GoalChange): void {
  if (change.type === 'upsert') goals.set(change.goal.id, change.goal);
  else goals.delete(change.goalId);
}

/** Applies one broadcast change only if it is exactly the next version. */
export function applyChange(board: GoalBoard, version: number, change: GoalChange): ApplyResult {
  if (version <= board.version) return { kind: 'stale' };
  if (version > board.version + 1) return { kind: 'gap', from: board.version };
  const goals = new Map(board.goals);
  applyUnchecked(goals, change);
  return { kind: 'applied', board: { goals, version } };
}

/** Merges a delta or snapshot response (from REST or a room:join ack). */
export function applySync(board: GoalBoard | undefined, sync: GoalSync): GoalBoard {
  if (sync.mode === 'snapshot') return boardFromSnapshot(sync.goals, sync.version);
  const goals = new Map(board?.goals ?? []);
  for (const change of sync.changes) applyUnchecked(goals, change);
  return { goals, version: Math.max(board?.version ?? 0, sync.version) };
}

/**
 * Applies a single goal locally without touching the version.
 * Used for optimistic updates; the server's response or broadcast confirms it later.
 */
export function patchGoal(
  board: GoalBoard,
  goalId: string,
  patch: (g: Goal) => Goal | null,
): GoalBoard {
  const current = board.goals.get(goalId);
  if (!current) return board;
  const goals = new Map(board.goals);
  const next = patch(current);
  if (next) goals.set(goalId, next);
  else goals.delete(goalId);
  return { goals, version: board.version };
}

/** Restores one goal to an earlier value (rollback), leaving other members' changes intact. */
export function restoreGoal(
  board: GoalBoard,
  goalId: string,
  previous: Goal | undefined,
): GoalBoard {
  const goals = new Map(board.goals);
  if (previous) goals.set(goalId, previous);
  else goals.delete(goalId);
  return { goals, version: board.version };
}

/** Goals in display order: by owner, then position, then creation time. */
export function sortedGoals(board: GoalBoard): Goal[] {
  return [...board.goals.values()].sort(
    (a, b) =>
      a.userId.localeCompare(b.userId) ||
      a.position - b.position ||
      a.createdAt.localeCompare(b.createdAt),
  );
}

/**
 * Applies our own mutation's server response.
 * If versions were skipped (others changed things we have not seen yet), the change is still
 * applied but the version is kept, and `needsSync` tells the caller to fetch the missing delta.
 */
export function reconcileMutation(
  board: GoalBoard,
  result: { version: number; change: GoalChange },
): { board: GoalBoard; needsSync: boolean } {
  const r = applyChange(board, result.version, result.change);
  if (r.kind === 'applied') return { board: r.board, needsSync: false };
  if (r.kind === 'stale') return { board, needsSync: false };
  const goals = new Map(board.goals);
  applyUnchecked(goals, result.change);
  return { board: { goals, version: board.version }, needsSync: true };
}
