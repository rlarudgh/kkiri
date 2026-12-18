import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster, toast } from '@/shared/ui';

beforeEach(() => {
  vi.useFakeTimers();
  render(<Toaster />);
});
afterEach(() => {
  act(() => vi.runAllTimers());
  cleanup();
  vi.useRealTimers();
});

const messages = () => screen.queryAllByText(/저장했어요|^#\d$/).map((n) => n.textContent);

describe('toast', () => {
  it('shows a message in a live region and hides it after 3 seconds', () => {
    act(() => toast('저장했어요'));
    expect(screen.getByRole('status').textContent).toContain('저장했어요');
    act(() => vi.advanceTimersByTime(2999));
    expect(messages()).toEqual(['저장했어요']);
    act(() => vi.advanceTimersByTime(1));
    expect(messages()).toEqual([]);
  });

  it('keeps only the newest three', () => {
    act(() => ['#1', '#2', '#3', '#4'].forEach((m) => toast(m)));
    expect(messages()).toEqual(['#2', '#3', '#4']);
  });

  it('can be dismissed early', () => {
    act(() => toast('저장했어요'));
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(messages()).toEqual([]);
  });
});
