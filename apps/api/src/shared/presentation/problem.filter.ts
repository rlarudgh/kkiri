import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Inject,
} from '@nestjs/common';
import type { ErrorCode, Problem } from '@kkiri/schema';
import type { Response } from 'express';
import { LOGGER, type Logger } from '../application/logger';
import { DomainError } from '../domain/domain-error';

/** HTTP status for each domain error code. */
export const STATUS: Record<ErrorCode, number> = {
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
  INVITE_EXPIRED: 410,
  ACCOUNT_SUSPENDED: 403,
  INTERNAL: 500,
};

const HTTP_CODES: Record<number, ErrorCode> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  429: 'RATE_LIMITED',
};

const slug = (code: string) => code.toLowerCase().replace(/_/g, '-');

/** Prisma error code without importing the persistence layer (P2025 = record not found). */
const persistenceCode = (e: unknown): string | undefined =>
  e instanceof Error && e.name === 'PrismaClientKnownRequestError' && 'code' in e
    ? String((e as { code: unknown }).code)
    : undefined;

/** Converts every error into an application/problem+json response. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  constructor(@Inject(LOGGER) private readonly logger: Logger) {}

  catch(error: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') return;
    const res = host.switchToHttp().getResponse<Response>();
    const problem = this.toProblem(error);
    if (problem.status >= 500) this.logger.error({ err: error }, 'Unhandled error');
    res.status(problem.status).type('application/problem+json').json(problem);
  }

  private toProblem(error: unknown): Problem {
    if (error instanceof DomainError) {
      return this.make(STATUS[error.code], error.code, error.detail);
    }
    const dbCode = persistenceCode(error);
    if (dbCode === 'P2025') return this.make(404, 'NOT_FOUND');
    if (dbCode === 'P2002') return this.make(409, 'VALIDATION_FAILED', 'Duplicate value');
    if (error instanceof HttpException) {
      const status = error.getStatus();
      const body = error.getResponse();
      const extra =
        typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
      const code =
        (extra.code as ErrorCode | undefined) ??
        HTTP_CODES[status] ??
        (status >= 500 ? 'INTERNAL' : 'VALIDATION_FAILED');
      return this.make(
        status,
        code,
        typeof extra.detail === 'string' ? extra.detail : error.message,
        extra.issues,
      );
    }
    return this.make(500, 'INTERNAL');
  }

  private make(status: number, code: ErrorCode, detail?: string, issues?: unknown): Problem {
    const problem: Problem = {
      type: `https://kkiri.dev/errors/${slug(code)}`,
      title: code.replace(/_/g, ' ').toLowerCase(),
      status,
      code,
    };
    if (detail) problem.detail = detail;
    if (Array.isArray(issues)) problem.issues = issues as Problem['issues'];
    return problem;
  }
}
