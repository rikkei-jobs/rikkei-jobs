import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ListSkeleton } from './ListSkeleton';

describe('ListSkeleton', () => {
  it('renders accessible status and busy card placeholders matching count', () => {
    const { container } = render(<ListSkeleton variant="card" count={4} />);
    const status = screen.getByRole('status', { name: 'Đang tải danh sách...' });
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(container.querySelectorAll('.rj-list-skeleton-card')).toHaveLength(4);
  });

  it('renders table-row skeleton placeholders matching count and columns', () => {
    const { container } = render(
      <ListSkeleton variant="table-row" count={3} columns={5} label="Đang tải bảng hồ sơ..." />,
    );
    const status = screen.getByRole('status', { name: 'Đang tải bảng hồ sơ...' });
    expect(status).toHaveAttribute('aria-busy', 'true');
    const rows = container.querySelectorAll('.rj-list-skeleton-row');
    expect(rows).toHaveLength(3);
    expect(rows[0].querySelectorAll('.rj-skeleton')).toHaveLength(5);
  });
});
