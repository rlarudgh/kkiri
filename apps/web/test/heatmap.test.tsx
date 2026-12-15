import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ContributionHeatmap } from '@/widgets/contribution-heatmap';

describe('ContributionHeatmap', () => {
  it('draws one cell per day and sums activity', () => {
    const { container } = render(
      <ContributionHeatmap
        year={2026}
        activity={[
          { date: '2026-01-01', count: 2 },
          { date: '2026-12-31', count: 6 },
        ]}
      />,
    );
    expect(container.querySelectorAll('rect')).toHaveLength(365);
    expect(screen.getByRole('img', { name: '2026년 활동 8회' })).toBeTruthy();
    expect(container.querySelector('rect title')?.textContent).toBe('2026-01-01: 2회');
  });
});
