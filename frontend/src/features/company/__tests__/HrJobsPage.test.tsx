import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../identity/context/AuthContext';
import { SharedAppLayout } from '../../identity/components/SharedAppLayout';
import type { UserDto } from '../../identity/types';
import { HrJobsPage } from '../pages/HrJobsPage';
import type { HrJobApplicationSummary } from '../types/hrJob.types';

function makeHrUser(): UserDto {
  return {
    id: 10,
    email: 'hr@rikkei.example.vn',
    fullName: 'Nguyễn Minh HR',
    role: 'HR',
    companyId: 5,
    status: 'ACTIVE',
    lmsUserId: null,
    mustChangePassword: false,
  };
}

function makeJobSummary(overrides: Partial<HrJobApplicationSummary> = {}): HrJobApplicationSummary {
  return {
    id: 1,
    title: 'Backend Java Intern',
    companyId: 5,
    companyName: 'Rikkei Tech',
    position: 'Backend Developer',
    level: 'INTERN',
    type: 'INTERNSHIP',
    preferredBatch: 'Batch 2026-Q3',
    durationWeeks: 12,
    quantity: 3,
    city: 'Hà Nội',
    address: 'Tòa nhà Sông Đà',
    location: 'Hà Nội',
    workMode: 'ONSITE',
    salaryMin: 5,
    salaryMax: 8,
    salaryRange: '5 - 8 triệu',
    deadline: '2028-12-31T23:59:59+07:00',
    status: 'DRAFT',
    effectiveStatus: 'DRAFT',
    expired: false,
    rejectionReason: null,
    createdAt: '2026-12-01T09:00:00Z',
    updatedAt: '2026-12-01T09:00:00Z',
    skills: [],
    statusCounts: {
      submitted: 0,
      screening: 0,
      interview: 0,
      offer: 0,
      hired: 0,
      rejected: 0,
    },
    totalApplications: 0,
    shortlistCount: 0,
    ...overrides,
  };
}

function okJson(data: unknown, status = 200): Response {
  return {
    ok: true,
    status,
    json: () => Promise.resolve(data),
    text: () => Promise.resolve(JSON.stringify(data)),
    headers: new Headers({ 'Content-Type': 'application/json' }),
  } as Response;
}

describe('HrJobsPage (DN-02)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('loads jobs summary with applicant status counts, INTERNSHIP metadata, REJECTED reason, and filters by status tab', async () => {
    const draftJob = makeJobSummary({
      id: 1,
      title: 'Thực tập sinh Java',
      status: 'DRAFT',
      effectiveStatus: 'DRAFT',
      statusCounts: {
        submitted: 3,
        screening: 2,
        interview: 1,
        offer: 0,
        hired: 0,
        rejected: 1,
      },
      totalApplications: 7,
      shortlistCount: 4,
    });
    const rejectedJob = makeJobSummary({
      id: 2,
      title: 'Frontend React Junior',
      level: 'JUNIOR',
      type: 'FULLTIME',
      preferredBatch: null,
      durationWeeks: null,
      workMode: 'HYBRID',
      status: 'REJECTED',
      effectiveStatus: 'REJECTED',
      rejectionReason: 'Mô tả yêu cầu kinh nghiệm chưa đầy đủ',
    });

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('status=REJECTED')) {
        return Promise.resolve(
          okJson({ items: [rejectedJob], page: 1, size: 10, totalItems: 1, totalPages: 1 }),
        );
      }
      return Promise.resolve(
        okJson({
          items: [draftJob, rejectedJob],
          page: 1,
          size: 10,
          totalItems: 2,
          totalPages: 1,
        }),
      );
    });
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/hr/jobs']}>
        <Routes>
          <Route path="/hr/jobs" element={<HrJobsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Thực tập sinh Java')).toBeInTheDocument();
    expect(screen.getByText('Đợt: Batch 2026-Q3 · 12 tuần')).toBeInTheDocument();
    expect(screen.getByText('Mới nộp: 3')).toBeInTheDocument();
    expect(screen.getByText('Sàng lọc: 2')).toBeInTheDocument();
    expect(screen.getByText('Phỏng vấn: 1')).toBeInTheDocument();
    expect(screen.getByText(/Quan tâm: 4/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Hồ sơ \(7\)/i })).toHaveAttribute(
      'href',
      '/hr/jobs/1/applications',
    );
    const findCandidatesLinks = screen.getAllByRole('link', { name: /Tìm ứng viên/i });
    expect(findCandidatesLinks[0]).toHaveAttribute('href', '/hr/jobs/1/candidates');
    expect(screen.getByText('Frontend React Junior')).toBeInTheDocument();
    expect(
      screen.getByText('Lý do trả lại: Mô tả yêu cầu kinh nghiệm chưa đầy đủ'),
    ).toBeInTheDocument();

    const createLink = screen.getByRole('link', { name: /Tạo JD mới/i });
    expect(createLink).toHaveAttribute('href', '/hr/jobs/new');

    fireEvent.click(screen.getByRole('tab', { name: 'Bị trả lại' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/api/v1/companies/me/jobs/summary?page=1&size=10&status=REJECTED'),
        expect.anything(),
      );
    });
    expect(screen.queryByText('Thực tập sinh Java')).not.toBeInTheDocument();
    expect(screen.getByText('Frontend React Junior')).toBeInTheDocument();
  });

  it('submits a DRAFT JD via POST /submit and opens/closes confirm modal on Escape with focus restore', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    const job = makeJobSummary({
      id: 7,
      title: 'QA Automation Engineer',
      status: 'DRAFT',
      effectiveStatus: 'DRAFT',
    });

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/v1/jobs/7/submit') && init?.method === 'POST') {
        return Promise.resolve(okJson({ ...job, status: 'PENDING', effectiveStatus: 'PENDING' }));
      }
      if (url.endsWith('/api/v1/jobs/7/close') && init?.method === 'POST') {
        return Promise.resolve(okJson({ ...job, status: 'CLOSED', effectiveStatus: 'CLOSED' }));
      }
      return Promise.resolve(
        okJson({ items: [job], page: 1, size: 10, totalItems: 1, totalPages: 1 }),
      );
    });
    globalThis.fetch = fetchMock as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/hr/jobs']}>
        <Routes>
          <Route path="/hr/jobs" element={<HrJobsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('QA Automation Engineer')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Gửi duyệt/i }));
    expect(
      await screen.findByText(/Đã gửi duyệt JD "QA Automation Engineer"./),
    ).toBeInTheDocument();

    const closeBtn = await screen.findByRole('button', { name: /Đóng JD/i });
    fireEvent.click(closeBtn);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Xác nhận đóng tin tuyển dụng')).toBeInTheDocument();
    expect(confirmSpy).not.toHaveBeenCalled();

    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(closeBtn).toHaveFocus();
    });

    fireEvent.click(closeBtn);
    const reopenedDialog = await screen.findByRole('dialog');
    fireEvent.click(within(reopenedDialog).getByRole('button', { name: 'Xác nhận đóng JD' }));

    expect(
      await screen.findByText(/Đã đóng tin tuyển dụng "QA Automation Engineer"./),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/jobs/7/close'),
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('shows empty state and error retry cleanly, and aborts pending request on unmount', async () => {
    let capturedSignal: AbortSignal | undefined;
    let shouldFail = true;

    const fetchMock = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      capturedSignal = init?.signal as AbortSignal | undefined;
      if (shouldFail) {
        return Promise.reject(new Error('Mất kết nối máy chủ'));
      }
      return Promise.resolve(
        okJson({ items: [], page: 1, size: 10, totalItems: 0, totalPages: 1 }),
      );
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { unmount } = render(
      <MemoryRouter initialEntries={['/hr/jobs']}>
        <Routes>
          <Route path="/hr/jobs" element={<HrJobsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Mất kết nối máy chủ/)).toBeInTheDocument();

    shouldFail = false;
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));
    expect(await screen.findByText('Chưa có tin tuyển dụng nào')).toBeInTheDocument();
    expect(capturedSignal?.aborted).toBe(false);

    unmount();
    expect(capturedSignal?.aborted).toBe(true);
  });

  it('keeps JD active in SharedAppLayout for /hr/jobs/new and /hr/jobs/:id/edit while /hr/jobs/:id/applications highlights Tuyển dụng', async () => {
    const renderAt = (pathname: string) =>
      render(
        <AuthProvider initialToken="jwt" initialUser={makeHrUser()}>
          <MemoryRouter initialEntries={[pathname]}>
            <Routes>
              <Route
                path="*"
                element={
                  <SharedAppLayout roleBadgeClass="rj-role-hr" roleIcon="building">
                    <div>Nội dung</div>
                  </SharedAppLayout>
                }
              />
            </Routes>
          </MemoryRouter>
        </AuthProvider>,
      );

    const first = renderAt('/hr/jobs/new');
    expect(screen.getByRole('link', { name: 'JD' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Tuyển dụng' })).not.toHaveAttribute('aria-current');
    await act(async () => {
      first.unmount();
    });

    const second = renderAt('/hr/jobs/15/edit');
    expect(screen.getByRole('link', { name: 'JD' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Tuyển dụng' })).not.toHaveAttribute('aria-current');
    await act(async () => {
      second.unmount();
    });

    const third = renderAt('/hr/jobs/15/candidates');
    expect(screen.getByRole('link', { name: 'JD' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Tuyển dụng' })).not.toHaveAttribute('aria-current');
    await act(async () => {
      third.unmount();
    });

    const fourth = renderAt('/hr/jobs/15/applications');
    expect(screen.getByRole('link', { name: 'Tuyển dụng' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'JD' })).not.toHaveAttribute('aria-current');
    await act(async () => {
      fourth.unmount();
    });
  });
});
