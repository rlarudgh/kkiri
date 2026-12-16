import { describe, expect, it } from 'vitest';
import { parseCookies, readBearer } from './token';

describe('parseCookies', () => {
  it('parses and decodes cookie headers', () => {
    expect(parseCookies('a=1; kkiri_session=x%2By; bad; c=%E0%A4%A')).toEqual({
      a: '1',
      kkiri_session: 'x+y',
      c: '%E0%A4%A',
    });
    expect(parseCookies(undefined)).toEqual({});
  });
});

describe('readBearer', () => {
  it('reads the token case-insensitively', () => {
    expect(readBearer('bearer abc')).toBe('abc');
    expect(readBearer('Basic abc')).toBeUndefined();
    expect(readBearer(undefined)).toBeUndefined();
  });
});
