import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PageHeader } from './PageHeader';

describe('PageHeader', () => {
  it('renders h1 heading, optional kicker, subtitle, breadcrumb, and actions slot', () => {
    render(
      <PageHeader
        kicker="Việc làm gợi ý"
        title="Cơ hội việc làm phù hợp"
        subtitle="Danh sách vị trí phù hợp với hồ sơ năng lực của bạn."
        breadcrumb={<nav aria-label="Breadcrumb">Trang chủ / Việc làm</nav>}
        actions={<button type="button">Làm mới</button>}
        titleTestId="jobs-page-title"
      />,
    );

    const heading = screen.getByRole('heading', { level: 1, name: 'Cơ hội việc làm phù hợp' });
    expect(heading).toHaveAttribute('data-testid', 'jobs-page-title');
    expect(screen.getByText('Việc làm gợi ý')).toBeInTheDocument();
    expect(
      screen.getByText('Danh sách vị trí phù hợp với hồ sơ năng lực của bạn.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Làm mới' })).toBeInTheDocument();
  });

  it('supports headingLevel={2} when nested below another page heading', () => {
    render(<PageHeader title="Chi tiết hồ sơ" headingLevel={2} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Chi tiết hồ sơ' })).toBeInTheDocument();
  });
});
