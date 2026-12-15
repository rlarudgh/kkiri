import { Inject, Injectable } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { ENV, type Env } from '../config/env';

export const QR_WINDOW_MS = 30_000;

/** Rotating HMAC token shown as a QR code on the owner's screen for offline check-in. */
@Injectable()
export class QrService {
  constructor(@Inject(ENV) private readonly env: Env) {}

  private sign(sessionId: string, window: number): string {
    return createHmac('sha256', this.env.QR_SECRET)
      .update(`${sessionId}:${window}`)
      .digest('base64url');
  }

  current(sessionId: string, now: Date): { token: string; expiresAt: Date } {
    const window = Math.floor(now.getTime() / QR_WINDOW_MS);
    return {
      token: this.sign(sessionId, window),
      expiresAt: new Date((window + 1) * QR_WINDOW_MS),
    };
  }

  /** Accepts the current and previous window so a scan right at the boundary still works. */
  verify(sessionId: string, token: string, now: Date): boolean {
    const window = Math.floor(now.getTime() / QR_WINDOW_MS);
    const given = Buffer.from(token);
    return [window, window - 1].some((w) => {
      const expected = Buffer.from(this.sign(sessionId, w));
      return expected.length === given.length && timingSafeEqual(expected, given);
    });
  }
}
