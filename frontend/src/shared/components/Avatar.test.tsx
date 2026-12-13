import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CompanyAvatar, UserAvatar } from './Avatar';

describe('Avatar components', () => {
  it('computes clean Vietnamese initials and deterministic tone classes across casings', () => {
    const { rerender, container } = render(<UserAvatar name="Đỗ Thị Mỹ" />);
    expect(screen.getByText('ĐM')).toBeInTheDocument();

    rerender(<CompanyAvatar name="Công ty Cổ phần Rikkei" />);
    expect(screen.getByText('CR')).toBeInTheDocument();

    rerender(<CompanyAvatar name="   " />);
    expect(screen.getByText('?')).toBeInTheDocument();

    rerender(<CompanyAvatar name="RikkeiSoft" />);
    expect(screen.getByText('RI')).toBeInTheDocument();
    const toneClassA = Array.from(container.firstElementChild?.classList ?? []).find((c) =>
      c.startsWith('rj-avatar-tone-'),
    );
    expect(toneClassA).toMatch(/^rj-avatar-tone-[0-5]$/);

    rerender(<CompanyAvatar name="rikkeisoft" />);
    const toneClassB = Array.from(container.firstElementChild?.classList ?? []).find((c) =>
      c.startsWith('rj-avatar-tone-'),
    );
    expect(toneClassB).toBe(toneClassA);
  });

  it('renders CompanyAvatar monogram with token tone class when logoUrl is absent', () => {
    const { container } = render(<CompanyAvatar name="FPT Software" size="md" />);
    const root = container.firstElementChild;
    expect(root).toHaveClass('rj-avatar', 'rj-avatar--company', 'rj-avatar--md');
    expect(root?.className).toMatch(/rj-avatar-tone-[0-5]/);
    expect(root).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('FS')).toBeInTheDocument();
  });

  it('renders CompanyAvatar image when logoUrl is valid and falls back to monogram on error', () => {
    render(
      <CompanyAvatar
        name="RikkeiSoft"
        logoUrl="https://res.cloudinary.com/demo/image/upload/logo.png"
        size="lg"
        aria-label="Logo RikkeiSoft"
      />,
    );

    const img = screen.getByRole('img', { name: 'Logo RikkeiSoft' });
    expect(img).toHaveAttribute('src', 'https://res.cloudinary.com/demo/image/upload/logo.png');

    fireEvent.error(img);
    expect(screen.getByText('RI')).toBeInTheDocument();
  });

  it('rejects unsafe javascript: URLs and renders UserAvatar monogram cleanly', () => {
    const { container } = render(
      <UserAvatar name="Nguyễn Văn An" avatarUrl="javascript:alert(1)" size="sm" />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.firstElementChild).toHaveClass('rj-avatar--user', 'rj-avatar--sm');
    expect(screen.getByText('NA')).toBeInTheDocument();
  });
});
