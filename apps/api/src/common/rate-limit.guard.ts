import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { RedisService } from '../infra/redis';
import { AppError } from './app-error';
import { RATE_LIMIT, type RateLimitOptions } from './decorators';

const DEFAULT_USER: RateLimitOptions = { limit: 120, windowSec: 60, by: 'user' };
const DEFAULT_IP: RateLimitOptions = { limit: 60, windowSec: 60, by: 'ip' };

/** Fixed-window limiter in Redis (INCR + EXPIRE). Runs after AuthGuard so the user is known. */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly redis: RedisService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (ctx.getType() !== 'http') return true;
    const req = ctx.switchToHttp().getRequest<Request>();
    const custom = this.reflector.getAllAndOverride<RateLimitOptions | undefined>(RATE_LIMIT, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    const opts = custom ?? (req.user ? DEFAULT_USER : DEFAULT_IP);
    const subject = opts.by === 'user' && req.user ? `u:${req.user.id}` : `ip:${req.ip}`;
    const route = custom ? `${ctx.getClass().name}.${ctx.getHandler().name}` : 'default';
    const window = Math.floor(Date.now() / 1000 / opts.windowSec);
    const key = `rl:${route}:${subject}:${window}`;

    const [[, count]] = (await this.redis.multi().incr(key).expire(key, opts.windowSec).exec()) as [
      [Error | null, number],
    ];
    if (count > opts.limit) {
      const res = ctx.switchToHttp().getResponse<Response>();
      res.setHeader(
        'retry-after',
        String(opts.windowSec - (Math.floor(Date.now() / 1000) % opts.windowSec)),
      );
      throw new AppError('RATE_LIMITED', '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.');
    }
    return true;
  }
}
