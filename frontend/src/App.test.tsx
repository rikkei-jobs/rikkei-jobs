import React from 'react';
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import App, { APP_NAME } from './App';
import {
  getAuthSessionHandlers,
  getAuthToken,
  request,
  resetAuthSessionState,
  setAuthSessionHandlers,
  setAuthToken,
} from './shared/api/httpClient';
import { navigateWithTransition } from './shared/utils/motion';
import { preloadRouteForPath } from './shared/utils/routeLazy';

vi.mock('./shared/utils/routeLazy', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./shared/utils/routeLazy')>();
  return {
    ...actual,
    preloadRouteForPath: vi.fn((rawPath: string) => actual.preloadRouteForPath(rawPath)),
  };
});

function createDeferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

vi.mock('./features/candidate/api/jobRecommendations', () => ({
  fetchJobRecommendations: vi.fn().mockResolvedValue({
    items: [],
    total: 0,
    candidateId: 1,
    isCached: false,
    cachedAt: '2026-11-11T00:00:00Z',
    activeProvider: 'MOCK',
  }),
}));

describe('App Component', () => {
  const originalFetch = globalThis.fetch;

  beforeAll(async () => {
    await Promise.all([
      preloadRouteForPath('/'),
      preloadRouteForPath('/jobs'),
      preloadRouteForPath('/forgot-password'),
      preloadRouteForPath('/candidate'),
      preloadRouteForPath('/hr'),
      // Pre-warm Vite's transform cache without marking /change-password loaded in lazyRoute
      // so deferredPreload tests can still intercept preloadRouteForPath('/change-password').
      import('./features/identity/pages/ChangePasswordPage'),
    ]);
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.mocked(preloadRouteForPath).mockClear();
    resetAuthSessionState();
    setAuthSessionHandlers({});
    setAuthToken(null);
    window.history.pushState({}, '', '/');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetAuthSessionState();
    setAuthSessionHandlers({});
    setAuthToken(null);
    window.history.pushState({}, '', '/');
  });

  it('renders PublicHomePage with PublicTopBar, deep-red hero, unified search, and facets on /', async () => {
    const facetsPayload = {
      totalOpenJobs: 4,
      closingSoonCount: 1,
      locations: [{ location: 'Hà Nội', jobCount: 4 }],
      skills: [{ skillCode: 'JAVA', skillName: 'Java', skillGroup: 'BACKEND', jobCount: 4 }],
    };
    const jobsPayload = {
      items: [
        {
          id: 101,
          title: 'Java Backend Intern',
          companyId: 1,
          companyName: 'Rikkeisoft',
          companyLogoUrl: null,
          location: 'Hà Nội',
          salaryRange: '8 - 12 triệu',
          deadline: '2027-01-30',
          createdAt: '2026-11-25T09:00:00Z',
          requiredSkills: [
            { skillCode: 'JAVA', skillName: 'Java', requiredLevel: 3, mandatory: true },
          ],
        },
      ],
      page: 1,
      size: 6,
      totalItems: 1,
      totalPages: 1,
    };

    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      const target = String(url);
      if (target.includes('/api/v1/public/jobs/facets')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve(facetsPayload),
        } as unknown as Response);
      }
      if (target.includes('/api/v1/public/jobs')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve(jobsPayload),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ status: 'UP' }),
      } as unknown as Response);
    });

    const { container } = render(<App />);

    expect(APP_NAME).toContain('Rikkei Jobs');
    expect(await screen.findByText('Rikkei Jobs')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Chế độ tối' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Việc làm$/i })).toHaveAttribute('href', '/jobs');
    expect(screen.getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute('href', '/login');
    expect(await screen.findByPlaceholderText('Tìm vị trí, công ty...')).toBeInTheDocument();
    expect(await screen.findAllByRole('link', { name: 'Java Backend Intern' })).not.toHaveLength(0);
    expect(
      screen.getByRole('heading', { level: 2, name: /Việc làm mới nhất/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: /Hạn nộp gần nhất/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Đăng nhập cổng học viên/i })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(container.textContent).not.toMatch(/hàng đầu|MOD-01|MOD-07/i);
  });

  it('displays PublicHomePage ErrorState when /api/v1/public/jobs returns 503 and recovers on retry', async () => {
    let calls = 0;
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      const target = String(url);
      if (target.includes('/api/v1/public/jobs/facets')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () =>
            Promise.resolve({ totalOpenJobs: 0, closingSoonCount: 0, locations: [], skills: [] }),
        } as unknown as Response);
      }
      if (target.includes('/api/v1/public/jobs')) {
        calls += 1;
        if (calls <= 2) {
          return Promise.resolve({
            ok: false,
            status: 503,
            statusText: 'Service Unavailable',
            headers: new Headers({ 'content-type': 'application/json' }),
            json: () =>
              Promise.resolve({ code: 'EXTERNAL_UNAVAILABLE', message: 'Dịch vụ tạm gián đoạn' }),
          } as unknown as Response);
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () =>
            Promise.resolve({ items: [], page: 1, size: 6, totalItems: 0, totalPages: 0 }),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ status: 'UP' }),
      } as unknown as Response);
    });

    render(<App />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Dịch vụ tạm gián đoạn');
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));

    expect(await screen.findByText('Hiện chưa có tin tuyển dụng đang mở')).toBeInTheDocument();
  });

  it('renders PublicJobsPage on /jobs route and keeps guest pages free of inline password forms', async () => {
    window.history.pushState({}, '', '/jobs');
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/v1/public/jobs/facets')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () =>
            Promise.resolve({ totalOpenJobs: 0, closingSoonCount: 0, locations: [], skills: [] }),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ items: [], page: 1, size: 10, totalItems: 0, totalPages: 0 }),
      } as unknown as Response);
    });

    render(<App />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Danh sách việc làm' }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/Mật khẩu/i)).not.toBeInTheDocument();
  });

  it('triggers lazy health check inside dev-tools details only when expanded on PublicHomePage', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      const target = String(url);
      if (target.includes('/api/v1/public/jobs/facets')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () =>
            Promise.resolve({ totalOpenJobs: 0, closingSoonCount: 0, locations: [], skills: [] }),
        } as unknown as Response);
      }
      if (target.includes('/api/v1/public/jobs')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () =>
            Promise.resolve({ items: [], page: 1, size: 6, totalItems: 0, totalPages: 0 }),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ status: 'UP' }),
      } as unknown as Response);
    });

    render(<App />);

    await screen.findByText('Hiện chưa có tin tuyển dụng đang mở');
    const devDetails = document.querySelector('details.rj-dev-tools') as HTMLDetailsElement;
    expect(devDetails).toBeInTheDocument();
    devDetails.open = true;
    fireEvent(devDetails, new Event('toggle'));

    await waitFor(() => {
      expect(screen.getByTestId('backend-status-badge')).toHaveTextContent('UP');
    });
  });

  const mockPublicHomeWithHealthFetch = (
    healthHandler: (url: string, init?: RequestInit) => Promise<Response>,
  ) =>
    vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.includes('/api/v1/public/jobs/facets')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () =>
            Promise.resolve({ totalOpenJobs: 0, closingSoonCount: 0, locations: [], skills: [] }),
        } as unknown as Response);
      }
      if (target.includes('/api/v1/public/jobs')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () =>
            Promise.resolve({ items: [], page: 1, size: 6, totalItems: 0, totalPages: 0 }),
        } as unknown as Response);
      }
      if (target.includes('/api/v1/health')) {
        return healthHandler(target, init);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({}),
      } as unknown as Response);
    });

  const expandDevHealthTools = async (): Promise<HTMLDetailsElement> => {
    await screen.findByText('Hiện chưa có tin tuyển dụng đang mở');
    const devDetails = document.querySelector('details.rj-dev-tools') as HTMLDetailsElement;
    expect(devDetails).toBeInTheDocument();
    expect(devDetails).not.toHaveAttribute('open');
    const summary = screen.getByText('Trạng thái kết nối dịch vụ (chỉ môi trường phát triển)');
    expect(summary).toBeInTheDocument();
    fireEvent.click(summary);
    expect(devDetails).toHaveAttribute('open');
    return devDetails;
  };

  it('displays DOWN status badge and HTTP 503 Service Unavailable when /api/v1/health returns 503', async () => {
    globalThis.fetch = mockPublicHomeWithHealthFetch(() =>
      Promise.resolve({
        ok: false,
        status: 503,
        statusText: 'Service Unavailable',
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ code: 'EXTERNAL_UNAVAILABLE', message: 'Service down' }),
      } as unknown as Response),
    );

    render(<App />);
    await expandDevHealthTools();

    await waitFor(() => {
      const badge = screen.getByTestId('backend-status-badge');
      expect(badge).toHaveTextContent('DOWN');
      expect(badge).toHaveClass('rj-badge', 'rj-badge-error');
    });
    expect(screen.getByText('HTTP 503 Service Unavailable')).toBeInTheDocument();
  });

  it('displays DOWN status badge when /api/v1/health network fetch rejects', async () => {
    globalThis.fetch = mockPublicHomeWithHealthFetch(() =>
      Promise.reject(new Error('Failed to fetch (connection refused)')),
    );

    render(<App />);
    await expandDevHealthTools();

    await waitFor(() => {
      const badge = screen.getByTestId('backend-status-badge');
      expect(badge).toHaveTextContent('DOWN');
      expect(badge).toHaveClass('rj-badge', 'rj-badge-error');
    });
    expect(screen.getByText('Failed to fetch (connection refused)')).toBeInTheDocument();
  });

  it('displays CONNECTING... warning badge while /api/v1/health is pending before settling to UP', async () => {
    const deferredHealth = createDeferred<Response>();
    globalThis.fetch = mockPublicHomeWithHealthFetch(() => deferredHealth.promise);

    render(<App />);
    await expandDevHealthTools();

    const badge = screen.getByTestId('backend-status-badge');
    expect(badge).toHaveTextContent('CONNECTING...');
    expect(badge).toHaveClass('rj-badge', 'rj-badge-warning');

    await act(async () => {
      deferredHealth.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ status: 'UP' }),
      } as unknown as Response);
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(badge).toHaveTextContent('UP');
      expect(badge).toHaveClass('rj-badge', 'rj-badge-success');
    });
  });

  it('triggers a 2nd /api/v1/health fetch when clicking "Kiểm tra lại" and transitions DOWN -> UP', async () => {
    let healthCallCount = 0;
    const fetchMock = mockPublicHomeWithHealthFetch(() => {
      healthCallCount += 1;
      if (healthCallCount === 1) {
        return Promise.resolve({
          ok: false,
          status: 500,
          statusText: 'Internal Server Error',
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({}),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ status: 'UP' }),
      } as unknown as Response);
    });
    globalThis.fetch = fetchMock;

    render(<App />);
    await expandDevHealthTools();

    await waitFor(() => {
      const badge = screen.getByTestId('backend-status-badge');
      expect(badge).toHaveTextContent('DOWN');
      expect(badge).toHaveClass('rj-badge', 'rj-badge-error');
    });

    const refreshButton = screen.getByRole('button', { name: /Kiểm tra lại/i });
    expect(refreshButton).toBeInTheDocument();
    fireEvent.click(refreshButton);

    await waitFor(() => {
      const badge = screen.getByTestId('backend-status-badge');
      expect(badge).toHaveTextContent('UP');
      expect(badge).toHaveClass('rj-badge', 'rj-badge-success');
    });

    const healthCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/api/v1/health'),
    );
    expect(healthCalls).toHaveLength(2);
  });

  it('uses Vietnamese fallback "Trạng thái không xác định: Không xác định" instead of N/A when health JSON lacks status', async () => {
    globalThis.fetch = mockPublicHomeWithHealthFetch(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({}),
      } as unknown as Response),
    );

    render(<App />);
    await expandDevHealthTools();

    await waitFor(() => {
      const badge = screen.getByTestId('backend-status-badge');
      expect(badge).toHaveTextContent('DOWN');
      expect(badge).toHaveClass('rj-badge', 'rj-badge-error');
    });
    expect(screen.getByText(/Trạng thái không xác định: Không xác định/)).toBeInTheDocument();
    expect(screen.queryByText(/N\/A/)).not.toBeInTheDocument();
  });

  it('redirects to /login and renders LoginPage when mounted <App /> encounters 401 on protected request without handler overwrite', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/v1/health')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ status: 'UP' }),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: false,
        status: 401,
        json: () => Promise.resolve({ code: 'UNAUTHORIZED', message: 'Phiên hết hạn' }),
      } as unknown as Response);
    });

    render(<App />);
    setAuthToken('stale-jwt-token');

    // Trigger protected request that encounters 401
    await act(async () => {
      await expect(request('/api/v1/profiles/me/skills')).rejects.toThrow();
    });

    // Assert router successfully navigated to /login and rendered LoginPage
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /^Đăng nhập$/i })).toBeInTheDocument();
    });
  });

  it('redirects to /change-password and renders ChangePasswordPage when mounted <App /> encounters 403 MUST_CHANGE_PASSWORD', async () => {
    // Set URL search params to initialize with candidate user needing password change
    window.history.pushState({}, '', '/?mockRole=CANDIDATE&mustChange=true');

    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/v1/health')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ status: 'UP' }),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: false,
        status: 403,
        json: () => Promise.resolve({ code: 'MUST_CHANGE_PASSWORD', message: 'Cần đổi mật khẩu' }),
      } as unknown as Response);
    });

    render(<App />);

    // Trigger request that encounters 403 MUST_CHANGE_PASSWORD
    await act(async () => {
      await expect(request('/api/v1/profiles/me/skills')).rejects.toThrow();
    });

    // Assert router successfully navigated to /change-password and rendered ChangePasswordPage
    expect(
      await screen.findByRole('heading', { level: 1, name: /Đổi mật khẩu/i }, { timeout: 8000 }),
    ).toBeInTheDocument();
  }, 15000);

  it('attaches Bearer token from AuthProvider session on mounted <App /> requests', async () => {
    window.history.pushState({}, '', '/candidate?mockRole=CANDIDATE');

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: () => Promise.resolve({ skills: [] }),
    } as unknown as Response);
    globalThis.fetch = fetchMock;

    render(<App />);

    await act(async () => {
      await request('/api/v1/profiles/me/skills');
    });

    const skillsCall = fetchMock.mock.calls.find(([url]) =>
      String(url).includes('/api/v1/profiles/me/skills'),
    );
    expect(skillsCall).toBeDefined();
    const [, init] = skillsCall as [string, RequestInit];
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer dev-preview-token');
  });

  it('clears session and navigates to /login with replace: true on 401 when mounted on protected route', async () => {
    window.history.pushState({}, '', '/candidate?mockRole=CANDIDATE');
    const replaceStateSpy = vi.spyOn(window.history, 'replaceState');

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: () => Promise.resolve({ code: 'UNAUTHORIZED', message: 'Phiên hết hạn' }),
    } as unknown as Response);

    render(<App />);
    expect(getAuthToken()).toBe('dev-preview-token');

    await act(async () => {
      await expect(request('/api/v1/profiles/me/skills')).rejects.toThrow();
    });

    expect(getAuthToken()).toBeNull();
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /^Đăng nhập$/i })).toBeInTheDocument();
    });
    expect(window.location.pathname).toBe('/login');
    expect(replaceStateSpy).toHaveBeenCalled();
  });

  it('preserves session and stays on current protected route when mounted <App /> encounters 403 FORBIDDEN', async () => {
    window.history.pushState({}, '', '/candidate?mockRole=CANDIDATE');

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: () => Promise.resolve({ code: 'FORBIDDEN', message: 'Không có quyền truy cập' }),
    } as unknown as Response);

    render(<App />);
    expect(getAuthToken()).toBe('dev-preview-token');

    await act(async () => {
      await expect(request('/api/v1/admin/users')).rejects.toThrow();
    });

    expect(getAuthToken()).toBe('dev-preview-token');
    expect(window.location.pathname).toBe('/candidate');
    expect(
      await screen.findByText(/Chào mừng, Nguyen Van Sinh Vien!/i, {}, { timeout: 8000 }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { level: 1, name: /^Đăng nhập$/i }),
    ).not.toBeInTheDocument();
  }, 15000);

  it('invokes session handler once under React.StrictMode and cleans up handlers on unmount', async () => {
    window.history.pushState({}, '', '/?mockRole=CANDIDATE');
    const replaceStateSpy = vi.spyOn(window.history, 'replaceState');
    const pushStateSpy = vi.spyOn(window.history, 'pushState');

    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/v1/health')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ status: 'UP' }),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: false,
        status: 401,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ code: 'UNAUTHORIZED', message: 'Phiên hết hạn' }),
      } as unknown as Response);
    });

    const { unmount } = render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    );

    const replaceCallsBefore = replaceStateSpy.mock.calls.length;
    const pushCallsBefore = pushStateSpy.mock.calls.length;

    await act(async () => {
      await expect(request('/api/v1/profiles/me/skills')).rejects.toThrow();
    });

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /^Đăng nhập$/i })).toBeInTheDocument();
    });

    const loginReplaceCalls = replaceStateSpy.mock.calls
      .slice(replaceCallsBefore)
      .filter((args) => String(args[2] ?? '').includes('/login'));
    const loginPushCalls = pushStateSpy.mock.calls
      .slice(pushCallsBefore)
      .filter((args) => String(args[2] ?? '').includes('/login'));
    expect(loginReplaceCalls).toHaveLength(1);
    expect(loginPushCalls).toHaveLength(0);

    unmount();
    expect(getAuthSessionHandlers()).toEqual({});
  });

  it('preserves from: /403 on 401 under React.StrictMode and uses null state on excluded routes', async () => {
    window.history.pushState({}, '', '/403?mockRole=HR');

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: () => Promise.resolve({ code: 'UNAUTHORIZED', message: 'Phiên hết hạn' }),
    } as unknown as Response);

    const { unmount } = render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    );

    await act(async () => {
      await expect(request('/api/v1/companies/me')).rejects.toThrow();
    });

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /^Đăng nhập$/i })).toBeInTheDocument();
    });

    expect(window.location.pathname).toBe('/login');
    expect((window.history.state as { usr?: unknown } | null)?.usr).toMatchObject({
      from: { pathname: '/403', search: '?mockRole=HR' },
    });
    unmount();

    window.history.pushState({}, '', '/forgot-password');
    setAuthToken('stale-token');

    render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    );

    await act(async () => {
      await expect(request('/api/v1/companies/me')).rejects.toThrow();
    });

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /^Đăng nhập$/i })).toBeInTheDocument();
    });

    expect(window.location.pathname).toBe('/login');
    expect((window.history.state as { usr?: unknown } | null)?.usr ?? null).toBeNull();
  });

  it('cancels a pending navigateWithTransition when onUnauthorized fires on 401 and preserves /login state.from', async () => {
    window.history.pushState({}, '', '/hr?mockRole=HR');

    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/v1/profiles/me/skills')) {
        return Promise.resolve({
          ok: false,
          status: 401,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ code: 'UNAUTHORIZED', message: 'Phiên hết hạn' }),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({}),
      } as unknown as Response);
    });

    render(<App />);
    expect(
      await screen.findByText('Đăng tin tuyển dụng', {}, { timeout: 8000 }),
    ).toBeInTheDocument();

    const deferredPreload = createDeferred<void>();
    const staleUpdateDOM = vi.fn();
    const navPromise = navigateWithTransition(staleUpdateDOM, () => deferredPreload.promise);

    await act(async () => {
      await expect(request('/api/v1/profiles/me/skills')).rejects.toThrow();
    });

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /^Đăng nhập$/i })).toBeInTheDocument();
    });

    await act(async () => {
      deferredPreload.resolve();
      await navPromise;
    });

    expect(staleUpdateDOM).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/login');
    expect((window.history.state as { usr?: unknown } | null)?.usr).toMatchObject({
      from: { pathname: '/hr', search: '?mockRole=HR' },
    });
  }, 15000);

  it('supersedes a pending onMustChangePassword preload when 401 onUnauthorized fires before preload resolves', async () => {
    window.history.pushState({}, '', '/hr?mockRole=HR');

    const deferredPreload = createDeferred<void>();
    vi.mocked(preloadRouteForPath).mockImplementationOnce((rawPath: string) =>
      rawPath === '/change-password' ? deferredPreload.promise : undefined,
    );

    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/v1/profiles/me/skills')) {
        return Promise.resolve({
          ok: false,
          status: 403,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () =>
            Promise.resolve({ code: 'MUST_CHANGE_PASSWORD', message: 'Cần đổi mật khẩu' }),
        } as unknown as Response);
      }
      if (String(url).includes('/api/v1/companies/me')) {
        return Promise.resolve({
          ok: false,
          status: 401,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ code: 'UNAUTHORIZED', message: 'Phiên hết hạn' }),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({}),
      } as unknown as Response);
    });

    render(<App />);
    expect(
      await screen.findByText('Đăng tin tuyển dụng', {}, { timeout: 8000 }),
    ).toBeInTheDocument();

    await act(async () => {
      await expect(request('/api/v1/profiles/me/skills')).rejects.toThrow();
    });

    expect(window.location.pathname).toBe('/hr');

    await act(async () => {
      await expect(request('/api/v1/companies/me')).rejects.toThrow();
    });

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /^Đăng nhập$/i })).toBeInTheDocument();
    });
    expect(getAuthToken()).toBeNull();

    await act(async () => {
      deferredPreload.resolve();
      await Promise.resolve();
    });

    expect(window.location.pathname).toBe('/login');
    expect(getAuthToken()).toBeNull();
    expect(
      screen.queryByRole('heading', { level: 1, name: /^Đổi mật khẩu$/i }),
    ).not.toBeInTheDocument();
    expect((window.history.state as { usr?: unknown } | null)?.usr).toMatchObject({
      from: { pathname: '/hr', search: '?mockRole=HR' },
    });
  }, 15000);
});
