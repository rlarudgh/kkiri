import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

export const RevalidateBody = z.object({
  tags: z
    .array(z.string().regex(/^[a-z]+(:[a-zA-Z0-9_-]+)?$/))
    .min(1)
    .max(20),
});

/** Constant-time secret comparison; false when either side is missing. */
export function secretMatches(given: string | null, expected: string | undefined): boolean {
  if (!given || !expected) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
