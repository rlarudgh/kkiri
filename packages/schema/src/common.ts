import { z } from 'zod';

export const Id = z.string().min(1).max(64);
export const IsoDateTime = z.iso.datetime({ offset: true });
/** Calendar date without time, e.g. "2026-12-15". */
export const LocalDate = z.iso.date();

/** Machine-readable error codes; clients branch on these, never on messages. */
export const ErrorCode = z.enum([
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'VALIDATION_FAILED',
  'RATE_LIMITED',
  'REQUEST_IN_PROGRESS',
  'ALREADY_APPLIED',
  'ALREADY_MEMBER',
  'STUDY_FULL',
  'STUDY_NOT_RECRUITING',
  'ALREADY_CHECKED_IN',
  'CHECK_IN_WINDOW_CLOSED',
  'QR_TOKEN_INVALID',
  'SESSION_LOCKED',
  'SLUG_TAKEN',
  'INVITE_EXPIRED',
  'ACCOUNT_SUSPENDED',
  'INTERNAL',
]);
export type ErrorCode = z.infer<typeof ErrorCode>;

/** RFC 9457 problem details body returned for every error response. */
export const Problem = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  code: ErrorCode,
  detail: z.string().optional(),
  issues: z
    .array(z.object({ path: z.array(z.union([z.string(), z.number()])), message: z.string() }))
    .optional(),
});
export type Problem = z.infer<typeof Problem>;

export const CursorQuery = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

/** Cursor-paginated list response. */
export const cursorPage = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() });
export type CursorPage<T> = { items: T[]; nextCursor: string | null };
