/** Time source. Injected so tests can control "now" (check-in windows, streaks, retention). */
export interface Clock {
  now(): Date;
}

/** DI token for the Clock. */
export const CLOCK = Symbol('CLOCK');
