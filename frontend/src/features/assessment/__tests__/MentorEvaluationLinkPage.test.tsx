import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppRoutes } from '../../../App';
import {
  getAuthToken,
  resetAuthSessionState,
  setAuthSessionHandlers,
  setAuthToken,
} from '../../../shared/api/httpClient';
import { resetMotionRegistry } from '../../../shared/utils/motion';
import { resetScrollLockForTests } from '../../../shared/utils/scrollLock';
import { preloadRouteForPath } from '../../../shared/utils/routeLazy';
import { AuthProvider } from '../../identity/context/AuthContext';
import { resolveMentorEvaluationLink } from '../api/evaluationLinksApi';
import { MentorEvaluationLinkPage } from '../pages/MentorEvaluationLinkPage';

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const DRAFT_RESOLUTION = {
  accessToken: 'mentor-jwt-draft',
  user: {
    id: 40,
    email: 'mentor-ioc@rikkei.edu.vn',
    fullName: 'Nguyễn Minh Mentor',
    role: 'MENTOR',
    companyId: null,
    status: 'ACTIVE',
    mustChangePassword: false,
  },
  evaluationId: 77,
  status: 'DRAFT',
  readOnly: false,
};

const SUBMITTED_RESOLUTION = {
  accessToken: 'mentor-jwt-submitted',
  user: {
    id: 40,
    email: 'mentor-ioc@rikkei.edu.vn',
    fullName: 'Nguyễn Minh Mentor',
    role: 'MENTOR',
    companyId: null,
    status: 'ACTIVE',
    mustChangePassword: false,
  },
  evaluationId: 88,
  status: 'SUBMITTED',
  readOnly: true,
};

describe('MentorEvaluationLinkPage (TT-04)', () => {
  const originalFetch = globalThis.fetch;
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeAll(async () => {
    await preloadRouteForPath('/evaluate/test-token');
    await preloadRouteForPath('/mentor/evaluations/88');
  });

  beforeEach(() => {
    resetAuthSessionState();
    setAuthSessionHandlers({});
    setAuthToken(null);
    localStorage.clear();
    sessionStorage.clear();
    resetMotionRegistry();
    resetScrollLockForTests();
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

  it('calls GET /api/v1/evaluate/{encodedToken} without auth header and forwards AbortSignal', async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(DRAFT_RESOLUTION));
    globalThis.fetch = fetchMock;

    const result = await resolveMentorEvaluationLink('tok/a+b', controller.signal);

    expect(result).toEqual(DRAFT_RESOLUTION);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/v1/evaluate/tok%2Fa%2Bb');
    expect(init.method).toBe('GET');
    expect(init.signal).toBe(controller.signal);
    const headers = new Headers(init.headers);
    expect(headers.has('Authorization')).toBe(false);
  });

  it('renders Direction A workflow shell with ListSkeleton while loading and aborts fetch on unmount', async () => {
    let capturedSignal: AbortSignal | undefined;
    globalThis.fetch = vi.fn((_url, init?: RequestInit) => {
      capturedSignal = init?.signal as AbortSignal | undefined;
      return new Promise<Response>(() => {});
    });

    const { container, unmount } = render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/evaluate/loading-token']}>
          <Routes>
            <Route path="/evaluate/:token" element={<MentorEvaluationLinkPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(container.querySelector('.rj-workflow-shell')).toBeInTheDocument();
    expect(container.querySelector('.rj-auth-topbar .rj-auth-topbar-inner')).toBeInTheDocument();
    expect(container.querySelector('.rj-surface-card.rj-stack-md')).toBeInTheDocument();
    expect(container.querySelector('.me-form-page')).not.toBeInTheDocument();
    expect(container.querySelector('.me-state-panel')).not.toBeInTheDocument();

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    const skeleton = screen.getByRole('status', {
      name: 'Đang xác thực link và mở phiếu đánh giá...',
    });
    expect(skeleton).toHaveAttribute('aria-busy', 'true');

    await waitFor(() => expect(capturedSignal).toBeDefined());
    expect(capturedSignal?.aborted).toBe(false);
    unmount();
    expect(capturedSignal?.aborted).toBe(true);
  });

  it('authenticates mentor in memory only and redirects DRAFT link to DG-04 form without mode=view', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce(jsonResponse(DRAFT_RESOLUTION));

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/evaluate/valid-draft-token']}>
          <Routes>
            <Route path="/evaluate/:token" element={<MentorEvaluationLinkPage />} />
            <Route
              path="/mentor/evaluations/:id"
              element={<div data-testid="dg04-target">DG-04 Target</div>}
            />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByTestId('dg04-target')).toBeInTheDocument();
    expect(getAuthToken()).toBe('mentor-jwt-draft');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('resolves SUBMITTED / readOnly link via AppRoutes into read-only DG-04 workspace', async () => {
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('/api/v1/evaluate/submitted-token')) {
        return Promise.resolve(jsonResponse(SUBMITTED_RESOLUTION));
      }
      if (url.includes('/api/v1/evaluations/88')) {
        return Promise.resolve(
          jsonResponse({
            id: 88,
            templateId: 1,
            userId: 3,
            mentorId: 40,
            context: 'INTERNSHIP',
            batchId: 'IOC-JB-2026-09',
            interviewRoundId: null,
            status: 'SUBMITTED',
            overallComment: 'Hoàn thành tốt toàn bộ task thực tập.',
            submittedAt: '2026-12-10T10:00:00Z',
            scores: [
              { id: 1, criterionId: 101, score: 85, comment: 'Nắm vững Core' },
              { id: 2, criterionId: 102, score: 90, comment: 'Thiết kế API chuẩn' },
            ],
          }),
        );
      }
      if (url.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(
          jsonResponse([
            {
              id: 1,
              name: 'Java Backend – Thực tập',
              position: 'Java Backend',
              context: 'INTERNSHIP',
              active: true,
              criteria: [
                { id: 101, skillId: 1, description: 'Java Core', weight: 60 },
                { id: 102, skillId: 2, description: 'Spring Boot', weight: 40 },
              ],
            },
          ]),
        );
      }
      if (url.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(
          jsonResponse({
            userId: 3,
            skills: [],
            internshipTasks: [],
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/evaluate/submitted-token']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText('Phiếu đã gửi chỉ hỗ trợ chế độ xem.')).toBeInTheDocument();
    expect(getAuthToken()).toBe('mentor-jwt-submitted');
    expect(screen.queryByRole('button', { name: 'Gửi phiếu' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lưu nháp' })).not.toBeInTheDocument();
    const overallComment = screen.getByLabelText('Nhận xét chung');
    expect(overallComment).toBeDisabled();
    const scoreInputs = screen.getAllByRole('spinbutton');
    scoreInputs.forEach((input) => expect(input).toBeDisabled());
  });

  it.each([
    {
      name: '410 EVALUATION_LINK_EXPIRED',
      status: 410,
      code: 'EVALUATION_LINK_EXPIRED',
      message: 'Liên kết đã hết hạn',
      expectedText: /Link đánh giá đã hết hạn\./,
    },
    {
      name: '404 NOT_FOUND (tampered token)',
      status: 404,
      code: 'NOT_FOUND',
      message: 'Not found',
      expectedText: /Link đánh giá không tồn tại hoặc không hợp lệ\./,
    },
    {
      name: '409 CONFLICT (non-MENTOR email)',
      status: 409,
      code: 'CONFLICT',
      message: 'Email đã thuộc tài khoản vai trò khác',
      expectedText: /xung đột|vai trò khác/i,
    },
    {
      name: '403 FORBIDDEN (locked mentor)',
      status: 403,
      code: 'FORBIDDEN',
      message: 'Tài khoản bị khóa',
      expectedText: /bị khóa|không có quyền/i,
    },
  ])(
    'renders Direction A ErrorState with staff guidance and login link on $name',
    async ({ status, code, message, expectedText }) => {
      globalThis.fetch = vi.fn().mockResolvedValueOnce(jsonResponse({ code, message }, status));

      const { container } = render(
        <AuthProvider>
          <MemoryRouter initialEntries={['/evaluate/bad-token']}>
            <Routes>
              <Route path="/evaluate/:token" element={<MentorEvaluationLinkPage />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>,
      );

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveClass('rj-error-state');
      expect(alert.querySelector('.rj-error-state-prefix')).toHaveTextContent('Lỗi:');
      expect(alert.textContent).not.toMatch(/Lỗi:\s*Lỗi:/);
      expect(alert).toHaveTextContent(expectedText);
      expect(alert).toHaveTextContent(/cán bộ phụ trách/);

      expect(
        screen.getByRole('heading', { level: 1, name: 'Không thể mở phiếu đánh giá' }),
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Quay lại đăng nhập/i })).toHaveAttribute(
        'href',
        '/login',
      );
      expect(screen.getByRole('link', { name: /Quay lại đăng nhập/i })).toHaveClass(
        'rj-btn',
        'rj-btn-secondary',
      );
      expect(container.innerHTML).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/);
    },
  );

  it('shows validation error without calling fetch when token is blank whitespace', () => {
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock;

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/evaluate/%20%20']}>
          <Routes>
            <Route path="/evaluate/:token" element={<MentorEvaluationLinkPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/Link đánh giá không hợp lệ\./);
    expect(alert).toHaveTextContent(/cán bộ phụ trách/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fills evaluationId and status from detail when matched task has evaluationId: null and status: NOT_STARTED', async () => {
    globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/v1/evaluations/1')) {
        return Promise.resolve(
          jsonResponse({
            id: 1,
            templateId: 1,
            userId: 3,
            mentorId: 40,
            context: 'INTERNSHIP',
            batchId: 'IOC-JB-2026-09',
            interviewRoundId: null,
            status: 'SUBMITTED',
            overallComment: 'Đạt yêu cầu thực tập.',
            submittedAt: '2026-12-10T10:00:00Z',
            scores: [
              { id: 1, criterionId: 101, score: 85, comment: 'Tốt' },
              { id: 2, criterionId: 102, score: 90, comment: 'Chuẩn' },
            ],
          }),
        );
      }
      if (url.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(
          jsonResponse({
            userId: 3,
            skills: [],
            internshipTasks: [],
          }),
        );
      }
      if (url.includes('/api/v1/mentor/evaluation-tasks')) {
        return Promise.resolve(
          jsonResponse({
            context: 'INTERNSHIP',
            batchId: null,
            total: 1,
            remainingCount: 1,
            items: [
              {
                userId: 3,
                fullName: 'Lê Hoàng Thực Tập',
                email: 'cand3@rikkeijobs.test',
                evaluationId: null,
                status: 'NOT_STARTED',
                batchId: 'IOC-JB-2026-09',
                batchName: 'Đợt Java IOC 09/2026',
                interviewRoundId: null,
                roundNo: null,
                roundName: null,
                deadline: null,
              },
            ],
          }),
        );
      }
      if (url.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(
          jsonResponse([
            {
              id: 1,
              name: 'Java Backend – Thực tập',
              position: 'Java Backend',
              context: 'INTERNSHIP',
              active: true,
              criteria: [
                { id: 101, skillId: 1, description: 'Java Core', weight: 60 },
                { id: 102, skillId: 2, description: 'Spring Boot', weight: 40 },
              ],
            },
          ]),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(
      <AuthProvider
        initialToken="mentor-jwt"
        initialUser={{
          id: 40,
          email: 'mentor-ioc@rikkei.edu.vn',
          fullName: 'Nguyễn Minh Mentor',
          role: 'MENTOR',
          companyId: null,
          status: 'ACTIVE',
          mustChangePassword: false,
        }}
      >
        <MemoryRouter
          initialEntries={[
            `/mentor/evaluations/1?returnTo=${encodeURIComponent('/mentor/evaluations?context=INTERNSHIP')}&mode=view`,
          ]}
        >
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /Chi tiết phiếu đánh giá: Lê Hoàng Thực Tập/,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Đợt Java IOC 09\/2026/)).toBeInTheDocument();
    expect(screen.getByText('Phiếu đã gửi chỉ hỗ trợ chế độ xem.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(/Không thể tải phiếu đánh giá/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Không tìm thấy mã phiếu đánh giá/)).not.toBeInTheDocument();

    expect(screen.getByLabelText('Nhận xét chung')).toBeDisabled();
    const scoreInputs = screen.getAllByRole('spinbutton');
    scoreInputs.forEach((input) => expect(input).toBeDisabled());
  });
});
