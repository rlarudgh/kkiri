import { describe, expect, it } from 'vitest';
import { RevalidateBody, secretMatches } from '@/shared/lib/revalidate';

describe('secretMatches', () => {
  it('requires both values and an exact match', () => {
    expect(secretMatches('abc', 'abc')).toBe(true);
    expect(secretMatches('abd', 'abc')).toBe(false);
    expect(secretMatches('ab', 'abc')).toBe(false);
    expect(secretMatches(null, 'abc')).toBe(false);
    expect(secretMatches('abc', undefined)).toBe(false);
  });
});

describe('RevalidateBody', () => {
  it('accepts known tag shapes', () => {
    expect(
      RevalidateBody.safeParse({ tags: ['study:react-evening', 'studies:featured'] }).success,
    ).toBe(true);
  });
  it('rejects empty, malformed or oversized tag lists', () => {
    expect(RevalidateBody.safeParse({ tags: [] }).success).toBe(false);
    expect(RevalidateBody.safeParse({ tags: ['../etc'] }).success).toBe(false);
    expect(RevalidateBody.safeParse({ tags: Array(21).fill('x') }).success).toBe(false);
  });
});
