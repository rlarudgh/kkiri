import { HttpException } from '@nestjs/common';
import type { ErrorCode } from '@kkiri/schema';

const STATUS: Record<ErrorCode, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION_FAILED: 400,
  RATE_LIMITED: 429,
  REQUEST_IN_PROGRESS: 409,
  ALREADY_APPLIED: 409,
  ALREADY_MEMBER: 409,
  STUDY_FULL: 409,
  STUDY_NOT_RECRUITING: 409,
  ALREADY_CHECKED_IN: 409,
  CHECK_IN_WINDOW_CLOSED: 422,
  QR_TOKEN_INVALID: 422,
  SESSION_LOCKED: 422,
  SLUG_TAKEN: 409,
  INTERNAL: 500,
};

/** Domain error carrying a stable ErrorCode; rendered as RFC 9457 problem details. */
export class AppError extends HttpException {
  constructor(
    public readonly code: ErrorCode,
    detail?: string,
    public readonly extra: Record<string, unknown> = {},
  ) {
    super({ code, detail }, STATUS[code]);
  }

  get detail(): string | undefined {
    return (this.getResponse() as { detail?: string }).detail;
  }
}

export const notFound = (what = 'Resource') => new AppError('NOT_FOUND', `${what} not found`);
export const forbidden = (detail = '권한이 없습니다.') => new AppError('FORBIDDEN', detail);
