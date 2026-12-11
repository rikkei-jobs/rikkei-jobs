import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SectionTitle } from './SectionTitle';

describe('SectionTitle', () => {
  it('renders heading, tabular count pill, subtitle, and right action slot', () => {
    render(
      <SectionTitle
        id="recommended-jobs"
        title="Việc làm đề xuất"
        count={12}
        subtitle="Sắp xếp theo mức độ phù hợp kỹ năng."
        actions={<a href="/candidate/jobs">Xem tất cả</a>}
      />,
    );

    const heading = screen.getByRole('heading', { level: 2, name: 'Việc làm đề xuất' });
    expect(heading).toHaveAttribute('id', 'recommended-jobs');
    const countPill = screen.getByText('12');
    expect(countPill).toHaveClass('rj-section-title-count', 'rj-tabular-nums');
    expect(screen.getByText('Sắp xếp theo mức độ phù hợp kỹ năng.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem tất cả' })).toBeInTheDocument();
  });

  it('supports custom headingLevel and omits optional slots when absent', () => {
    const { container } = render(<SectionTitle title="Kỹ năng bắt buộc" headingLevel={3} />);
    expect(screen.getByRole('heading', { level: 3, name: 'Kỹ năng bắt buộc' })).toBeInTheDocument();
    expect(container.querySelector('.rj-section-title-count')).toBeNull();
    expect(container.querySelector('.rj-section-title-actions')).toBeNull();
  });
});
