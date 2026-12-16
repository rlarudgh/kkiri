export type SessionPlatform = 'web' | 'ios' | 'android';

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

/** Server-side login sessions (ADR-0001). */
export abstract class AuthSessionStore {
  /** Creates a session and returns its opaque token. */
  abstract create(userId: string, platform: SessionPlatform): Promise<string>;
  /** Validates a token and extends its expiry; null when unknown or expired. */
  abstract touch(token: string): Promise<AuthSession | null>;
  abstract destroy(hash: string, userId: string): Promise<void>;
  abstract destroyAll(userId: string): Promise<void>;
}
