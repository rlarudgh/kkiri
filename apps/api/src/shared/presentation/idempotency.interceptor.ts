import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { from, Observable, of, switchMap, tap, catchError, throwError } from 'rxjs';
import { IdempotencyStore } from '../application/request-guards';
import { DomainError } from '../domain/domain-error';

const TTL_SEC = 24 * 60 * 60;
const LOCK_SEC = 60;
const KEY_RE = /^[\w-]{8,100}$/;

/**
 * Replays the first response for a repeated Idempotency-Key (per user, 24h),
 * so client retries of POST /goals or /check-ins never create duplicates.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(private readonly store: IdempotencyStore) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<Request>();
    const res = ctx.switchToHttp().getResponse<Response>();
    const header = req.header('idempotency-key');
    if (req.method !== 'POST' || !header || !req.user) return next.handle();
    if (!KEY_RE.test(header)) throw new DomainError('VALIDATION_FAILED', 'Invalid Idempotency-Key');

    const key = `idem:${req.user.id}:${req.method}:${req.path}:${header}`;
    return from(this.store.claim(key, LOCK_SEC)).pipe(
      switchMap((acquired) => {
        if (acquired) {
          return next.handle().pipe(
            tap((body) => {
              void this.store.save(key, { status: res.statusCode, body }, TTL_SEC);
            }),
            catchError((err: unknown) => {
              void this.store.release(key);
              return throwError(() => err);
            }),
          );
        }
        return from(this.store.get(key)).pipe(
          switchMap((stored) => {
            if (!stored || stored === 'pending')
              throw new DomainError('REQUEST_IN_PROGRESS', '같은 요청을 처리하고 있습니다.');
            res.status(stored.status);
            res.setHeader('idempotent-replay', 'true');
            return of(stored.body);
          }),
        );
      }),
    );
  }
}
