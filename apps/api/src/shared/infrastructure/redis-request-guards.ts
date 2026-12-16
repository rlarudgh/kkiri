import { Injectable } from '@nestjs/common';
import { IdempotencyStore, RateLimiter, type StoredResponse } from '../application/request-guards';
import { RedisService } from './redis.service';

/** INCR + EXPIRE per window key. */
@Injectable()
export class RedisRateLimiter extends RateLimiter {
  constructor(private readonly redis: RedisService) {
    super();
  }

  async hit(key: string, windowSec: number): Promise<number> {
    const [[, count]] = (await this.redis.multi().incr(key).expire(key, windowSec).exec()) as [
      [Error | null, number],
    ];
    return count;
  }
}

/** SET NX lock that is replaced by the serialized response once the request finishes. */
@Injectable()
export class RedisIdempotencyStore extends IdempotencyStore {
  constructor(private readonly redis: RedisService) {
    super();
  }

  async claim(key: string, lockSec: number): Promise<boolean> {
    return (await this.redis.set(key, 'pending', 'EX', lockSec, 'NX')) === 'OK';
  }

  async get(key: string): Promise<StoredResponse | 'pending' | null> {
    const raw = await this.redis.get(key);
    if (raw === null || raw === 'pending') return raw;
    return JSON.parse(raw) as StoredResponse;
  }

  async save(key: string, response: StoredResponse, ttlSec: number): Promise<void> {
    await this.redis.set(key, JSON.stringify(response), 'EX', ttlSec);
  }

  async release(key: string): Promise<void> {
    await this.redis.del(key);
  }
}
