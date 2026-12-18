import { describe, expect, it } from 'vitest';
import { loginRedirect } from '@/shared/lib/proxy-rules';

describe('loginRedirect', () => {
  it('sends visitors without a session to login', () => {
    expect(loginRedirect('/', false)).toBe('/login');
    expect(loginRedirect('/users', false)).toBe('/login');
    expect(loginRedirect('/loginx', false)).toBe('/login');
  });

  it('lets the login page, the OAuth round trip and sessions through', () => {
    expect(loginRedirect('/login', false)).toBeNull();
    expect(loginRedirect('/auth/start', false)).toBeNull();
    expect(loginRedirect('/auth/callback', false)).toBeNull();
    expect(loginRedirect('/studies', true)).toBeNull();
  });
});
