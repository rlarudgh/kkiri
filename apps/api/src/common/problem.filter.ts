import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Inject,
} from '@nestjs/common';
import type { ErrorCode, Problem } from '@kkiri/schema';
import type { Response } from 'express';
import type { Logger } from 'pino';
import { Prisma } from '../generated/prisma/client';
import { LOGGER } from '../infra/logger';
import { AppError } from './app-error';

const HTTP_CODES: Record<number, ErrorCode> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  429: 'RATE_LIMITED',
};

const slug = (code: string) => code.toLowerCase().replace(/_/g, '-');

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
    if (error instanceof AppError) {
      return this.make(error.getStatus(), error.code, error.detail, error.extra);
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2025') return this.make(404, 'NOT_FOUND');
      if (error.code === 'P2002') return this.make(409, 'VALIDATION_FAILED', 'Duplicate value');
    }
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
        {
          issues: extra.issues,
        },
      );
    }
    return this.make(500, 'INTERNAL');
  }

  private make(
    status: number,
    code: ErrorCode,
    detail?: string,
    extra: Record<string, unknown> = {},
  ): Problem {
    const problem: Problem = {
      type: `https://kkiri.dev/errors/${slug(code)}`,
      title: code.replace(/_/g, ' ').toLowerCase(),
      status,
      code,
    };
    if (detail) problem.detail = detail;
    if (Array.isArray(extra.issues)) problem.issues = extra.issues as Problem['issues'];
    return problem;
  }
}
