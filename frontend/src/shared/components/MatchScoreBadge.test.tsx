import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MatchScoreBadge } from './MatchScoreBadge';

describe('MatchScoreBadge', () => {
  it('renders high-match variant (>= 80) with numeric percentage and non-color semantic text', () => {
    const { container } = render(<MatchScoreBadge score={86.4} />);
    const badge = container.firstElementChild;
    expect(badge).toHaveClass('rj-match-badge', 'rj-match-badge--high', 'rj-tabular-nums');
    expect(screen.getByText(/86%/)).toBeInTheDocument();
    expect(screen.getByText(/Phù hợp cao/)).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('renders medium-match (60-79) and low-match (< 60) variants with clamped boundaries', () => {
    const { container, rerender } = render(<MatchScoreBadge score={72} />);
    expect(container.firstElementChild).toHaveClass('rj-match-badge--medium');
    expect(screen.getByText(/Khá phù hợp/)).toBeInTheDocument();

    rerender(<MatchScoreBadge score={45} />);
    expect(container.firstElementChild).toHaveClass('rj-match-badge--low');
    expect(screen.getByText(/Cần bổ sung/)).toBeInTheDocument();

    rerender(<MatchScoreBadge score={120} label="Độ phù hợp" />);
    expect(screen.getByText(/100%/)).toBeInTheDocument();
    expect(screen.getByText(/Độ phù hợp/)).toBeInTheDocument();
  });

  it('renders honest empty fallback when score is null or non-finite', () => {
    const { container } = render(<MatchScoreBadge score={null} />);
    expect(container.firstElementChild).toHaveClass('rj-match-badge--empty');
    expect(screen.getByText('Chưa có điểm')).toBeInTheDocument();
  });
});
