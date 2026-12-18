import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ENV, type Env } from '../../../shared/config/env';
import { DomainError } from '../../../shared/domain/domain-error';
import { IS_PUBLIC } from '../../../shared/presentation/decorators';
import { AuthService } from '../application/auth.service';
import { SESSION_COOKIE } from './session-cookie';
import { readBearer } from './token';

const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Global guard: every route requires login unless marked @Public().
 * Accepts the session cookie (web) or Authorization: Bearer (mobile, server components).
 * Cookie-authenticated writes must come from WEB_ORIGIN (CSRF defence on top of SameSite=Lax).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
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
    const session = token ? await this.auth.authenticate(token) : null;

    if (session) {
      req.user = {
        id: session.userId,
        via: bearer ? 'bearer' : 'cookie',
        platform: session.platform,
        sessionKey: session.hash,
      };
      if (req.user.via === 'cookie' && UNSAFE.has(req.method)) this.checkOrigin(req);
    }
    if (!session && !isPublic) throw new DomainError('UNAUTHORIZED', '로그인이 필요합니다.');
    return true;
  }

  private checkOrigin(req: Request): void {
    const origin = req.header('origin');
    if (origin !== this.env.WEB_ORIGIN)
      throw new DomainError('FORBIDDEN', '허용되지 않은 출처입니다.');
  }
}
