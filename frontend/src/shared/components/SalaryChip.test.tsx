import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SalaryChip } from './SalaryChip';

describe('SalaryChip', () => {
  it('renders positive highlighted chip with tabular-nums and icon when salaryRange is provided', () => {
    const { container } = render(<SalaryChip salaryRange="20 - 30 triệu" />);
    const chip = container.firstElementChild;
    expect(chip).toHaveClass('rj-salary-chip', 'rj-tabular-nums');
    expect(chip).not.toHaveClass('rj-salary-chip--neutral');
    expect(screen.getByText('20 - 30 triệu')).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('falls back honestly to "Thỏa thuận" when salaryRange is null or blank', () => {
    const { container, rerender } = render(<SalaryChip salaryRange={null} />);
    expect(container.firstElementChild).toHaveClass('rj-salary-chip--neutral');
    expect(screen.getByText('Thỏa thuận')).toBeInTheDocument();

    rerender(<SalaryChip salaryRange="   " showIcon={false} />);
    expect(screen.getByText('Thỏa thuận')).toBeInTheDocument();
    expect(container.querySelector('svg')).toBeNull();
  });
});
