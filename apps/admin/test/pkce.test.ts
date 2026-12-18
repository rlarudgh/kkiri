import { describe, expect, it } from 'vitest';
import { challengeOf, createVerifier } from '@/shared/lib/pkce';

describe('pkce', () => {
  it('creates 43-character base64url verifiers the API accepts', () => {
    const v = createVerifier();
    expect(v).toMatch(/^[\w-]{43}$/);
    expect(createVerifier()).not.toBe(v);
  });

  it('derives the S256 challenge (RFC 7636 appendix B)', () => {
    expect(challengeOf('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
  });
});
