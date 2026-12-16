import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ErrorState } from './ErrorState';

describe('ErrorState', () => {
  it('renders role="alert", explicit "Lỗi:" prefix, alert icon, and retry button', () => {
    const onRetry = vi.fn();
    const { container } = render(
      <ErrorState
        title="Không thể tải danh sách"
        message="Kết nối tới máy chủ bị gián đoạn."
        onRetry={onRetry}
      />,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveClass('rj-error-state');
    expect(screen.getByText('Không thể tải danh sách')).toBeInTheDocument();
    expect(screen.getByText('Lỗi:')).toBeInTheDocument();
    expect(screen.getByText(/Kết nối tới máy chủ bị gián đoạn\./)).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('omits retry button when onRetry is not provided', () => {
    render(<ErrorState message="Dữ liệu không hợp lệ." />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('renders title as h2 by default and supports headingLevel 1, 3, 4, and none', () => {
    const { rerender } = render(<ErrorState title="Lỗi mặc định" message="Chi tiết lỗi." />);
    expect(screen.getByRole('heading', { level: 2, name: 'Lỗi mặc định' })).toHaveClass(
      'rj-error-state-title',
    );

    rerender(<ErrorState title="Lỗi cấp 1" message="Chi tiết lỗi." headingLevel={1} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Lỗi cấp 1' })).toHaveClass(
      'rj-error-state-title',
    );

    rerender(<ErrorState title="Lỗi cấp 3" message="Chi tiết lỗi." headingLevel={3} />);
    expect(screen.getByRole('heading', { level: 3, name: 'Lỗi cấp 3' })).toHaveClass(
      'rj-error-state-title',
    );

    rerender(<ErrorState title="Lỗi cấp 4" message="Chi tiết lỗi." headingLevel={4} />);
    expect(screen.getByRole('heading', { level: 4, name: 'Lỗi cấp 4' })).toHaveClass(
      'rj-error-state-title',
    );

    rerender(<ErrorState title="Lỗi không heading" message="Chi tiết lỗi." headingLevel="none" />);
    expect(screen.queryByRole('heading')).toBeNull();
    const paragraph = screen.getByText('Lỗi không heading');
    expect(paragraph.tagName).toBe('P');
    expect(paragraph).toHaveClass('rj-error-state-title');
  });
});
