import { describe, expect, it } from 'vitest';
import { nextTimerState, remainingSec } from './timer.service';

const T0 = 1_000_000;

describe('shared timer state machine', () => {
  it('starts focus with 25 minutes by default and break with 5', () => {
    expect(nextTimerState(null, { action: 'start' }, 'u', T0)).toMatchObject({
      phase: 'focus',
      durationSec: 1500,
      startedAt: T0,
    });
    expect(nextTimerState(null, { action: 'start', phase: 'break' }, 'u', T0)?.durationSec).toBe(
      300,
    );
  });

  it('pauses with the remaining time and resumes without losing it', () => {
    const running = nextTimerState(null, { action: 'start', durationSec: 600 }, 'u', T0)!;
    expect(remainingSec(running, T0 + 100_000)).toBe(500);
    const paused = nextTimerState(running, { action: 'pause' }, 'u', T0 + 100_000)!;
    expect(paused).toMatchObject({ status: 'paused', remainingSec: 500, startedAt: null });
    expect(remainingSec(paused, T0 + 999_999)).toBe(500);
    const resumed = nextTimerState(paused, { action: 'resume' }, 'u', T0 + 200_000)!;
    expect(remainingSec(resumed, T0 + 200_000)).toBe(500);
    expect(remainingSec(resumed, T0 + 900_000)).toBe(0);
  });

  it('ignores invalid transitions and clears on reset', () => {
    expect(nextTimerState(null, { action: 'pause' }, 'u', T0)).toBeNull();
    const running = nextTimerState(null, { action: 'start' }, 'u', T0)!;
    expect(nextTimerState(running, { action: 'resume' }, 'u', T0)).toBe(running);
    expect(nextTimerState(running, { action: 'reset' }, 'u', T0)).toBeNull();
  });
});
