import { QueryClient } from '@tanstack/react-query';
import type { GoalSync } from '@kkiri/schema';
import type { GoalChangedEvent, JoinAck } from '@kkiri/realtime';
import { describe, expect, it, vi } from 'vitest';
import { boardFromSnapshot, type GoalBoard } from './board';
import type { ApiClient } from './client';
import { queryKeys } from './keys';
import { bindSessionRealtime, type KkiriSocket } from './realtime';
import { goal } from './test-utils';

type Handler = (...args: never[]) => void;

/** Minimal fake of the Socket.IO client: records emits and lets tests fire events. */
function fakeSocket(ack: JoinAck) {
  const handlers = new Map<string, Set<Handler>>();
  const emitted: { event: string; payload: unknown }[] = [];
  const socket = {
    connected: true,
    on: (e: string, h: Handler) => (handlers.get(e) ?? handlers.set(e, new Set()).get(e)!).add(h),
    off: (e: string, h: Handler) => handlers.get(e)?.delete(h),
    emit: (event: string, payload: unknown, cb?: (a: JoinAck) => void) => {
      emitted.push({ event, payload });
      if (event === 'room:join') cb?.(ack);
    },
  };
  const fire = (e: string, payload: unknown) =>
    handlers.get(e)?.forEach((h) => (h as (p: unknown) => void)(payload));
  return { socket: socket as unknown as KkiriSocket, emitted, fire, handlers };
}

const snapshotAck: JoinAck = {
  ok: true,
  mode: 'snapshot',
  goals: [goal('a', 1)],
  version: 1,
  serverNow: Date.now(),
  presence: [],
  timer: null,
};

const changed = (version: number, id: string): GoalChangedEvent => ({
  sessionId: 's1',
  version,
  sentAt: Date.now(),
  change: { type: 'upsert', goal: goal(id, version) },
});

function setup(ack: JoinAck = snapshotAck, goals?: (since?: number) => Promise<GoalSync>) {
  const qc = new QueryClient();
  const api = {
    sessions: { goals: vi.fn(goals ?? (async () => ({ mode: 'delta', changes: [], version: 0 }))) },
  };
  const s = fakeSocket(ack);
  const onLatency = vi.fn();
  const onJoin = vi.fn();
  const onJoinFailed = vi.fn();
  const unbind = bindSessionRealtime(s.socket, qc, api as unknown as ApiClient, 's1', {
    onLatency,
    onJoin,
    onJoinFailed,
  });
  const board = () => qc.getQueryData<GoalBoard>(queryKeys.goalBoard('s1'))!;
  return { qc, api, ...s, unbind, board, onLatency, onJoin, onJoinFailed };
}

describe('bindSessionRealtime', () => {
  it('joins immediately with no version and stores the snapshot', () => {
    const t = setup();
    expect(t.emitted[0]).toEqual({
      event: 'room:join',
      payload: { sessionId: 's1', sinceVersion: null },
    });
    expect(t.board().version).toBe(1);
    expect(t.onJoin).toHaveBeenCalled();
  });

  it('re-joins after reconnect with the last version and merges the delta', () => {
    const t = setup();
    t.fire('goal:changed', changed(2, 'b'));
    (t.socket as unknown as { emit: unknown }).emit = (
      _e: string,
      payload: unknown,
      cb: (a: JoinAck) => void,
    ) => {
      t.emitted.push({ event: 'room:join', payload });
      cb({
        ...snapshotAck,
        mode: 'delta',
        changes: [{ type: 'upsert', goal: goal('c', 3) }],
        version: 3,
      } as JoinAck);
    };
    t.fire('connect', undefined);
    expect(t.emitted.at(-1)?.payload).toEqual({ sessionId: 's1', sinceVersion: 2 });
    expect([...t.board().goals.keys()].sort()).toEqual(['a', 'b', 'c']);
    expect(t.board().version).toBe(3);
  });

  it('applies in-order broadcasts, ignores stale ones and other sessions', () => {
    const t = setup();
    t.fire('goal:changed', changed(2, 'b'));
    t.fire('goal:changed', changed(2, 'dup'));
    t.fire('goal:changed', { ...changed(3, 'other'), sessionId: 's2' });
    expect([...t.board().goals.keys()]).toEqual(['a', 'b']);
    expect(t.onLatency).toHaveBeenCalledTimes(2);
  });

  it('fills a gap with a delta fetch, buffering events that arrive meanwhile', async () => {
    let resolve!: (s: GoalSync) => void;
    const t = setup(snapshotAck, () => new Promise((r) => (resolve = r)));
    t.fire('goal:changed', changed(3, 'c')); // missed v2 → gap
    t.fire('goal:changed', changed(4, 'd')); // arrives while syncing
    expect(t.api.sessions.goals).toHaveBeenCalledWith('s1', 1);
    resolve({
      mode: 'delta',
      version: 3,
      changes: [
        { type: 'upsert', goal: goal('b', 2) },
        { type: 'upsert', goal: goal('c', 3) },
      ],
    });
    await vi.waitFor(() => expect(t.board().version).toBe(4));
    expect([...t.board().goals.keys()].sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('ignores broadcasts before the first board exists', () => {
    const t = setup({ ok: false, code: 'FORBIDDEN' });
    t.fire('goal:changed', changed(2, 'b'));
    expect(t.board()).toBeUndefined();
    expect(t.onJoinFailed).toHaveBeenCalledWith('FORBIDDEN');
  });

  it('leaves the room and stops listening on cleanup', () => {
    const t = setup();
    t.unbind();
    expect(t.emitted.at(-1)).toEqual({ event: 'room:leave', payload: { sessionId: 's1' } });
    expect(t.handlers.get('goal:changed')?.size).toBe(0);
    t.qc.setQueryData(queryKeys.goalBoard('s1'), boardFromSnapshot([], 1));
  });
});
