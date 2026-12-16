import { createHmac, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../../../shared/config/env';
import { QrTokens } from '../application/ports/qr-tokens';

export const QR_WINDOW_MS = 30_000;

/** HMAC(sessionId, 30s window) with QR_SECRET. */
@Injectable()
export class HmacQrTokens extends QrTokens {
  constructor(@Inject(ENV) private readonly env: Env) {
    super();
  }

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

  verify(sessionId: string, token: string, now: Date): boolean {
    const window = Math.floor(now.getTime() / QR_WINDOW_MS);
    const given = Buffer.from(token);
    return [window, window - 1].some((w) => {
      const expected = Buffer.from(this.sign(sessionId, w));
      return expected.length === given.length && timingSafeEqual(expected, given);
    });
  }
}
