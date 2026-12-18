/** `admin` sessions come only from the admin console login and are the only ones /admin accepts. */
export type SessionPlatform = 'web' | 'ios' | 'android' | 'admin';

export interface AuthSession {
  userId: string;
  platform: SessionPlatform;
  createdAt: number;
  lastSeenAt: number;
  /** Hash of the token; the store never keeps the token itself. */
  hash: string;
}

/** 30 days, sliding. */
export const SESSION_TTL_SEC = 30 * 24 * 60 * 60;
/** Admin console sessions: 8 hours from login, never extended. */
export const ADMIN_SESSION_TTL_SEC = 8 * 60 * 60;

export const sessionTtlSec = (platform: SessionPlatform) =>
  platform === 'admin' ? ADMIN_SESSION_TTL_SEC : SESSION_TTL_SEC;

/** Server-side login sessions (ADR-0001). */
export abstract class AuthSessionStore {
  /** Creates a session and returns its opaque token. */
  abstract create(userId: string, platform: SessionPlatform): Promise<string>;
  /** Validates a token and extends its expiry; null when unknown or expired. */
  abstract touch(token: string): Promise<AuthSession | null>;
  abstract destroy(hash: string, userId: string): Promise<void>;
  abstract destroyAll(userId: string): Promise<void>;
}
