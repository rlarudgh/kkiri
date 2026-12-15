import type { ZodType } from 'zod';

/** Thrown when required environment variables are missing or malformed. */
export class EnvError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Invalid environment:\n${issues.map((i) => `  - ${i}`).join('\n')}`);
    this.name = 'EnvError';
  }
}

/**
 * Parses process environment with a Zod schema at startup.
 * Fails fast so a misconfigured deploy never starts serving traffic.
 * @param schema - Zod schema describing the expected variables
 * @param source - variables to read (defaults to process.env)
 */
export function parseEnv<T>(
  schema: ZodType<T>,
  source: Record<string, string | undefined> = process.env,
): T {
  const result = schema.safeParse(source);
  if (!result.success) {
    throw new EnvError(
      result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`),
    );
  }
  return result.data;
}
