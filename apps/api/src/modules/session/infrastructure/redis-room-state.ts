import { Injectable } from '@nestjs/common';
import { PRESENCE_TTL_MS } from '@kkiri/realtime';
import type { TimerState } from '@kkiri/schema';
import { RedisService } from '../../../shared/infrastructure/redis.service';
import {
  type Focus,
  LatencyRecorder,
  PresenceStore,
  TimerStore,
} from '../application/ports/room-state';

const zkey = (sessionId: string) => `presence:${sessionId}`;
const focusKey = (sessionId: string) => `presence:focus:${sessionId}`;
/** Presence keys outlive the session by hours so stale rooms clean themselves up. */
const PRESENCE_KEY_TTL_SEC = 6 * 60 * 60;
const TIMER_TTL_SEC = 12 * 60 * 60;
const LATENCY_KEY_TTL_SEC = 7 * 24 * 60 * 60;

/**
 * One sorted set per session (score = last heartbeat ms).
 * heartbeat: ZADD O(log N); cleanup: ZREMRANGEBYSCORE O(log N + M); count: ZCARD O(1).
 */
@Injectable()
export class RedisPresenceStore extends PresenceStore {
  constructor(private readonly redis: RedisService) {
    super();
  }

  async beat(sessionId: string, userId: string, focus: Focus, now = Date.now()): Promise<boolean> {
    const [[, existing]] = (await this.redis
      .multi()
      .zscore(zkey(sessionId), userId)
      .zadd(zkey(sessionId), now, userId)
      .hset(focusKey(sessionId), userId, focus)
      .expire(zkey(sessionId), PRESENCE_KEY_TTL_SEC)
      .expire(focusKey(sessionId), PRESENCE_KEY_TTL_SEC)
      .exec()) as [[Error | null, string | null]];
    return existing === null || now - Number(existing) > PRESENCE_TTL_MS;
  }

  async leave(sessionId: string, userId: string): Promise<void> {
    await this.redis.multi().zrem(zkey(sessionId), userId).hdel(focusKey(sessionId), userId).exec();
  }

  async members(sessionId: string, now = Date.now()) {
    const [, [, ids], [, focus]] = (await this.redis
      .multi()
      .zremrangebyscore(zkey(sessionId), '-inf', now - PRESENCE_TTL_MS)
      .zrange(zkey(sessionId), 0, -1)
      .hgetall(focusKey(sessionId))
      .exec()) as [unknown, [Error | null, string[]], [Error | null, Record<string, string>]];
    return ids.map((userId) => ({
      userId,
      focus: (focus[userId] === 'idle' ? 'idle' : 'focused') as Focus,
    }));
  }

  async claimBroadcast(sessionId: string, ms: number): Promise<boolean> {
    return (await this.redis.set(`presence:debounce:${sessionId}`, '1', 'PX', ms, 'NX')) === 'OK';
  }
}

/** Clients compute the countdown from startedAt, so the server never broadcasts ticks. */
@Injectable()
export class RedisTimerStore extends TimerStore {
  constructor(private readonly redis: RedisService) {
    super();
  }

  async get(sessionId: string): Promise<TimerState | null> {
    const raw = await this.redis.get(`timer:${sessionId}`);
    return raw ? (JSON.parse(raw) as TimerState) : null;
  }

  async set(sessionId: string, state: TimerState | null): Promise<void> {
    if (state)
      await this.redis.set(`timer:${sessionId}`, JSON.stringify(state), 'EX', TIMER_TTL_SEC);
    else await this.redis.del(`timer:${sessionId}`);
  }
}

/** Raw samples per hour, aggregated offline for the p95 report. */
@Injectable()
export class RedisLatencyRecorder extends LatencyRecorder {
  constructor(private readonly redis: RedisService) {
    super();
  }

  async record(hour: string, samples: number[]): Promise<void> {
    const key = `latency:${hour}`;
    await this.redis
      .multi()
      .rpush(key, ...samples.map(String))
      .expire(key, LATENCY_KEY_TTL_SEC)
      .exec();
  }
}
