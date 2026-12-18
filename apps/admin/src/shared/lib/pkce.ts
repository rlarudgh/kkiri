import { createHash, randomBytes } from 'node:crypto';

/** RFC 7636 verifier: 43 base64url characters from 32 random bytes. */
export const createVerifier = () => randomBytes(32).toString('base64url');

/** S256 code challenge, as the API's exchange endpoint verifies it. */
export const challengeOf = (verifier: string) =>
  createHash('sha256').update(verifier).digest('base64url');
