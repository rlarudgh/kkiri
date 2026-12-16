import { describe, expect, it } from 'vitest';
import { decodeCursor, encodeCursor, toPage } from './cursor';
import { parseCookies } from '../sessions/realtime/session.gateway';

describe('cursor', () => {
  it('round-trips and rejects garbage', () => {
    const c = { createdAt: new Date('2026-12-15T00:00:00.000Z'), id: 'abc' };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
    expect(decodeCursor(undefined)).toBeNull();
    expect(decodeCursor('garbage')).toBeNull();
  });

  it('pages limit+1 rows', () => {
    const rows = [1, 2, 3].map((i) => ({ id: String(i), createdAt: new Date(i * 1000) }));
    expect(toPage(rows, 2, (r) => r.id)).toMatchObject({
      items: ['1', '2'],
      nextCursor: expect.any(String),
    });
    expect(toPage(rows, 3, (r) => r.id).nextCursor).toBeNull();
  });
});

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
