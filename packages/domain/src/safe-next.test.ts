import { describe, expect, it } from 'vitest';
import { safeNextPath } from './safe-next';

describe('safeNextPath', () => {
  it.each(['/app', '/app/sessions/123?tab=goals', '/studies/react-study'])('keeps %s', (p) => {
    expect(safeNextPath(p)).toBe(p);
  });

  it.each([
    [null],
    [undefined],
    [''],
    ['https://evil.com'],
    ['//evil.com'],
    ['/\\evil.com'],
    ['%2F%2Fevil.com'],
    ['/%2Fevil.com'],
    ['/%5Cevil.com'],
    ['/app\u0000'],
    ['/app%0d%0aSet-Cookie:x'],
    ['/%E0%A4%A'],
    ['javascript:alert(1)'],
  ])('falls back for %j', (p) => {
    expect(safeNextPath(p)).toBe('/app');
  });
});
