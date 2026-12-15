import { describe, expect, it } from 'vitest';
import { loginRedirect, pickVariant } from '@/shared/lib/proxy-rules';

describe('loginRedirect', () => {
  it('sends anonymous visitors of /app/** to login with next', () => {
    expect(loginRedirect('/app/sessions/1', '?x=1', false)).toBe(
      '/login?next=%2Fapp%2Fsessions%2F1%3Fx%3D1',
    );
    expect(loginRedirect('/app', '', false)).toBe('/login?next=%2Fapp');
  });
  it('lets sessions and public paths through', () => {
    expect(loginRedirect('/app', '', true)).toBeNull();
    expect(loginRedirect('/studies', '', false)).toBeNull();
    expect(loginRedirect('/apple', '', false)).toBeNull();
  });
});

describe('pickVariant', () => {
  it('keeps a valid assignment', () => {
    expect(pickVariant('b', () => 0)).toBe('b');
  });
  it('assigns by coin flip otherwise', () => {
    expect(pickVariant(undefined, () => 0.1)).toBe('a');
    expect(pickVariant('zzz', () => 0.9)).toBe('b');
  });
});
