import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AppError } from '../common/app-error';
import { IS_PUBLIC } from '../common/decorators';
import { ENV, type Env } from '../config/env';
import { SESSION_COOKIE } from './auth-user';
import { SessionStore } from './session.store';

const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function readBearer(header: string | undefined): string | undefined {
  const m = header?.match(/^Bearer (.+)$/i);
  return m?.[1];
}

/**
 * Global guard: every route requires login unless marked @Public().
 * Accepts the session cookie (web) or Authorization: Bearer (mobile, server components).
 * Cookie-authenticated writes must come from WEB_ORIGIN (CSRF defence on top of SameSite=Lax).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionStore,
    private readonly reflector: Reflector,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (ctx.getType() !== 'http') return true;
    const req = ctx.switchToHttp().getRequest<Request>();
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);

    const bearer = readBearer(req.header('authorization'));
    const cookie = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE];
    const token = bearer ?? cookie;
    const session = token ? await this.sessions.touch(token) : null;

    if (session) {
      req.user = {
        id: session.userId,
        via: bearer ? 'bearer' : 'cookie',
        sessionKey: session.hash,
      };
      if (req.user.via === 'cookie' && UNSAFE.has(req.method)) this.checkOrigin(req);
    }
    if (!session && !isPublic) throw new AppError('UNAUTHORIZED', '로그인이 필요합니다.');
    return true;
  }

  private checkOrigin(req: Request): void {
    const origin = req.header('origin');
    if (origin !== this.env.WEB_ORIGIN)
      throw new AppError('FORBIDDEN', '허용되지 않은 출처입니다.');
  }
}
