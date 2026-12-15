import { describe, expect, it } from 'vitest';
import { formatClock, formatRange, formatTime } from '@/shared/lib';

describe('format', () => {
  it('formats countdowns', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(1499.6)).toBe('25:00');
    expect(formatClock(-3)).toBe('00:00');
  });
  it('formats times in the study timezone', () => {
    expect(formatTime('2026-12-15T11:00:00Z', 'Asia/Seoul')).toBe('20:00');
    expect(formatRange('2026-12-15T11:00:00Z', '2026-12-15T13:00:00Z', 'Asia/Seoul')).toContain(
      '20:00–22:00',
    );
  });
});
