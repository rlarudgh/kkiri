import { Injectable } from '@nestjs/common';
import type { TimerControlInput, TimerState } from '@kkiri/schema';
import { RedisService } from '../../infra/redis';

const key = (sessionId: string) => `timer:${sessionId}`;
const TTL_SEC = 12 * 60 * 60;
const DEFAULT_FOCUS_SEC = 25 * 60;
const DEFAULT_BREAK_SEC = 5 * 60;

/** Remaining seconds of a timer at `now` (server ms). */
export function remainingSec(t: TimerState, now: number): number {
  if (t.status === 'paused' || t.startedAt === null) return t.remainingSec;
  return Math.max(0, Math.ceil(t.durationSec - (now - t.startedAt) / 1000));
}

/** Pure state transition for the shared pomodoro timer. Returns null when the timer is cleared. */
export function nextTimerState(
  prev: TimerState | null,
  input: Omit<TimerControlInput, 'sessionId'>,
  userId: string,
  now: number,
): TimerState | null {
  switch (input.action) {
    case 'start': {
      const phase = input.phase ?? 'focus';
      const durationSec =
        input.durationSec ?? (phase === 'focus' ? DEFAULT_FOCUS_SEC : DEFAULT_BREAK_SEC);
      return {
        phase,
        status: 'running',
        durationSec,
        startedAt: now,
        remainingSec: durationSec,
        updatedBy: userId,
        updatedAt: now,
      };
    }
    case 'pause':
      if (!prev || prev.status !== 'running') return prev;
      return {
        ...prev,
        status: 'paused',
        startedAt: null,
        remainingSec: remainingSec(prev, now),
        updatedBy: userId,
        updatedAt: now,
      };
    case 'resume':
      if (!prev || prev.status !== 'paused') return prev;
      // Shift startedAt back so that durationSec stays the phase length and the remaining time is kept.
      return {
        ...prev,
        status: 'running',
        startedAt: now - (prev.durationSec - prev.remainingSec) * 1000,
        updatedBy: userId,
        updatedAt: now,
      };
    case 'reset':
      return null;
  }
}

/**
 * Shared timer state in Redis. Clients compute the countdown locally from startedAt and their
 * server clock offset, so the server never broadcasts per-second ticks.
 */
@Injectable()
export class TimerService {
  constructor(private readonly redis: RedisService) {}

  async get(sessionId: string): Promise<TimerState | null> {
    const raw = await this.redis.get(key(sessionId));
    return raw ? (JSON.parse(raw) as TimerState) : null;
  }

  async control(
    input: TimerControlInput,
    userId: string,
    now = Date.now(),
  ): Promise<TimerState | null> {
    const prev = await this.get(input.sessionId);
    const next = nextTimerState(prev, input, userId, now);
    if (next) await this.redis.set(key(input.sessionId), JSON.stringify(next), 'EX', TTL_SEC);
    else await this.redis.del(key(input.sessionId));
    return next;
  }
}
