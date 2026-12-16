import type { TimerControlInput, TimerState } from '@kkiri/schema';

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
