import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../../../App';
import {
  resetAuthSessionState,
  setAuthSessionHandlers,
  setAuthToken,
} from '../../../shared/api/httpClient';
import { resetMotionRegistry } from '../../../shared/utils/motion';
import { preloadRouteForPath } from '../../../shared/utils/routeLazy';
import { AuthProvider } from '../../identity/context/AuthContext';
import type { UserDto } from '../../identity/types';
import { fetchCompanyInterns, type CompanyIntern } from '../api/internshipPlacementApi';
import { CompanyInternsPage } from '../pages/CompanyInternsPage';

const createUser = (role: UserDto['role'], overrides: Partial<UserDto> = {}): UserDto => ({
  id: role === 'HR' ? 5 : 20,
  email: `${role.toLowerCase()}@rikkeijobs.test`,
  fullName: `Người dùng ${role}`,
  role,
  companyId: role === 'HR' ? 1 : null,
  status: 'ACTIVE',
  mustChangePassword: false,
  ...overrides,
});

const SAMPLE_INTERN: CompanyIntern = {
  placementId: 101,
  userId: 1,
  fullName: 'Nguyễn Văn An',
  email: 'candidate1@rikkeijobs.test',
  jobId: 14,
  jobTitle: 'Thực tập sinh Backend IOC (Đợt 09/2026)',
  batchId: 'IOC-JB-2026-09',
  batchName: 'IOC Java Backend 09/2026',
  groupName: 'Nhóm Java Backend 01',
  topicName: 'Hệ thống đặt lịch phòng họp',
  startDate: '2026-09-07',
  endDate: '2026-10-30',
  mentorEmail: 'mentor1@rikkeijobs.test',
  acceptedTaskCount: 3,
  progressScore: 8.5,
  finalScore: 8.5,
  placedAt: '2026-09-01T09:30:00Z',
};

const NULLABLE_INTERN: CompanyIntern = {
  placementId: 102,
  userId: 3,
  fullName: null,
  email: null,
  jobId: 13,
  jobTitle: null,
  batchId: 'IOC-JB-2026-12',
  batchName: null,
  groupName: null,
  topicName: null,
  startDate: null,
  endDate: null,
  mentorEmail: null,
  acceptedTaskCount: 0,
  progressScore: null,
  finalScore: null,
  placedAt: '2026-12-01T10:00:00Z',
};

const jsonOk = (body: unknown, status = 200): Response =>
  ({
    ok: true,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: () => Promise.resolve(body),
  }) as unknown as Response;

const jsonError = (status: number, code: string, message: string): Response =>
  ({
    ok: false,
    status,
    statusText: code,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: () => Promise.resolve({ code, message }),
  }) as unknown as Response;

describe('CompanyInternsPage (Direction A, States, Table & Route Guard)', () => {
  const originalFetch = globalThis.fetch;
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeAll(async () => {
    await preloadRouteForPath('/hr/interns');
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    resetMotionRegistry();
    resetAuthSessionState();
    setAuthSessionHandlers({});
    setAuthToken('hr-jwt');
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    const actWarnings = consoleErrorSpy.mock.calls
      .map((args: unknown[]) => args.map(String).join(' '))
      .filter((msg: string) => /act\(/i.test(msg) || /not wrapped in act/i.test(msg));
    expect(actWarnings).toEqual([]);
    consoleErrorSpy.mockRestore();
    vi.restoreAllMocks();
    globalThis.fetch = originalFetch;
    resetAuthSessionState();
    setAuthSessionHandlers({});
    setAuthToken(null);
  });

  it('fetchCompanyInterns sends GET /api/v1/companies/me/interns with Bearer token and signal', async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonOk([SAMPLE_INTERN]));
    globalThis.fetch = fetchMock;

    const result = await fetchCompanyInterns(controller.signal);

    expect(result).toEqual([SAMPLE_INTERN]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/v1/companies/me/interns');
    expect(init.method).toBe('GET');
    expect(init.signal).toBe(controller.signal);
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer hr-jwt');
  });

  it('renders loading table skeleton and aborts fetch on unmount without act() warnings', async () => {
    let capturedSignal: AbortSignal | undefined;
    let resolveFetch: (res: Response) => void = () => {};

    globalThis.fetch = vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined;
      return new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      });
    });

    const { unmount } = render(
      <AuthProvider initialToken="hr-jwt" initialUser={createUser('HR')}>
        <MemoryRouter initialEntries={['/hr/interns']}>
          <CompanyInternsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Thực tập sinh của tôi' })).toHaveClass(
      'rj-cmd-title',
    );

    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(status).toHaveClass('rj-list-skeleton-table');
    expect(capturedSignal?.aborted).toBe(false);

    unmount();
    expect(capturedSignal?.aborted).toBe(true);

    await act(async () => {
      resolveFetch(jsonOk([]));
    });
  });

  it('renders 8-column Direction A table with formatted dates, scores, and fallbacks', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce(jsonOk([SAMPLE_INTERN, NULLABLE_INTERN]));

    render(
      <AuthProvider initialToken="hr-jwt" initialUser={createUser('HR')}>
        <MemoryRouter initialEntries={['/hr/interns']}>
          <CompanyInternsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);

    const table = screen.getByRole('table');
    expect(table).toHaveClass('rj-data-table');
    const headers = within(table).getAllByRole('columnheader');
    expect(headers).toHaveLength(8);
    expect(headers.map((h) => h.textContent?.trim())).toEqual([
      'Thực tập sinh',
      'Vị trí',
      'Đợt IOC',
      'Mentor',
      'Task nghiệm thu',
      'Điểm tạm',
      'Điểm cuối kỳ',
      'Ngày ghép',
    ]);
    headers.forEach((header) => {
      expect(header).toHaveAttribute('scope', 'col');
    });

    expect(screen.getByText('candidate1@rikkeijobs.test')).toBeInTheDocument();
    expect(screen.getByText('Thực tập sinh Backend IOC (Đợt 09/2026)')).toBeInTheDocument();
    expect(screen.getByText('IOC Java Backend 09/2026')).toBeInTheDocument();
    expect(screen.getByText('Nhóm Java Backend 01')).toBeInTheDocument();
    expect(screen.getByText('mentor1@rikkeijobs.test')).toBeInTheDocument();
    expect(screen.getAllByText('8.50/10')).toHaveLength(2);
    expect(screen.getByText('01/09/2026')).toBeInTheDocument();

    // Nullable fallbacks & in-progress badge + detail links
    expect(screen.getByRole('link', { name: 'Nguyễn Văn An' })).toHaveAttribute(
      'href',
      '/hr/interns/1',
    );
    expect(screen.getByRole('link', { name: 'Ứng viên #3' })).toHaveAttribute(
      'href',
      '/hr/interns/3',
    );
    expect(screen.getByText('Chưa có email')).toBeInTheDocument();
    expect(screen.getByText('IOC-JB-2026-12')).toBeInTheDocument();
    expect(screen.getByText('Chưa phân công')).toBeInTheDocument();
    expect(screen.getByText('Đang thực tập')).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('01/12/2026')).toBeInTheDocument();
  });

  it('renders EmptyState when company has zero interns and supports refresh', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonOk([]))
      .mockResolvedValueOnce(jsonOk([SAMPLE_INTERN]));
    globalThis.fetch = fetchMock;

    render(
      <AuthProvider initialToken="hr-jwt" initialUser={createUser('HR')}>
        <MemoryRouter initialEntries={['/hr/interns']}>
          <CompanyInternsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const emptyHeading = await screen.findByRole('heading', {
      level: 3,
      name: 'Chưa có thực tập sinh được ghép',
    });
    expect(screen.getByRole('status')).toHaveClass('rj-empty-state');
    expect(screen.getByRole('status')).toContainElement(emptyHeading);

    fireEvent.click(screen.getByRole('button', { name: /Làm mới/i }));
    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('renders ErrorState on load failure and recovers on retry click', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonError(500, 'INTERNAL_ERROR', 'Lỗi máy chủ'))
      .mockResolvedValueOnce(jsonOk([SAMPLE_INTERN]));
    globalThis.fetch = fetchMock;

    render(
      <AuthProvider initialToken="hr-jwt" initialUser={createUser('HR')}>
        <MemoryRouter initialEntries={['/hr/interns']}>
          <CompanyInternsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveClass('rj-error-state');
    expect(alert).toHaveTextContent(/Lỗi:\s*Lỗi máy chủ/i);

    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));
    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('enforces HR-only access on /hr/interns via AppRoutes', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonOk([SAMPLE_INTERN]));
    globalThis.fetch = fetchMock;

    const { unmount } = render(
      <AuthProvider initialToken="hr-jwt" initialUser={createUser('HR')}>
        <MemoryRouter initialEntries={['/hr/interns']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Thực tập sinh của tôi' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Nguyễn Văn An')).toBeInTheDocument();
    unmount();

    const blockedFetch = vi.fn();
    globalThis.fetch = blockedFetch;

    render(
      <AuthProvider initialToken="staff-jwt" initialUser={createUser('STAFF')}>
        <MemoryRouter initialEntries={['/hr/interns']}>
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
    expect(blockedFetch).not.toHaveBeenCalled();
  });
});
