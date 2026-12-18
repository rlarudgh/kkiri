import { describe, expect, it } from 'vitest';
import { DomainError } from '../../../shared/domain/domain-error';
import { assertMayLogIn, assertMaySuspend, loginDenial, type User } from './user';

const user = (over: Partial<User> = {}): User => ({
  id: 'u1',
  username: 'alice',
  displayName: null,
  avatarUrl: null,
  timezone: 'Asia/Seoul',
  role: 'user',
  suspendedAt: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  ...over,
});

const code = (fn: () => void) => {
  try {
    fn();
  } catch (e) {
    return e instanceof DomainError ? e.code : 'other';
  }
  return null;
};

describe('login rules', () => {
  it('lets active users in and keeps non-admins out of the admin console', () => {
    expect(loginDenial(user(), false)).toBeNull();
    expect(loginDenial(user(), true)).toBe('FORBIDDEN');
    expect(loginDenial(user({ role: 'admin' }), true)).toBeNull();
  });

  it('refuses suspended users everywhere, admins included', () => {
    const at = new Date('2026-12-01T00:00:00Z');
    expect(loginDenial(user({ suspendedAt: at }), false)).toBe('ACCOUNT_SUSPENDED');
    expect(loginDenial(user({ role: 'admin', suspendedAt: at }), true)).toBe('ACCOUNT_SUSPENDED');
    expect(code(() => assertMayLogIn(user({ suspendedAt: at }), false))).toBe('ACCOUNT_SUSPENDED');
    expect(code(() => assertMayLogIn(user(), true))).toBe('FORBIDDEN');
    expect(code(() => assertMayLogIn(user(), false))).toBeNull();
  });
});

describe('assertMaySuspend', () => {
  it('protects admin accounts', () => {
    expect(code(() => assertMaySuspend(user()))).toBeNull();
    expect(code(() => assertMaySuspend(user({ role: 'admin' })))).toBe('FORBIDDEN');
  });
});
