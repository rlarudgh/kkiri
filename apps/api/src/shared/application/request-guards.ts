/** Fixed-window request counter backing the HTTP rate limit. */
export abstract class RateLimiter {
  /** Counts one hit for `key` in the current window and returns the window's total. */
  abstract hit(key: string, windowSec: number): Promise<number>;
}

export interface StoredResponse {
  status: number;
  body: unknown;
}

/** Remembers the first response per Idempotency-Key so client retries replay it. */
export abstract class IdempotencyStore {
  /** Claims the key for `lockSec`; false if another request already holds or finished it. */
  abstract claim(key: string, lockSec: number): Promise<boolean>;
  /** The stored response, 'pending' while the first request runs, or null if unknown. */
  abstract get(key: string): Promise<StoredResponse | 'pending' | null>;
  abstract save(key: string, response: StoredResponse, ttlSec: number): Promise<void>;
  abstract release(key: string): Promise<void>;
}
