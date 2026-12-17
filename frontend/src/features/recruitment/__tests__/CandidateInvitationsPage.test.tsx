import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../identity/context/AuthContext';
import type { UserDto } from '../../identity/types';
import { resetScrollLockForTests } from '../../../shared/utils/scrollLock';
import { CandidateInvitationsPage } from '../pages/CandidateInvitationsPage';

function okJson(data: unknown, status = 200): Response {
  return {
    ok: true,
    status,
    json: () => Promise.resolve(data),
    text: () => Promise.resolve(JSON.stringify(data)),
    headers: new Headers({ 'Content-Type': 'application/json' }),
  } as Response;
}

function errorJson(status: number, code: string, message: string): Response {
  return {
    ok: false,
    status,
    statusText: code,
    json: () => Promise.resolve({ code, message }),
    text: () => Promise.resolve(JSON.stringify({ code, message })),
    headers: new Headers({ 'Content-Type': 'application/json' }),
  } as Response;
}

const CANDIDATE_USER: UserDto = {
  id: 201,
  email: 'ungvien@rikkei.example.vn',
  fullName: 'Nguyễn Văn Ứng Viên',
  role: 'CANDIDATE',
  companyId: null,
  status: 'ACTIVE',
  lmsUserId: '1001',
  mustChangePassword: false,
};

const SENT_ELIGIBLE_INVITATION = {
  id: 1,
  jobId: 12,
  jobTitle: 'Kỹ sư Java Spring Boot',
  companyName: 'Rikkei Tech',
  jobStatus: 'APPROVED',
  jobDeadline: '2028-12-31T23:59:59+07:00',
  jobEligibleToApply: true,
  message: 'Rất ấn tượng với hồ sơ Java của bạn, mời bạn ứng tuyển!',
  status: 'SENT' as const,
  createdAt: '2026-12-16T09:00:00Z',
  updatedAt: '2026-12-16T09:00:00Z',
};

const SENT_EXPIRED_INVITATION = {
  id: 2,
  jobId: 15,
  jobTitle: 'Frontend React Intern',
  companyName: 'Rikkei Labs',
  jobStatus: 'CLOSED',
  jobDeadline: '2025-01-01T23:59:59+07:00',
  jobEligibleToApply: false,
  message: 'Mời bạn nộp CV thực tập.',
  status: 'SENT' as const,
  createdAt: '2026-12-15T09:00:00Z',
  updatedAt: '2026-12-15T09:00:00Z',
};

describe('CandidateInvitationsPage (DN-03)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
    resetScrollLockForTests();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetScrollLockForTests();
  });

  it('renders invitations, disables Apply for ineligible JD, opens ApplyDialog and refreshes to APPLIED on success', async () => {
    let applied = false;
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/v1/me/invitations')) {
        return Promise.resolve(
          okJson([
            applied ? { ...SENT_ELIGIBLE_INVITATION, status: 'APPLIED' } : SENT_ELIGIBLE_INVITATION,
            SENT_EXPIRED_INVITATION,
          ]),
        );
      }
      if (url.endsWith('/api/v1/cvs')) {
        return Promise.resolve(
          okJson([
            {
              id: 31,
              name: 'CV Java Fullstack',
              targetPosition: 'Backend Developer',
              createdAt: '2026-12-01T08:00:00Z',
              updatedAt: '2026-12-10T08:00:00Z',
            },
          ]),
        );
      }
      if (url.endsWith('/api/v1/jobs/12/apply') && init?.method === 'POST') {
        applied = true;
        return Promise.resolve(
          okJson(
            {
              id: 88,
              jobId: 12,
              jobTitle: 'Kỹ sư Java Spring Boot',
              companyName: 'Rikkei Tech',
              cvId: 31,
              cvSnapshotUrl: '/api/v1/me/applications/88/cv-snapshot',
              coverLetter: null,
              status: 'SUBMITTED',
              canWithdraw: true,
              createdAt: '2026-12-17T09:00:00Z',
              updatedAt: '2026-12-17T09:00:00Z',
              histories: [],
            },
            201,
          ),
        );
      }
      return Promise.resolve(okJson({}));
    });
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <AuthProvider initialToken="jwt" initialUser={CANDIDATE_USER}>
        <MemoryRouter initialEntries={['/candidate/invitations']}>
          <Routes>
            <Route path="/candidate/invitations" element={<CandidateInvitationsPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText('Kỹ sư Java Spring Boot')).toBeInTheDocument();
    expect(screen.getByText('Frontend React Intern')).toBeInTheDocument();

    const expiredCard = screen.getByRole('article', { name: 'Lời mời Frontend React Intern' });
    expect(within(expiredCard).getByRole('button', { name: /Ứng tuyển/i })).toBeDisabled();
    expect(
      within(expiredCard).getByText('Tin tuyển dụng đã đóng hoặc hết hạn.'),
    ).toBeInTheDocument();

    const eligibleCard = screen.getByRole('article', { name: 'Lời mời Kỹ sư Java Spring Boot' });
    fireEvent.click(within(eligibleCard).getByRole('button', { name: /Ứng tuyển/i }));

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('CV Java Fullstack')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByText('CV Java Fullstack'));
    fireEvent.click(within(dialog).getByRole('button', { name: /Gửi hồ sơ ứng tuyển/i }));

    expect(await within(dialog).findByText('Nộp hồ sơ thành công')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(eligibleCard).getByText('Đã ứng tuyển')).toBeInTheDocument();
    });
  });

  it('declines an invitation via accessible confirm dialog with Escape focus restore and 409 error handling', async () => {
    let failDecline = true;
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/v1/me/invitations')) {
        return Promise.resolve(okJson([SENT_ELIGIBLE_INVITATION]));
      }
      if (url.endsWith('/api/v1/me/invitations/1/decline') && init?.method === 'POST') {
        if (failDecline) {
          return Promise.resolve(
            errorJson(409, 'INVALID_STATUS', 'Lời mời đã được xử lý trước đó.'),
          );
        }
        return Promise.resolve(okJson({ ...SENT_ELIGIBLE_INVITATION, status: 'DECLINED' }));
      }
      return Promise.resolve(okJson({}));
    });
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <AuthProvider initialToken="jwt" initialUser={CANDIDATE_USER}>
        <MemoryRouter initialEntries={['/candidate/invitations']}>
          <Routes>
            <Route path="/candidate/invitations" element={<CandidateInvitationsPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    const card = await screen.findByRole('article', { name: 'Lời mời Kỹ sư Java Spring Boot' });
    const declineTrigger = within(card).getByRole('button', { name: 'Từ chối' });
    declineTrigger.focus();
    fireEvent.click(declineTrigger);

    const dialog = await screen.findByRole('dialog');
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(declineTrigger).toHaveFocus();
    });

    fireEvent.click(declineTrigger);
    const reopened = await screen.findByRole('dialog');
    fireEvent.click(within(reopened).getByRole('button', { name: 'Xác nhận từ chối' }));
    expect(
      await within(reopened).findByText('Lời mời đã được xử lý trước đó.'),
    ).toBeInTheDocument();

    failDecline = false;
    fireEvent.click(within(reopened).getByRole('button', { name: 'Xác nhận từ chối' }));
    expect(
      await screen.findByText('Đã từ chối lời mời ứng tuyển vị trí "Kỹ sư Java Spring Boot".'),
    ).toBeInTheDocument();
    expect(within(card).getByText('Đã từ chối')).toBeInTheDocument();
  });

  it('shows empty state, error retry, and aborts pending fetch on unmount', async () => {
    let capturedSignal: AbortSignal | undefined;
    let shouldFail = true;

    const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      capturedSignal = init?.signal as AbortSignal | undefined;
      if (shouldFail) {
        return Promise.reject(new Error('Lỗi kết nối'));
      }
      return Promise.resolve(okJson([]));
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { unmount } = render(
      <AuthProvider initialToken="jwt" initialUser={CANDIDATE_USER}>
        <MemoryRouter initialEntries={['/candidate/invitations']}>
          <Routes>
            <Route path="/candidate/invitations" element={<CandidateInvitationsPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText('Không thể tải danh sách lời mời')).toBeInTheDocument();
    shouldFail = false;
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));
    expect(await screen.findByText('Chưa có lời mời ứng tuyển nào')).toBeInTheDocument();
    expect(capturedSignal?.aborted).toBe(false);

    act(() => {
      unmount();
    });
    expect(capturedSignal?.aborted).toBe(true);
  });
});
