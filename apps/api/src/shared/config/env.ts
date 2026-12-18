import { parseEnv } from '@kkiri/config';
import { z } from 'zod';

export const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().default(4000),
    DATABASE_URL: z.string().min(1),
    REDIS_URL: z.string().min(1),
    WEB_ORIGIN: z.url(),
    API_PUBLIC_URL: z.url(),
    /** Origin of the admin console (apps/admin). Unset disables admin login. */
    ADMIN_ORIGIN: z
      .url()
      .optional()
      .or(z.literal('').transform(() => undefined)),
    COOKIE_DOMAIN: z
      .string()
      .optional()
      .transform((v) => v || undefined),
    GITHUB_CLIENT_ID: z.string().default(''),
    GITHUB_CLIENT_SECRET: z.string().default(''),
    QR_SECRET: z.string().min(32),
    REVALIDATE_SECRET: z.string().min(32),
    DEV_LOGIN: z.stringbool().default(false),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
  })
  .refine((e) => !(e.NODE_ENV === 'production' && e.DEV_LOGIN), {
    message: 'DEV_LOGIN must never be enabled in production',
    path: ['DEV_LOGIN'],
  });

export type Env = z.infer<typeof EnvSchema>;

/** DI token for the validated environment. */
export const ENV = Symbol('ENV');

export const loadEnv = (): Env => parseEnv(EnvSchema);
