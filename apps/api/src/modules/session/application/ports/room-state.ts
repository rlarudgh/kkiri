import type { TimerState } from '@kkiri/schema';

export type Focus = 'focused' | 'idle';

/** Who is in a session room right now (heartbeat-based, expires on its own). */
export abstract class PresenceStore {
  /** Records a heartbeat; true if the user was not present before. */
  abstract beat(sessionId: string, userId: string, focus: Focus): Promise<boolean>;
  abstract leave(sessionId: string, userId: string): Promise<void>;
  /** Present user ids with their focus state, after dropping expired ones. */
  abstract members(sessionId: string): Promise<{ userId: string; focus: Focus }[]>;
  /** Claims the right to broadcast presence for `ms`; false if a broadcast is already due. */
  abstract claimBroadcast(sessionId: string, ms: number): Promise<boolean>;
}

/** Shared pomodoro timer per session. */
export abstract class TimerStore {
  abstract get(sessionId: string): Promise<TimerState | null>;
  abstract set(sessionId: string, state: TimerState | null): Promise<void>;
}

/** Client-reported delivery latency samples, kept for the p95 report. */
export abstract class LatencyRecorder {
  abstract record(hour: string, samples: number[]): Promise<void>;
}
