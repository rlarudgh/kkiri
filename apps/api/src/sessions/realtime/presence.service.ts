import { Injectable } from '@nestjs/common';
import type { PresenceMember } from '@kkiri/schema';
import { PRESENCE_TTL_MS } from '@kkiri/realtime';
import { toPublicUser } from '../../common/serialize';
import { PrismaService } from '../../infra/prisma.service';
import { RedisService } from '../../infra/redis';

const zkey = (sessionId: string) => `presence:${sessionId}`;
const focusKey = (sessionId: string) => `presence:focus:${sessionId}`;
/** Keys outlive the session by an hour so stale rooms clean themselves up. */
const KEY_TTL_SEC = 6 * 60 * 60;

/**
 * Who is in a session room, as one sorted set per session (score = last heartbeat ms).
 * heartbeat: ZADD O(log N); cleanup: ZREMRANGEBYSCORE O(log N + M); count: ZCARD O(1).
 */
@Injectable()
export class PresenceService {
  constructor(
    private readonly redis: RedisService,
    private readonly prisma: PrismaService,
  ) {}

  /** Records a heartbeat; returns true if this user was not present before (membership changed). */
  async beat(
    sessionId: string,
    userId: string,
    focus: 'focused' | 'idle',
    now = Date.now(),
  ): Promise<boolean> {
    const [[, existing]] = (await this.redis
      .multi()
      .zscore(zkey(sessionId), userId)
      .zadd(zkey(sessionId), now, userId)
      .hset(focusKey(sessionId), userId, focus)
      .expire(zkey(sessionId), KEY_TTL_SEC)
      .expire(focusKey(sessionId), KEY_TTL_SEC)
      .exec()) as [[Error | null, string | null]];
    return existing === null || now - Number(existing) > PRESENCE_TTL_MS;
  }

  async leave(sessionId: string, userId: string): Promise<void> {
    await this.redis.multi().zrem(zkey(sessionId), userId).hdel(focusKey(sessionId), userId).exec();
  }

  /** Drops members whose last heartbeat is older than PRESENCE_TTL_MS, then lists the rest. */
  async list(sessionId: string, now = Date.now()): Promise<PresenceMember[]> {
    const [, [, ids], [, focus]] = (await this.redis
      .multi()
      .zremrangebyscore(zkey(sessionId), '-inf', now - PRESENCE_TTL_MS)
      .zrange(zkey(sessionId), 0, -1)
      .hgetall(focusKey(sessionId))
      .exec()) as [unknown, [Error | null, string[]], [Error | null, Record<string, string>]];
    if (ids.length === 0) return [];
    const users = await this.prisma.user.findMany({ where: { id: { in: ids } } });
    return users.map((u) => ({
      ...toPublicUser(u),
      focus: focus[u.id] === 'idle' ? 'idle' : 'focused',
    }));
  }

  count(sessionId: string): Promise<number> {
    return this.redis.zcard(zkey(sessionId));
  }
}
