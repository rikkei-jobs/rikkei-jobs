import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Pagination } from './Pagination';

describe('Pagination', () => {
  it('returns null when totalPages <= 1', () => {
    const { container } = render(
      <Pagination currentPage={1} totalPages={1} onPageChange={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders accessible pagination controls, current page state, and tabular summary', () => {
    const onPageChange = vi.fn();
    render(
      <Pagination
        currentPage={2}
        totalPages={5}
        totalItems={48}
        onPageChange={onPageChange}
        ariaLabel="Phân trang danh sách hồ sơ"
      />,
    );

    const nav = screen.getByRole('navigation', { name: 'Phân trang danh sách hồ sơ' });
    expect(nav).toBeInTheDocument();
    expect(screen.getByText('Trang 2 / 5 (48 mục)')).toHaveClass('rj-tabular-nums');

    const currentBtn = screen.getByRole('button', { name: 'Trang 2' });
    expect(currentBtn).toHaveAttribute('aria-current', 'page');

    fireEvent.click(screen.getByRole('button', { name: 'Trang trước' }));
    expect(onPageChange).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(onPageChange).toHaveBeenCalledWith(3);

    fireEvent.click(screen.getByRole('button', { name: 'Trang 4' }));
    expect(onPageChange).toHaveBeenCalledWith(4);
  });

  it('disables prev on first page, next on last page, and renders ellipsis for many pages', () => {
    const onPageChange = vi.fn();
    const { rerender } = render(
      <Pagination currentPage={1} totalPages={12} onPageChange={onPageChange} />,
    );

    expect(screen.getByRole('button', { name: 'Trang trước' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Trang sau' })).not.toBeDisabled();
    expect(screen.getByText('...')).toBeInTheDocument();

    rerender(<Pagination currentPage={12} totalPages={12} onPageChange={onPageChange} />);
    expect(screen.getByRole('button', { name: 'Trang sau' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Trang trước' })).not.toBeDisabled();
  });
});
