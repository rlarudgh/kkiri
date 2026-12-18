import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { RedisService } from '../../../shared/infrastructure/redis.service';
import {
  type AuthSession,
  AuthSessionStore,
  type SessionPlatform,
  sessionTtlSec,
} from '../application/ports/auth-session.store';

type Stored = Omit<AuthSession, 'hash'>;

const TOUCH_INTERVAL_MS = 60 * 60 * 1000;

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const sessKey = (hash: string) => `auth:sess:${hash}`;
const userKey = (userId: string) => `auth:user:${userId}`;

/**
 * Sessions in Redis (ADR-0001). The token is 256 random bits; Redis only stores its SHA-256,
 * so a Redis dump cannot be replayed as a login.
 */
@Injectable()
export class RedisAuthSessionStore extends AuthSessionStore {
  constructor(private readonly redis: RedisService) {
    super();
  }

  async create(userId: string, platform: SessionPlatform): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    const hash = hashToken(token);
    const now = Date.now();
    const session: Stored = { userId, platform, createdAt: now, lastSeenAt: now };
    await this.redis
      .multi()
      .set(sessKey(hash), JSON.stringify(session), 'EX', sessionTtlSec(platform))
      .sadd(userKey(userId), hash)
      .exec();
    return token;
  }

  /** Extends the TTL at most once an hour (sliding expiry); admin sessions are never extended. */
  async touch(token: string): Promise<AuthSession | null> {
    if (token.length < 20 || token.length > 100) return null;
    const hash = hashToken(token);
    const raw = await this.redis.get(sessKey(hash));
    if (!raw) return null;
    const session = JSON.parse(raw) as Stored;
    const now = Date.now();
    if (session.platform !== 'admin' && now - session.lastSeenAt > TOUCH_INTERVAL_MS) {
      session.lastSeenAt = now;
      await this.redis.set(
        sessKey(hash),
        JSON.stringify(session),
        'EX',
        sessionTtlSec(session.platform),
      );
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
