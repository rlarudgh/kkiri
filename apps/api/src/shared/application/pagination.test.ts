import { describe, expect, it } from 'vitest';
import { decodeCursor, encodeCursor, toPage } from './pagination';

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
