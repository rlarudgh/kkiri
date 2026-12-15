import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { from, Observable, of, switchMap, tap, catchError, throwError } from 'rxjs';
import { RedisService } from '../infra/redis';
import { AppError } from './app-error';

const TTL_SEC = 24 * 60 * 60;
const LOCK_SEC = 60;
const KEY_RE = /^[\w-]{8,100}$/;

interface Stored {
  status: number;
  body: unknown;
}

/**
 * Replays the first response for a repeated Idempotency-Key (per user, 24h),
 * so client retries of POST /goals or /check-ins never create duplicates.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(private readonly redis: RedisService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<Request>();
    const res = ctx.switchToHttp().getResponse<Response>();
    const header = req.header('idempotency-key');
    if (req.method !== 'POST' || !header || !req.user) return next.handle();
    if (!KEY_RE.test(header)) throw new AppError('VALIDATION_FAILED', 'Invalid Idempotency-Key');

    const key = `idem:${req.user.id}:${req.method}:${req.path}:${header}`;
    return from(this.redis.set(key, 'pending', 'EX', LOCK_SEC, 'NX')).pipe(
      switchMap((acquired) => {
        if (acquired) {
          return next.handle().pipe(
            tap((body) => {
              const stored: Stored = { status: res.statusCode, body };
              void this.redis.set(key, JSON.stringify(stored), 'EX', TTL_SEC);
            }),
            catchError((err: unknown) => {
              void this.redis.del(key);
              return throwError(() => err);
            }),
          );
        }
        return from(this.redis.get(key)).pipe(
          switchMap((raw) => {
            if (!raw || raw === 'pending')
              throw new AppError('REQUEST_IN_PROGRESS', '같은 요청을 처리하고 있습니다.');
            const stored = JSON.parse(raw) as Stored;
            res.status(stored.status);
            res.setHeader('idempotent-replay', 'true');
            return of(stored.body);
          }),
        );
      }),
    );
  }
}
