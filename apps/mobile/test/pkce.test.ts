import { createHash, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { base64Url, challengeFor, verifierFrom } from '../src/pkce';

describe('pkce', () => {
  it('encodes base64url without padding for every remainder length', () => {
    for (let len = 0; len < 40; len++) {
      const bytes = randomBytes(len);
      expect(base64Url(bytes)).toBe(bytes.toString('base64url'));
    }
  });

  it('makes a 43-character verifier from 32 bytes', () => {
    const v = verifierFrom(randomBytes(32));
    expect(v).toMatch(/^[\w-]{43}$/);
    expect(() => verifierFrom(randomBytes(16))).toThrow();
  });

  it('derives the S256 challenge the API verifies', async () => {
    const verifier = verifierFrom(randomBytes(32));
    const sha256 = async (d: Uint8Array) => {
      const h = createHash('sha256').update(d).digest();
      return h.buffer.slice(h.byteOffset, h.byteOffset + h.byteLength);
    };
    expect(await challengeFor(verifier, sha256)).toBe(
      createHash('sha256').update(verifier).digest('base64url'),
    );
  });
});
