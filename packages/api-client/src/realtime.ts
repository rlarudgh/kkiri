import type { QueryClient } from '@tanstack/react-query';
import type {
  ClientToServerEvents,
  GoalChangedEvent,
  JoinAck,
  ServerToClientEvents,
} from '@kkiri/realtime';
import type { Socket } from 'socket.io-client';
import { applyChange, applySync, boardFromSnapshot, type GoalBoard } from './board';
import type { ApiClient } from './client';
import { queryKeys } from './keys';

export type KkiriSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export interface RealtimeHandlers {
  onJoin?: (ack: Extract<JoinAck, { ok: true }>) => void;
  onJoinFailed?: (code: string) => void;
  /** Delivery latency samples in ms (client receive − server send, clock-offset corrected). */
  onLatency?: (ms: number) => void;
}

/**
 * Keeps the goal board query for one session in sync with the socket:
 * joins (and re-joins after reconnect) with the last known version, applies broadcasts in order,
 * and fills gaps with a delta fetch. Returns a cleanup function.
 */
export function bindSessionRealtime(
  socket: KkiriSocket,
  qc: QueryClient,
  api: ApiClient,
  sessionId: string,
  handlers: RealtimeHandlers = {},
): () => void {
  const key = queryKeys.goalBoard(sessionId);
  let clockOffset = 0;
  let syncing = false;
  let buffer: GoalChangedEvent[] = [];
  let disposed = false;

  const board = () => qc.getQueryData<GoalBoard>(key);
  const setBoard = (b: GoalBoard) => qc.setQueryData(key, b);

  const replay = () => {
    const pending = buffer;
    buffer = [];
    for (const e of pending) onChanged(e);
  };

  async function fillGap(from: number) {
    if (syncing) return;
    syncing = true;
    try {
      const sync = await api.sessions.goals(sessionId, from);
      if (!disposed) setBoard(applySync(board(), sync));
    } finally {
      syncing = false;
      if (!disposed) replay();
    }
  }

  function onChanged(e: GoalChangedEvent) {
    if (e.sessionId !== sessionId) return;
    handlers.onLatency?.(Date.now() + clockOffset - e.sentAt);
    if (syncing) {
      buffer.push(e);
      return;
    }
    const current = board();
    if (!current) return;
    const r = applyChange(current, e.version, e.change);
    if (r.kind === 'applied') setBoard(r.board);
    else if (r.kind === 'gap') {
      buffer.push(e);
      void fillGap(r.from);
    }
  }

  function join() {
    const requestedAt = Date.now();
    socket.emit('room:join', { sessionId, sinceVersion: board()?.version ?? null }, (ack) => {
      if (disposed) return;
      if (!ack.ok) {
        handlers.onJoinFailed?.(ack.code);
        return;
      }
      clockOffset = ack.serverNow - (requestedAt + Date.now()) / 2;
      setBoard(
        ack.mode === 'snapshot'
          ? boardFromSnapshot(ack.goals, ack.version)
          : applySync(board(), { mode: 'delta', changes: ack.changes, version: ack.version }),
      );
      handlers.onJoin?.(ack);
    });
  }

  socket.on('goal:changed', onChanged);
  socket.on('connect', join);
  if (socket.connected) join();

  return () => {
    disposed = true;
    socket.off('goal:changed', onChanged);
    socket.off('connect', join);
    if (socket.connected) socket.emit('room:leave', { sessionId });
  };
}

/** Server time estimate based on the last join round trip. */
export const serverNow = (offsetMs: number) => Date.now() + offsetMs;
