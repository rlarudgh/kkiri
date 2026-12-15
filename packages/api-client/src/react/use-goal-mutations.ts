import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Goal, GoalMutationResult } from '@kkiri/schema';
import { patchGoal, reconcileMutation, restoreGoal, type GoalBoard } from '../board';
import { newIdempotencyKey, type ApiClient } from '../client';
import { queryKeys } from '../keys';

type Ctx = { goalId: string; previous: Goal | undefined };

function useBoardCache(sessionId: string) {
  const qc = useQueryClient();
  const key = queryKeys.goalBoard(sessionId);
  return {
    qc,
    key,
    get: () => qc.getQueryData<GoalBoard>(key),
    set: (fn: (b: GoalBoard) => GoalBoard) =>
      qc.setQueryData<GoalBoard>(key, (b) => (b ? fn(b) : b)),
    /** Applies the server result; if versions were skipped, refetches via the realtime binder. */
    settle: (res: GoalMutationResult, tempId?: string) => {
      let needsSync = false;
      qc.setQueryData<GoalBoard>(key, (b) => {
        if (!b) return b;
        const base = tempId ? restoreGoal(b, tempId, undefined) : b;
        const r = reconcileMutation(base, res);
        needsSync = r.needsSync;
        return r.board;
      });
      if (needsSync) void qc.invalidateQueries({ queryKey: queryKeys.sessionRoom(sessionId) });
    },
  };
}

/** Adds a goal with an optimistic placeholder that is swapped for the server's goal. */
export function useAddGoal(api: ApiClient, sessionId: string, userId: string) {
  const cache = useBoardCache(sessionId);
  return useMutation({
    mutationFn: ({ content }: { content: string; tempId: string }) =>
      api.goals.create(sessionId, { content }, newIdempotencyKey()),
    onMutate: async ({ content, tempId }) => {
      await cache.qc.cancelQueries({ queryKey: cache.key });
      const mine = [...(cache.get()?.goals.values() ?? [])].filter((g) => g.userId === userId);
      const temp: Goal = {
        id: tempId,
        sessionId,
        userId,
        content,
        position: mine.length,
        doneAt: null,
        version: -1,
        createdAt: new Date().toISOString(),
      };
      cache.set((b) => ({ goals: new Map(b.goals).set(tempId, temp), version: b.version }));
      return { goalId: tempId, previous: undefined } satisfies Ctx;
    },
    onError: (_e, _v, ctx) => ctx && cache.set((b) => restoreGoal(b, ctx.goalId, undefined)),
    onSuccess: (res, vars) => cache.settle(res, vars.tempId),
  });
}

function useGoalPatch<V extends { goalId: string }>(
  api: ApiClient,
  sessionId: string,
  call: (v: V) => Promise<GoalMutationResult>,
  optimistic: (g: Goal, v: V) => Goal | null,
) {
  const cache = useBoardCache(sessionId);
  return useMutation({
    mutationFn: call,
    onMutate: async (v: V): Promise<Ctx> => {
      await cache.qc.cancelQueries({ queryKey: cache.key });
      const previous = cache.get()?.goals.get(v.goalId);
      cache.set((b) => patchGoal(b, v.goalId, (g) => optimistic(g, v)));
      return { goalId: v.goalId, previous };
    },
    // Roll back only this goal so changes from other members that arrived meanwhile survive.
    onError: (_e, _v, ctx) => ctx && cache.set((b) => restoreGoal(b, ctx.goalId, ctx.previous)),
    onSuccess: (res) => cache.settle(res),
  });
}

export const useToggleGoal = (api: ApiClient, sessionId: string) =>
  useGoalPatch<{ goalId: string; done: boolean }>(
    api,
    sessionId,
    (v) => api.goals.update(v.goalId, { done: v.done }),
    (g, v) => ({ ...g, doneAt: v.done ? new Date().toISOString() : null }),
  );

export const useEditGoal = (api: ApiClient, sessionId: string) =>
  useGoalPatch<{ goalId: string; content: string }>(
    api,
    sessionId,
    (v) => api.goals.update(v.goalId, { content: v.content }),
    (g, v) => ({ ...g, content: v.content }),
  );

export const useDeleteGoal = (api: ApiClient, sessionId: string) =>
  useGoalPatch<{ goalId: string }>(
    api,
    sessionId,
    (v) => api.goals.remove(v.goalId),
    () => null,
  );
