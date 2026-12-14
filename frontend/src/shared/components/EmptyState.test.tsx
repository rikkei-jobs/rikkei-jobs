import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
  it('renders honest status message, icon, description, and optional action', () => {
    const { container } = render(
      <EmptyState
        icon="search"
        title="Không tìm thấy việc làm phù hợp"
        description="Hãy thử bỏ bớt bộ lọc để xem thêm vị trí đang tuyển."
        action={<button type="button">Đặt lại bộ lọc</button>}
      />,
    );

    const status = screen.getByRole('status');
    expect(status).toHaveClass('rj-empty-state', 'rj-empty-state--centered');
    expect(screen.getByText('Không tìm thấy việc làm phù hợp')).toBeInTheDocument();
    expect(
      screen.getByText('Hãy thử bỏ bớt bộ lọc để xem thêm vị trí đang tuyển.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đặt lại bộ lọc' })).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('supports compact left-aligned mode without optional description or action', () => {
    const { container } = render(<EmptyState title="Chưa có dữ liệu" compact />);
    expect(container.firstElementChild).not.toHaveClass('rj-empty-state--centered');
    expect(screen.getByText('Chưa có dữ liệu')).toBeInTheDocument();
  });

  it('renders title as h2 by default and supports headingLevel 1, 3, 4, and none', () => {
    const { rerender } = render(<EmptyState title="Trống mặc định" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Trống mặc định' })).toHaveClass(
      'rj-empty-state-title',
    );

    rerender(<EmptyState title="Trống cấp 1" headingLevel={1} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Trống cấp 1' })).toHaveClass(
      'rj-empty-state-title',
    );

    rerender(<EmptyState title="Trống cấp 3" headingLevel={3} />);
    expect(screen.getByRole('heading', { level: 3, name: 'Trống cấp 3' })).toHaveClass(
      'rj-empty-state-title',
    );

    rerender(<EmptyState title="Trống cấp 4" headingLevel={4} />);
    expect(screen.getByRole('heading', { level: 4, name: 'Trống cấp 4' })).toHaveClass(
      'rj-empty-state-title',
    );

    rerender(<EmptyState title="Trống không heading" headingLevel="none" />);
    expect(screen.queryByRole('heading')).toBeNull();
    const paragraph = screen.getByText('Trống không heading');
    expect(paragraph.tagName).toBe('P');
    expect(paragraph).toHaveClass('rj-empty-state-title');
  });
});
