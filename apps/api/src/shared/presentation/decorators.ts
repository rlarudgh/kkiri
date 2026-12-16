import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthUser } from './auth-user';
import { DomainError } from '../domain/domain-error';

export const IS_PUBLIC = 'kkiri:public';
/** Marks a route as reachable without login (user is still attached when present). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export interface RateLimitOptions {
  limit: number;
  windowSec: number;
  by: 'ip' | 'user';
}
export const RATE_LIMIT = 'kkiri:rate-limit';
/** Overrides the default rate limit for a route. */
export const RateLimit = (o: RateLimitOptions) => SetMetadata(RATE_LIMIT, o);

/** The authenticated user; throws 401 if the route is public and nobody is logged in. */
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  const user = ctx.switchToHttp().getRequest<Request>().user;
  if (!user) throw new DomainError('UNAUTHORIZED', '로그인이 필요합니다.');
  return user;
});

/** The authenticated user if any (for public routes that personalize). */
export const OptionalUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser | undefined =>
    ctx.switchToHttp().getRequest<Request>().user,
);
