import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { RedisService } from '../infra/redis';

export type SessionPlatform = 'web' | 'ios' | 'android';

export interface StoredSession {
  userId: string;
  platform: SessionPlatform;
  createdAt: number;
  lastSeenAt: number;
}

export const SESSION_TTL_SEC = 30 * 24 * 60 * 60;
const TOUCH_INTERVAL_MS = 60 * 60 * 1000;

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const sessKey = (hash: string) => `auth:sess:${hash}`;
const userKey = (userId: string) => `auth:user:${userId}`;

/**
 * Server-side sessions in Redis (ADR-0001). The token is 256 random bits; Redis only stores its
 * SHA-256, so a Redis dump cannot be replayed as a login.
 */
@Injectable()
export class SessionStore {
  constructor(private readonly redis: RedisService) {}

  async create(userId: string, platform: SessionPlatform): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    const hash = hashToken(token);
    const now = Date.now();
    const session: StoredSession = { userId, platform, createdAt: now, lastSeenAt: now };
    await this.redis
      .multi()
      .set(sessKey(hash), JSON.stringify(session), 'EX', SESSION_TTL_SEC)
      .sadd(userKey(userId), hash)
      .exec();
    return token;
  }

  /** Validates a token; extends its TTL at most once an hour (sliding expiry). */
  async touch(token: string): Promise<(StoredSession & { hash: string }) | null> {
    if (token.length < 20 || token.length > 100) return null;
    const hash = hashToken(token);
    const raw = await this.redis.get(sessKey(hash));
    if (!raw) return null;
    const session = JSON.parse(raw) as StoredSession;
    const now = Date.now();
    if (now - session.lastSeenAt > TOUCH_INTERVAL_MS) {
      session.lastSeenAt = now;
      await this.redis.set(sessKey(hash), JSON.stringify(session), 'EX', SESSION_TTL_SEC);
    }
    return { ...session, hash };
  }

  async destroy(hash: string, userId: string): Promise<void> {
    await this.redis.multi().del(sessKey(hash)).srem(userKey(userId), hash).exec();
  }

  async destroyAll(userId: string): Promise<void> {
    const hashes = await this.redis.smembers(userKey(userId));
    const multi = this.redis.multi().del(userKey(userId));
    for (const h of hashes) multi.del(sessKey(h));
    await multi.exec();
  }
}
