/** Injectable time source so tests can control "now" (check-in windows, streaks). */
export interface Clock {
  now(): Date;
}

export const CLOCK = Symbol('CLOCK');

export const systemClock: Clock = { now: () => new Date() };
