import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WeeklyTasksChart } from '../components/WeeklyTasksChart';

describe('WeeklyTasksChart (TT-03)', () => {
  it('renders a calm Vietnamese empty state when no weekly tasks exist', () => {
    render(<WeeklyTasksChart weeks={[]} headingLevel={3} />);

    expect(
      screen.getByRole('heading', { level: 3, name: 'Số task nghiệm thu theo tuần' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Chưa có task được nghiệm thu theo tuần.')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('renders an accessible inline SVG chart using only --rj-color-* tokens', () => {
    const { container } = render(
      <WeeklyTasksChart
        weeks={[
          { weekStart: '2026-09-07', weekLabel: '07/09', acceptedCount: 2 },
          { weekStart: '2026-09-14', weekLabel: '', acceptedCount: 5 },
          { weekStart: '2026-09-21', weekLabel: '21/09', acceptedCount: 0 },
        ]}
        headingLevel={4}
      />,
    );

    expect(
      screen.getByRole('heading', { level: 4, name: 'Số task nghiệm thu theo tuần' }),
    ).toBeInTheDocument();
    expect(screen.getByText('7 task')).toBeInTheDocument();

    const svg = screen.getByRole('img', {
      name: 'Số task nghiệm thu theo tuần: Tuần 07/09: 2 task; Tuần 14/09: 5 task; Tuần 21/09: 0 task',
    });
    expect(svg.tagName.toLowerCase()).toBe('svg');
    expect(screen.getByText('07/09')).toBeInTheDocument();
    expect(screen.getByText('14/09')).toBeInTheDocument();
    expect(screen.getByText('21/09')).toBeInTheDocument();

    const rawMarkup = container.innerHTML;
    expect(rawMarkup).toContain('var(--rj-color-brand-primary)');
    expect(rawMarkup).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/);
  });

  it('uses horizontal scroll width for more than 5 weeks and supports nestedInWell', () => {
    const weeks = Array.from({ length: 6 }, (_, index) => ({
      weekStart: `2026-10-0${index + 1}`,
      weekLabel: `0${index + 1}/10`,
      acceptedCount: index + 1,
    }));

    const { container } = render(<WeeklyTasksChart weeks={weeks} nestedInWell />);

    const section = container.querySelector('section');
    expect(section).toHaveClass('rj-divider-top');
    const svg = screen.getByRole('img');
    expect(svg.getAttribute('style')).toContain('min-width');
  });
});
