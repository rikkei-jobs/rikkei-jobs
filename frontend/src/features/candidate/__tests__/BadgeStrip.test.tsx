import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { BadgeStrip } from '../components/BadgeStrip';
import type { CandidateBadge } from '../api/skillProfile';

const EARNED_BADGE: CandidateBadge = {
  id: 1,
  code: 'JAVA_MASTER',
  name: 'Java Thành thạo',
  icon: 'award',
  grantedAt: '2026-11-20T08:00:00Z',
  revokedAt: null,
  active: true,
  rule: {
    type: 'SKILL_SCORE',
    skillCode: 'JAVA',
    minScore: 85,
    minSources: 2,
  },
};

const REVOKED_BADGE: CandidateBadge = {
  id: 2,
  code: 'IOC_COMPLETED',
  name: 'Hoàn thành IOC',
  icon: 'badge-check',
  grantedAt: '2026-10-15T08:00:00Z',
  revokedAt: '2026-11-25T10:30:00Z',
  active: false,
  rule: {
    type: 'INTERNSHIP_FINAL_SCORE',
    minScore: 7,
    sourceCodePrefix: 'IOC-JB',
  },
};

const FALLBACK_ICON_BADGE: CandidateBadge = {
  id: 3,
  code: 'SECURITY_CHAMP',
  name: 'Bảo mật cơ bản',
  icon: 'unknown-icon-name',
  grantedAt: '2026-11-01T00:00:00Z',
  revokedAt: null,
  active: true,
  rule: {
    type: 'SKILL_SCORE',
    skillCode: 'SECURITY',
    minScore: 70,
    minSources: 1,
  },
};

describe('BadgeStrip', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-scroll-locked');
  });

  it('renders empty message with default h2 heading when badges list is empty', () => {
    render(<BadgeStrip badges={[]} />);

    const heading = screen.getByRole('heading', { level: 2, name: 'Huy hiệu năng lực' });
    expect(heading).toBeInTheDocument();
    expect(
      screen.getByText('Chưa có huy hiệu. Huy hiệu sẽ được cấp khi bạn đạt đủ điều kiện.'),
    ).toBeInTheDocument();
  });

  it('renders earned and revoked badges using Direction A button classes and curated SVG icons without emojis or legacy symbols', () => {
    const { container } = render(
      <BadgeStrip badges={[EARNED_BADGE, REVOKED_BADGE, FALLBACK_ICON_BADGE]} headingLevel={3} />,
    );

    expect(
      screen.getByRole('heading', { level: 3, name: 'Huy hiệu năng lực' }),
    ).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/[★×]/);
    expect(container.querySelector('.rj-sp-badge-revoked')).toBeNull();
    expect(container.querySelector('.sp-badge-revoked')).toBeNull();

    const earnedBtn = screen.getByRole('button', { name: /Java Thành thạo/i });
    expect(earnedBtn).toHaveClass('rj-btn', 'rj-btn-secondary', 'rj-btn-sm');
    expect(earnedBtn.querySelector('svg.rj-icon')).toBeInTheDocument();

    const revokedBtn = screen.getByRole('button', { name: /Hoàn thành IOC, đã thu hồi/i });
    expect(revokedBtn).toHaveClass('rj-btn', 'rj-btn-quiet', 'rj-btn-sm');
    const revokedPill = within(revokedBtn).getByText('Đã thu hồi');
    expect(revokedPill).toHaveClass('rj-badge', 'rj-badge-neutral');

    const fallbackBtn = screen.getByRole('button', { name: /Bảo mật cơ bản/i });
    expect(fallbackBtn.querySelector('svg.rj-icon')).toBeInTheDocument();
  });

  it('opens a portaled modal with rule details, dates, scroll lock, focus trap, Escape, backdrop click, and focus restoration', () => {
    render(<BadgeStrip badges={[EARNED_BADGE, REVOKED_BADGE]} headingLevel={2} />);

    const earnedBtn = screen.getByRole('button', { name: /Java Thành thạo/i });
    earnedBtn.focus();
    fireEvent.click(earnedBtn);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass('rj-dialog');
    expect(dialog.parentElement).toHaveClass('rj-dialog-backdrop');
    expect(dialog.parentElement?.parentElement).toBe(document.body);
    expect(document.documentElement).toHaveAttribute('data-scroll-locked', 'true');

    const dialogTitle = within(dialog).getByRole('heading', { level: 2, name: 'Java Thành thạo' });
    expect(dialogTitle).toHaveClass('rj-dialog-title');

    expect(within(dialog).getByText(/JAVA/)).toBeInTheDocument();
    expect(within(dialog).getByText(/85\/100/)).toBeInTheDocument();
    expect(within(dialog).getByText(/2 nguồn/)).toBeInTheDocument();
    expect(within(dialog).getByText(/20\/11\/2026/)).toBeInTheDocument();
    expect(dialog.textContent).not.toContain('×');

    const closeIconBtn = within(dialog).getByRole('button', { name: 'Đóng điều kiện huy hiệu' });
    const closeFooterBtn = within(dialog).getByRole('button', { name: 'Đóng' });
    expect(closeIconBtn.querySelector('svg.rj-icon')).toBeInTheDocument();

    // Tab trap: Shift+Tab on first focusable wraps to last, Tab on last wraps to first
    closeIconBtn.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(closeFooterBtn).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Tab' });
    expect(closeIconBtn).toHaveFocus();

    // Escape closes and restores focus to trigger
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.documentElement).not.toHaveAttribute('data-scroll-locked');
    expect(earnedBtn).toHaveFocus();

    // Open revoked badge and verify final_score rule + revokedAt + backdrop close
    const revokedBtn = screen.getByRole('button', { name: /Hoàn thành IOC, đã thu hồi/i });
    revokedBtn.focus();
    fireEvent.click(revokedBtn);

    const revokedDialog = screen.getByRole('dialog');
    expect(within(revokedDialog).getByText(/final_score >= 7/i)).toBeInTheDocument();
    expect(within(revokedDialog).getByText(/IOC-JB/)).toBeInTheDocument();
    expect(within(revokedDialog).getByText(/15\/10\/2026/)).toBeInTheDocument();
    expect(within(revokedDialog).getByText(/25\/11\/2026/)).toBeInTheDocument();

    const backdrop = revokedDialog.parentElement!;
    fireEvent.click(backdrop);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(revokedBtn).toHaveFocus();
  });
});
