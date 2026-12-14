import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act, within } from '@testing-library/react';
import { AuthProvider } from '../../identity/context/AuthContext';
import { CandidateSkillAssessment } from '../components/CandidateSkillAssessment';
import { SkillProfilePage } from '../components/SkillProfilePage';
import type { SkillProfileItem } from '../api/skillProfile';
import type { SelfAssessmentTemplate } from '../types/selfAssessment';
import type { SkillComparisonItem } from '../types/skillComparison';
import {
  resetAuthSessionState,
  setAuthSessionHandlers,
  setAuthToken,
} from '../../../shared/api/httpClient';

const okResponse = (body: unknown, status = 200): Response =>
  ({ ok: true, status, json: () => Promise.resolve(body) }) as unknown as Response;

const SAMPLE_SKILLS: SkillProfileItem[] = [
  {
    skill: { id: 1, code: 'JAVA', name: 'Lập trình Java', group: 'PROGRAMMING' },
    verifiedScore: 79.07,
    selfScore: 90,
    level: 'ADVANCED',
    evidences: [],
  },
];

const SAMPLE_TEMPLATE: SelfAssessmentTemplate = {
  templateId: 10,
  templateName: 'Tự đánh giá mặc định',
  position: 'DEFAULT',
  lastSubmittedAt: null,
  nextAvailableAt: null,
  canSubmit: true,
  criteria: [
    {
      skillId: 1,
      skillCode: 'JAVA',
      skillName: 'Lập trình Java',
      description: 'Java Core',
      weight: 100,
    },
  ],
};

const SAMPLE_COMPARISON: SkillComparisonItem[] = [
  {
    skillId: 1,
    skillCode: 'JAVA',
    skill: 'Lập trình Java',
    measured: 79.07,
    self: 90,
    gap: 10.93,
    flag: 'MATCH',
  },
];

const CANDIDATE_USER = {
  id: 1,
  email: 'candidate1@rikkeijobs.test',
  fullName: 'Nguyễn Văn An',
  role: 'CANDIDATE' as const,
  companyId: null,
  lmsUserId: 'lms-sv-001',
  status: 'ACTIVE' as const,
  mustChangePassword: false,
};

describe('CandidateSkillAssessment & SkillProfilePage integration', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetAuthSessionState();
    setAuthSessionHandlers({});
    setAuthToken(null);
    vi.restoreAllMocks();
  });

  it('keeps both tabpanels mounted with hidden attribute, roving tabindex, and Arrow/Home/End keyboard navigation', async () => {
    globalThis.fetch = vi.fn((url: string) => {
      if (url.includes('/skill-comparison')) {
        return Promise.resolve(okResponse(SAMPLE_COMPARISON));
      }
      if (url.includes('/self-assessment/template')) {
        return Promise.resolve(okResponse(SAMPLE_TEMPLATE));
      }
      return Promise.resolve(okResponse([]));
    }) as typeof fetch;

    render(<CandidateSkillAssessment headingLevel={2} />);

    // Wait for both mounted tabpanel initial loads to settle to avoid act() warnings
    expect(await screen.findByText('Tự đánh giá mặc định')).toBeInTheDocument();
    expect(await screen.findByText('Kết quả đo 79.07/100')).toBeInTheDocument();

    const tabComparison = screen.getByRole('tab', { name: 'So sánh' });
    const tabSelf = screen.getByRole('tab', { name: 'Tự đánh giá' });

    expect(tabComparison).toHaveAttribute('aria-selected', 'true');
    expect(tabComparison).toHaveAttribute('tabindex', '0');
    expect(tabSelf).toHaveAttribute('aria-selected', 'false');
    expect(tabSelf).toHaveAttribute('tabindex', '-1');

    const compPanelId = tabComparison.getAttribute('aria-controls')!;
    const selfPanelId = tabSelf.getAttribute('aria-controls')!;
    const compPanel = document.getElementById(compPanelId);
    const selfPanel = document.getElementById(selfPanelId);
    expect(compPanel).toBeInTheDocument();
    expect(selfPanel).toBeInTheDocument();
    expect(compPanel).toHaveAttribute('id', 'sp-panel-comparison');
    expect(compPanel).toHaveAttribute('aria-labelledby', 'sp-tab-comparison');
    expect(selfPanel).toHaveAttribute('id', 'sp-panel-self-assessment');
    expect(selfPanel).toHaveAttribute('aria-labelledby', 'sp-tab-self-assessment');
    expect(compPanel).not.toHaveAttribute('hidden');
    expect(selfPanel).toHaveAttribute('hidden');

    tabComparison.focus();
    fireEvent.keyDown(tabComparison, { key: 'ArrowRight' });

    expect(tabSelf).toHaveFocus();
    expect(tabSelf).toHaveAttribute('aria-selected', 'true');
    expect(tabSelf).toHaveAttribute('tabindex', '0');
    expect(tabComparison).toHaveAttribute('tabindex', '-1');
    expect(selfPanel).not.toHaveAttribute('hidden');
    expect(compPanel).toHaveAttribute('hidden');
    expect(compPanel).toHaveAttribute('id', 'sp-panel-comparison');
    expect(compPanel).toHaveAttribute('aria-labelledby', 'sp-tab-comparison');

    fireEvent.keyDown(tabSelf, { key: 'Home' });
    expect(tabComparison).toHaveFocus();
    expect(tabComparison).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(tabComparison, { key: 'End' });
    expect(tabSelf).toHaveFocus();
    expect(tabSelf).toHaveAttribute('aria-selected', 'true');
  });

  it('moves focus to comparison heading after submit success (never stolen back to hidden submit button) and announces politely', async () => {
    let submitted = false;
    globalThis.fetch = vi.fn((url: string, init?: RequestInit) => {
      if (url.includes('/skill-comparison')) {
        return Promise.resolve(okResponse(SAMPLE_COMPARISON));
      }
      if (url.includes('/self-assessment/template')) {
        return Promise.resolve(
          okResponse(
            submitted
              ? {
                  ...SAMPLE_TEMPLATE,
                  canSubmit: false,
                  lastSubmittedAt: '2026-12-10T10:00:00Z',
                  nextAvailableAt: '2026-12-17T10:00:00Z',
                }
              : SAMPLE_TEMPLATE,
          ),
        );
      }
      if (url.includes('/self-assessments') && init?.method === 'POST') {
        submitted = true;
        return Promise.resolve(okResponse({ id: 55, submittedAt: '2026-12-10T10:00:00Z' }, 201));
      }
      return Promise.resolve(okResponse([]));
    }) as typeof fetch;

    render(<CandidateSkillAssessment headingLevel={2} />);

    fireEvent.click(screen.getByRole('tab', { name: 'Tự đánh giá' }));
    const slider = await screen.findByRole('slider');
    fireEvent.change(slider, { target: { value: '85' } });

    fireEvent.click(screen.getByRole('button', { name: 'Gửi đánh giá' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi đánh giá' }));

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'So sánh' })).toHaveAttribute('aria-selected', 'true');
    });

    const compHeading = screen.getByRole('heading', { name: 'So sánh kết quả đo và tự đánh giá' });
    await waitFor(() => {
      expect(compHeading).toHaveFocus();
    });

    // Wait a tick to ensure setTimeout(0) in restoreDialogFocus never steals focus back
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(compHeading).toHaveFocus();
    expect(screen.getByText('Đã gửi phiếu tự đánh giá.')).toBeInTheDocument();

    // Live Defect #1: switching back to "Tự đánh giá" tab without page reload must show 7-day blocked panel immediately
    fireEvent.click(screen.getByRole('tab', { name: 'Tự đánh giá' }));
    expect(
      await screen.findByText(
        /Bạn đã tự đánh giá vào 10\/12\/2026\. Bạn có thể đánh giá lại từ 17\/12\/2026\./,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xem so sánh' })).toBeInTheDocument();
  });

  it('mounts on SkillProfilePage ONLY for self profile and preserves sequential heading hierarchy without skipped levels', async () => {
    globalThis.fetch = vi.fn((url: string) => {
      if (url.includes('/profiles/me/skills')) {
        return Promise.resolve(okResponse(SAMPLE_SKILLS));
      }
      if (url.includes('/skill-comparison')) {
        return Promise.resolve(okResponse(SAMPLE_COMPARISON));
      }
      if (url.includes('/self-assessment/template')) {
        return Promise.resolve(okResponse(SAMPLE_TEMPLATE));
      }
      return Promise.resolve(okResponse([]));
    }) as typeof fetch;

    const { container, rerender } = render(
      <AuthProvider initialToken="tok" initialUser={CANDIDATE_USER}>
        <SkillProfilePage showLogout={false} showEvaluations={false} headingLevel={1} />
      </AuthProvider>,
    );

    expect(
      await screen.findByRole('heading', { name: 'Đánh giá năng lực', level: 2 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'So sánh kết quả đo và tự đánh giá', level: 3 }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Tự đánh giá mặc định')).toBeInTheDocument();
    expect(await screen.findByText('Kết quả đo 79.07/100')).toBeInTheDocument();

    const headings = Array.from(container.querySelectorAll('h1, h2, h3, h4, h5, h6'));
    const levels = headings.map((el) => Number(el.tagName.slice(1)));
    for (let i = 1; i < levels.length; i += 1) {
      expect(levels[i]! - levels[i - 1]!).toBeLessThanOrEqual(1);
    }

    // Embedded headingLevel={2} on SkillProfilePage yields h2 -> h3 -> h4 without skipped levels
    rerender(
      <AuthProvider initialToken="tok" initialUser={CANDIDATE_USER}>
        <SkillProfilePage showLogout={false} showEvaluations={false} headingLevel={2} />
      </AuthProvider>,
    );
    expect(
      await screen.findByRole('heading', { name: 'Đánh giá năng lực', level: 3 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'So sánh kết quả đo và tự đánh giá', level: 4 }),
    ).toBeInTheDocument();

    // Viewing another user's profile must NOT mount CandidateSkillAssessment
    rerender(
      <AuthProvider initialToken="tok" initialUser={CANDIDATE_USER}>
        <SkillProfilePage
          showLogout={false}
          showEvaluations={false}
          headingLevel={1}
          userId={999}
        />
      </AuthProvider>,
    );
    expect(await screen.findByTestId('overall-competency-score')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Đánh giá năng lực' })).not.toBeInTheDocument();
  });
});
