import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import {
  resetAuthSessionState,
  setAuthSessionHandlers,
  setAuthToken,
} from '../../../shared/api/httpClient';
import { resetMotionRegistry } from '../../../shared/utils/motion';
import { preloadRouteForPath } from '../../../shared/utils/routeLazy';
import { AppRoutes } from '../../../App';
import { AuthProvider } from '../../identity/context/AuthContext';
import type { UserDto } from '../../identity/types';
import type { CompanyInternDetail } from '../api/internshipPlacementApi';
import { CompanyInternDetailPage } from '../pages/CompanyInternDetailPage';

const createUser = (role: UserDto['role'], id = 100): UserDto => ({
  id,
  email: `${role.toLowerCase()}@rikkeijobs.test`,
  fullName: `Người dùng ${role}`,
  role,
  companyId: role === 'HR' ? 7 : null,
  status: 'ACTIVE',
  mustChangePassword: false,
});

const jsonOk = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });

const jsonError = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const SAMPLE_COMPANY_DETAIL: CompanyInternDetail = {
  userId: 42,
  fullName: 'Phạm Minh Tuấn',
  email: 'tuan.pm@rikkeijobs.test',
  lmsUserId: '9042',
  companyId: 7,
  batches: [
    {
      placementId: 1,
      jobId: 12,
      jobTitle: 'Thực tập sinh Java Backend',
      applicationId: 88,
      batchId: 'IOC-JB-2026-09',
      batchName: 'Đợt IOC Java 09/2026',
      placementStatus: 'ACTIVE',
      placedAt: '2026-09-01T08:00:00Z',
      internshipId: 10,
      topicName: 'Cổng tuyển dụng Rikkei Jobs',
      groupName: 'Nhóm Java 01',
      mentorEmail: 'mentor.java@rikkeijobs.test',
      startDate: '2026-09-01',
      endDate: '2026-11-30',
      finalScore: null,
      averageAcceptedScore: 8.8,
      acceptedTaskCount: 1,
      inProgress: true,
      weeklyAcceptedTasks: [{ weekStart: '2026-09-07', weekLabel: '07/09', acceptedCount: 1 }],
      tasks: [
        {
          id: 501,
          title: 'Xây dựng API đồng bộ thực tập',
          acceptedScore: 8.8,
          acceptedAt: '2026-09-10T10:00:00Z',
        },
      ],
      mentorComments: [
        {
          evaluationId: 33,
          mentorId: 9,
          mentorName: 'Lê Mentor',
          batchId: 'IOC-JB-2026-09',
          overallComment: 'Tiến độ ổn định và chủ động trao đổi.',
          submittedAt: '2026-09-20T10:00:00Z',
        },
      ],
    },
    {
      placementId: 2,
      jobId: 15,
      jobTitle: 'Thực tập sinh DevOps',
      applicationId: 89,
      batchId: 'IOC-DO-2026-12',
      batchName: null,
      placementStatus: 'ACTIVE',
      placedAt: '2026-12-01T08:00:00Z',
      internshipId: null,
      topicName: null,
      groupName: null,
      mentorEmail: null,
      startDate: null,
      endDate: null,
      finalScore: null,
      averageAcceptedScore: null,
      acceptedTaskCount: 0,
      inProgress: true,
      weeklyAcceptedTasks: [],
      tasks: [],
      mentorComments: [],
    },
  ],
};

describe('CompanyInternDetailPage (TT-03)', () => {
  const originalFetch = globalThis.fetch;
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeAll(async () => {
    await preloadRouteForPath('/hr/interns/42');
  });

  beforeEach(() => {
    resetAuthSessionState();
    setAuthSessionHandlers({});
    setAuthToken('hr-jwt');
    resetMotionRegistry();
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    const actWarnings = consoleErrorSpy.mock.calls
      .map((args: unknown[]) => args.map(String).join(' '))
      .filter((msg: string) => /act\(/i.test(msg) || /not wrapped in act/i.test(msg));
    expect(actWarnings).toEqual([]);

    globalThis.fetch = originalFetch;
    setAuthToken(null);
    vi.restoreAllMocks();
  });

  it('shows invalid-id error state without calling fetch when :userId is invalid', () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock;

    render(
      <AuthProvider initialToken="hr-jwt" initialUser={createUser('HR')}>
        <MemoryRouter initialEntries={['/hr/interns/invalid']}>
          <Routes>
            <Route path="/hr/interns/:userId" element={<CompanyInternDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(screen.getByText('Mã thực tập sinh không hợp lệ')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('renders Direction A detail panels, pending sync fallback, and supports error retry', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonError(500, { code: 'INTERNAL_ERROR', message: 'Lỗi máy chủ' }))
      .mockResolvedValueOnce(jsonOk(SAMPLE_COMPANY_DETAIL));
    globalThis.fetch = fetchMock;

    render(
      <AuthProvider initialToken="hr-jwt" initialUser={createUser('HR')}>
        <MemoryRouter initialEntries={['/hr/interns/42']}>
          <Routes>
            <Route path="/hr/interns/:userId" element={<CompanyInternDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(screen.getByLabelText('Đang tải chi tiết thực tập sinh...')).toBeInTheDocument();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Lỗi:/);

    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Phạm Minh Tuấn' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('link', { name: /Quay lại danh sách/i })).toHaveAttribute(
      'href',
      '/hr/interns',
    );
    expect(screen.getAllByText('Đã xác thực từ lms-pm')).toHaveLength(2);
    expect(screen.getAllByText('Đang thực tập').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Xây dựng API đồng bộ thực tập')).toBeInTheDocument();
    expect(screen.getByText('Tiến độ ổn định và chủ động trao đổi.')).toBeInTheDocument();
    expect(screen.getByText('Đang thực tập — chờ đồng bộ dữ liệu chi tiết')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Số task nghiệm thu theo tuần/i })).toBeInTheDocument();

    const nav = screen.getByRole('navigation');
    expect(within(nav).getByRole('link', { name: 'Thực tập sinh' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('aborts pending detail fetch on unmount', async () => {
    let capturedSignal: AbortSignal | undefined;
    globalThis.fetch = vi.fn((_url, init?: RequestInit) => {
      capturedSignal = init?.signal as AbortSignal | undefined;
      return new Promise<Response>(() => {});
    });

    const { unmount } = render(
      <AuthProvider initialToken="hr-jwt" initialUser={createUser('HR')}>
        <MemoryRouter initialEntries={['/hr/interns/42']}>
          <Routes>
            <Route path="/hr/interns/:userId" element={<CompanyInternDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() => expect(capturedSignal).toBeDefined());
    expect(capturedSignal?.aborted).toBe(false);
    unmount();
    expect(capturedSignal?.aborted).toBe(true);
  });

  it('allows HR and blocks CANDIDATE on /hr/interns/:userId route guard', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(jsonOk(SAMPLE_COMPANY_DETAIL));

    const { unmount } = render(
      <AuthProvider initialToken="cand-jwt" initialUser={createUser('CANDIDATE', 1)}>
        <MemoryRouter initialEntries={['/hr/interns/42']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /Bạn không có quyền truy cập trang này/i,
      }),
    ).toBeInTheDocument();
    unmount();

    render(
      <AuthProvider initialToken="hr-jwt" initialUser={createUser('HR', 2)}>
        <MemoryRouter initialEntries={['/hr/interns/42']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Phạm Minh Tuấn' }),
    ).toBeInTheDocument();
  });
});
