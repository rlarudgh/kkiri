import type {
  GoalChange,
  PresenceMember,
  TimerControlInput,
  TimerState,
  CheckIn,
} from '@kkiri/schema';

/** Socket.IO namespace for all realtime traffic. */
export const NAMESPACE = '/rt';
/** Clients send a heartbeat this often while in a session room. */
export const HEARTBEAT_INTERVAL_MS = 20_000;
/** A member with no heartbeat for this long is considered offline. */
export const PRESENCE_TTL_MS = 50_000;

export const roomOf = (sessionId: string) => `session:${sessionId}` as const;
export const userRoomOf = (userId: string) => `user:${userId}` as const;

type RoomExtras = { serverNow: number; presence: PresenceMember[]; timer: TimerState | null };

export type JoinAck =
  | ({ ok: true; mode: 'delta'; changes: GoalChange[]; version: number } & RoomExtras)
  | ({
      ok: true;
      mode: 'snapshot';
      goals: import('@kkiri/schema').Goal[];
      version: number;
    } & RoomExtras)
  | { ok: false; code: 'FORBIDDEN' | 'NOT_FOUND' | 'INVALID' };

export interface ClientToServerEvents {
  'room:join': (
    p: { sessionId: string; sinceVersion: number | null },
    ack: (r: JoinAck) => void,
  ) => void;
  'room:leave': (p: { sessionId: string }) => void;
  'presence:heartbeat': (p: { sessionId: string; focus: 'focused' | 'idle' }) => void;
  'timer:control': (p: TimerControlInput, ack: (r: { ok: boolean; code?: string }) => void) => void;
  'metrics:latency': (p: { samples: number[] }) => void;
}

export interface GoalChangedEvent {
  sessionId: string;
  version: number;
  change: GoalChange;
  /** Server clock (ms) when emitted; used to measure delivery latency. */
  sentAt: number;
}

export interface ServerToClientEvents {
  'goal:changed': (p: GoalChangedEvent) => void;
  'presence:update': (p: { sessionId: string; members: PresenceMember[] }) => void;
  'timer:state': (p: { sessionId: string; timer: TimerState | null }) => void;
  'checkin:created': (p: { sessionId: string; checkIn: CheckIn }) => void;
  'session:updated': (p: {
    sessionId: string;
    startsAt: string;
    endsAt: string;
    canceled: boolean;
  }) => void;
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface InterServerEvents {}

export interface SocketData {
  userId: string;
  joinedSessions: Set<string>;
}
