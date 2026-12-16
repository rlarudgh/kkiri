import type { ErrorCode } from '@kkiri/schema';

/**
 * A business rule was violated. Carries a stable ErrorCode from @kkiri/schema; the presentation
 * layer decides the HTTP status (see shared/presentation/problem.filter.ts).
 */
export class DomainError extends Error {
  constructor(
    public readonly code: ErrorCode,
    public readonly detail?: string,
  ) {
    super(detail ?? code);
    this.name = 'DomainError';
  }
}

export const notFound = (what = 'Resource') => new DomainError('NOT_FOUND', `${what} not found`);
export const forbidden = (detail = '권한이 없습니다.') => new DomainError('FORBIDDEN', detail);
