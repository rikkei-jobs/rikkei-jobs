import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
import type { PageResponse, StaffApplicationSummaryResponse } from '../../recruitment/types';
import {
  cancelInternshipPlacement,
  createInternshipPlacement,
  fetchInternshipDemands,
  type InternshipDemand,
  type InternshipPlacement,
} from '../api/internshipPlacementApi';
import { StaffInternshipPlacementsPage } from '../pages/StaffInternshipPlacementsPage';

const createUser = (role: UserDto['role'], overrides: Partial<UserDto> = {}): UserDto => ({
  id: role === 'STAFF' ? 7 : 10,
  email: `${role.toLowerCase()}@rikkeijobs.test`,
  fullName: `Người dùng ${role}`,
  role,
  companyId: role === 'HR' ? 1 : null,
  status: 'ACTIVE',
  mustChangePassword: false,
  ...overrides,
});

const DEMAND_JAVA: InternshipDemand = {
  jobId: 13,
  title: 'Thực tập sinh Java Backend',
  companyId: 1,
  companyName: 'Công ty Cổ phần Công nghệ Nam Phương',
  preferredBatch: 'IOC-JB-2026-12',
  durationWeeks: 12,
  deadline: '2027-12-31T16:59:59Z',
  hiredWaitingPlacement: 2,
  activePlacements: [
    {
      placementId: 1,
      userId: 3,
      fullName: 'Lê Minh Châu',
      email: 'candidate3@rikkeijobs.test',
      applicationId: 9,
      batchId: 'IOC-JB-2026-09',
      placedAt: '2026-09-01T08:00:00Z',
    },
  ],
};

const DEMAND_EMPTY: InternshipDemand = {
  jobId: 15,
  title: 'Thực tập sinh Frontend React',
  companyId: 1,
  companyName: 'Công ty Cổ phần Công nghệ Nam Phương',
  preferredBatch: null,
  durationWeeks: null,
  deadline: null,
  hiredWaitingPlacement: 0,
  activePlacements: [],
};

const HIRED_PAGE_1: PageResponse<StaffApplicationSummaryResponse> = {
  items: [
    {
      id: 9, // already in DEMAND_JAVA.activePlacements -> must be filtered out
      jobId: 13,
      jobTitle: 'Thực tập sinh Java Backend',
      companyId: 1,
      companyName: 'Công ty Cổ phần Công nghệ Nam Phương',
      candidateUserId: 3,
      candidateName: 'Lê Minh Châu',
      candidateEmail: 'candidate3@rikkeijobs.test',
      status: 'HIRED',
      roundCount: 2,
      matchScore: 88,
      createdAt: '2026-08-10T08:00:00Z',
      updatedAt: '2026-08-20T08:00:00Z',
    },
    {
      id: 8,
      jobId: 13,
      jobTitle: 'Thực tập sinh Java Backend',
      companyId: 1,
      companyName: 'Công ty Cổ phần Công nghệ Nam Phương',
      candidateUserId: 1,
      candidateName: 'Nguyễn Văn An',
      candidateEmail: 'candidate1@rikkeijobs.test',
      status: 'HIRED',
      roundCount: 2,
      matchScore: 92,
      createdAt: '2026-08-11T08:00:00Z',
      updatedAt: '2026-08-21T08:00:00Z',
    },
  ],
  page: 1,
  size: 100,
  totalItems: 3,
  totalPages: 2,
};

const HIRED_PAGE_2: PageResponse<StaffApplicationSummaryResponse> = {
  items: [
    {
      id: 12,
      jobId: 13,
      jobTitle: 'Thực tập sinh Java Backend',
      companyId: 1,
      companyName: 'Công ty Cổ phần Công nghệ Nam Phương',
      candidateUserId: 4,
      candidateName: 'Phạm Hoàng Nam',
      candidateEmail: 'candidate4@rikkeijobs.test',
      status: 'HIRED',
      roundCount: 1,
      matchScore: 85,
      createdAt: '2026-08-12T08:00:00Z',
      updatedAt: '2026-08-22T08:00:00Z',
    },
  ],
  page: 2,
  size: 100,
  totalItems: 3,
  totalPages: 2,
};

const CREATED_PLACEMENT: InternshipPlacement = {
  id: 2,
  jobId: 13,
  userId: 4,
  applicationId: 12,
  batchId: 'IOC-JB-2026-12',
  status: 'PLACED',
  placedBy: 7,
  placedAt: '2026-09-05T10:00:00Z',
};

const CANCELLED_PLACEMENT: InternshipPlacement = {
  id: 1,
  jobId: 13,
  userId: 3,
  applicationId: 9,
  batchId: 'IOC-JB-2026-09',
  status: 'CANCELLED',
  placedBy: 7,
  placedAt: '2026-09-01T08:00:00Z',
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

describe('StaffInternshipPlacementsPage (Direction A, Multi-page HIRED, Alerts & Cancel Modal)', () => {
  const originalFetch = globalThis.fetch;
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeAll(async () => {
    await preloadRouteForPath('/staff/internship-placements');
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    resetMotionRegistry();
    resetAuthSessionState();
    setAuthSessionHandlers({});
    setAuthToken('staff-jwt');
    document.documentElement.removeAttribute('data-scroll-locked');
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
    document.documentElement.removeAttribute('data-scroll-locked');
  });

  describe('API client methods', () => {
    it('calls staff demands, create placement, and cancel placement endpoints cleanly', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(jsonOk([DEMAND_JAVA]))
        .mockResolvedValueOnce(jsonOk(CREATED_PLACEMENT, 201))
        .mockResolvedValueOnce(jsonOk(CANCELLED_PLACEMENT));
      globalThis.fetch = fetchMock;

      const controller = new AbortController();
      const demands = await fetchInternshipDemands(controller.signal);
      expect(demands).toEqual([DEMAND_JAVA]);
      expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/v1/staff/internship-demands');

      const created = await createInternshipPlacement({
        jobId: 13,
        userId: 4,
        batchId: 'IOC-JB-2026-12',
      });
      expect(created).toEqual(CREATED_PLACEMENT);
      expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/v1/staff/internship-placements');
      expect((fetchMock.mock.calls[1]?.[1] as RequestInit).method).toBe('POST');

      const cancelled = await cancelInternshipPlacement(1);
      expect(cancelled).toEqual(CANCELLED_PLACEMENT);
      expect(fetchMock.mock.calls[2]?.[0]).toBe('/api/v1/staff/internship-placements/1/cancel');
      expect((fetchMock.mock.calls[2]?.[1] as RequestInit).method).toBe('POST');
    });
  });

  it('renders Direction A split console, loads demands, handles initial ErrorState & EmptyState', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonError(500, 'SERVER_ERROR', 'Không tải được danh sách nhu cầu'))
      .mockResolvedValueOnce(jsonOk([]));
    globalThis.fetch = fetchMock;

    render(
      <AuthProvider initialToken="staff-jwt" initialUser={createUser('STAFF')}>
        <MemoryRouter initialEntries={['/staff/internship-placements']}>
          <StaffInternshipPlacementsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveClass('rj-error-state');
    expect(alert).toHaveTextContent(/Lỗi:\s*Không tải được danh sách nhu cầu/i);

    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));

    expect(
      await screen.findByRole('heading', { level: 3, name: 'Chưa có nhu cầu thực tập' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Ghép thực tập' })).toHaveClass(
      'rj-cmd-title',
    );
  });

  it('fetches all pages of HIRED candidates, filters out placed applicationIds, and submits placement', async () => {
    const demandAfterPlace: InternshipDemand = {
      ...DEMAND_JAVA,
      hiredWaitingPlacement: 1,
      activePlacements: [
        ...DEMAND_JAVA.activePlacements,
        {
          placementId: 2,
          userId: 4,
          fullName: 'Phạm Hoàng Nam',
          email: 'candidate4@rikkeijobs.test',
          applicationId: 12,
          batchId: 'IOC-JB-2026-12',
          placedAt: '2026-09-05T10:00:00Z',
        },
      ],
    };

    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url === '/api/v1/staff/internship-demands') {
        const isAfterPost = fetchMock.mock.calls.some(
          ([u, i]) =>
            u === '/api/v1/staff/internship-placements' &&
            (i as RequestInit | undefined)?.method === 'POST',
        );
        return Promise.resolve(
          jsonOk(isAfterPost ? [demandAfterPlace] : [DEMAND_JAVA, DEMAND_EMPTY]),
        );
      }
      if (url.includes('/api/v1/staff/applications') && url.includes('page=1')) {
        return Promise.resolve(jsonOk(HIRED_PAGE_1));
      }
      if (url.includes('/api/v1/staff/applications') && url.includes('page=2')) {
        return Promise.resolve(jsonOk(HIRED_PAGE_2));
      }
      if (url === '/api/v1/staff/internship-placements' && init?.method === 'POST') {
        return Promise.resolve(jsonOk(CREATED_PLACEMENT, 201));
      }
      return Promise.reject(new Error(`Unexpected fetch URL: ${url}`));
    });
    globalThis.fetch = fetchMock as typeof globalThis.fetch;

    render(
      <AuthProvider initialToken="staff-jwt" initialUser={createUser('STAFF')}>
        <MemoryRouter initialEntries={['/staff/internship-placements']}>
          <StaffInternshipPlacementsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const demandBtn = await screen.findByRole('button', {
      name: /Thực tập sinh Java Backend/i,
    });
    expect(demandBtn).toHaveClass(
      'rj-surface-card',
      'rj-surface-card--interactive',
      'rj-row-between',
    );
    expect(demandBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(demandBtn);

    expect(demandBtn).toHaveAttribute('aria-pressed', 'true');
    const batchInput = await screen.findByLabelText(/Mã đợt IOC/i);
    expect(batchInput).toHaveValue('IOC-JB-2026-12');
    expect(batchInput).toHaveClass('rj-input');

    // Wait for page 1 + page 2 HIRED applications to finish loading
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([u]) => typeof u === 'string' && u.includes('page=2')),
      ).toBe(true);
    });

    const selectTrigger = screen.getByRole('combobox', { name: /Ứng viên đã nhận việc/i });
    await waitFor(() => {
      expect(selectTrigger).not.toBeDisabled();
    });

    // Open Select listbox and verify application 9 (Lê Minh Châu) is filtered out while page 1 #8 and page 2 #12 are present
    fireEvent.click(selectTrigger);
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).queryByText(/Lê Minh Châu/)).not.toBeInTheDocument();
    expect(within(listbox).getByText(/Nguyễn Văn An/)).toBeInTheDocument();
    const page2Option = within(listbox).getByRole('option', { name: /Phạm Hoàng Nam/i });
    fireEvent.click(page2Option);

    const submitBtn = screen.getByRole('button', { name: /Ghép thực tập/i });
    expect(submitBtn).toHaveClass('rj-btn', 'rj-btn-primary');
    fireEvent.click(submitBtn);

    const successAlert = await screen.findByRole('status');
    expect(successAlert).toHaveClass('rj-alert', 'rj-alert-success');
    expect(successAlert).toHaveTextContent('Đã ghép ứng viên vào đợt IOC thành công.');

    expect(
      fetchMock.mock.calls.some(
        ([u, i]) =>
          u === '/api/v1/staff/internship-placements' &&
          (i as RequestInit | undefined)?.method === 'POST' &&
          (i as RequestInit | undefined)?.body ===
            JSON.stringify({ jobId: 13, userId: 4, batchId: 'IOC-JB-2026-12' }),
      ),
    ).toBe(true);

    // Active placements table shows newly placed candidate too
    expect(await screen.findByText('Phạm Hoàng Nam')).toBeInTheDocument();
  });

  it('renders inline .rj-alert-danger above the form on 409 and 503 without hiding user inputs', async () => {
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url === '/api/v1/staff/internship-demands') {
        return Promise.resolve(jsonOk([DEMAND_JAVA]));
      }
      if (url.includes('/api/v1/staff/applications')) {
        return Promise.resolve(jsonOk({ ...HIRED_PAGE_1, totalPages: 1, totalItems: 2 }));
      }
      if (url === '/api/v1/staff/internship-placements' && init?.method === 'POST') {
        const count = fetchMock.mock.calls.filter(
          ([u, i]) =>
            u === '/api/v1/staff/internship-placements' &&
            (i as RequestInit | undefined)?.method === 'POST',
        ).length;
        if (count === 1) {
          return Promise.resolve(
            jsonError(409, 'ALREADY_PLACED', 'Ứng viên đã được ghép vào đợt thực tập này'),
          );
        }
        return Promise.resolve(
          jsonError(503, 'EXTERNAL_UNAVAILABLE', 'Hệ thống PM tạm thời không khả dụng'),
        );
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    globalThis.fetch = fetchMock as typeof globalThis.fetch;

    render(
      <AuthProvider initialToken="staff-jwt" initialUser={createUser('STAFF')}>
        <MemoryRouter initialEntries={['/staff/internship-placements']}>
          <StaffInternshipPlacementsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /Thực tập sinh Java Backend/i }));
    const selectTrigger = await screen.findByRole('combobox', { name: /Ứng viên đã nhận việc/i });
    await waitFor(() => expect(selectTrigger).not.toBeDisabled());

    fireEvent.click(selectTrigger);
    const listbox = await screen.findByRole('listbox');
    fireEvent.click(within(listbox).getByRole('option', { name: /Nguyễn Văn An/i }));

    const batchInput = screen.getByLabelText(/Mã đợt IOC/i);
    fireEvent.change(batchInput, { target: { value: 'IOC-CUSTOM-01' } });

    const submitBtn = screen.getByRole('button', { name: /Ghép thực tập/i });
    fireEvent.click(submitBtn);

    const alert409 = await screen.findByRole('alert');
    expect(alert409).toHaveClass('rj-alert', 'rj-alert-danger');
    expect(alert409).toHaveTextContent(/Lỗi:\s*Ứng viên đã được ghép vào đợt thực tập này/i);
    // Form stays visible and preserves user edits
    expect(screen.getByLabelText(/Mã đợt IOC/i)).toHaveValue('IOC-CUSTOM-01');
    expect(screen.getByRole('button', { name: /Ghép thực tập/i })).toBeInTheDocument();

    // Retry and receive 503
    fireEvent.click(screen.getByRole('button', { name: /Ghép thực tập/i }));
    const alert503 = await screen.findByRole('alert');
    expect(alert503).toHaveClass('rj-alert', 'rj-alert-danger');
    expect(alert503).toHaveTextContent(/Lỗi:\s*Hệ thống PM tạm thời không khả dụng/i);
    expect(screen.getByLabelText(/Mã đợt IOC/i)).toHaveValue('IOC-CUSTOM-01');
  });

  it('supports accessible .rj-dialog cancel modal (Tab/Shift+Tab/Escape/focus restore) and cancel submission', async () => {
    const demandAfterCancel: InternshipDemand = {
      ...DEMAND_JAVA,
      hiredWaitingPlacement: 3,
      activePlacements: [],
    };

    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url === '/api/v1/staff/internship-demands') {
        const cancelled = fetchMock.mock.calls.some(
          ([u, i]) =>
            u === '/api/v1/staff/internship-placements/1/cancel' &&
            (i as RequestInit | undefined)?.method === 'POST',
        );
        return Promise.resolve(jsonOk([cancelled ? demandAfterCancel : DEMAND_JAVA]));
      }
      if (url.includes('/api/v1/staff/applications')) {
        return Promise.resolve(jsonOk({ ...HIRED_PAGE_1, totalPages: 1, totalItems: 2 }));
      }
      if (url === '/api/v1/staff/internship-placements/1/cancel' && init?.method === 'POST') {
        return Promise.resolve(jsonOk(CANCELLED_PLACEMENT));
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    globalThis.fetch = fetchMock as typeof globalThis.fetch;

    render(
      <AuthProvider initialToken="staff-jwt" initialUser={createUser('STAFF')}>
        <MemoryRouter initialEntries={['/staff/internship-placements']}>
          <StaffInternshipPlacementsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /Thực tập sinh Java Backend/i }));

    const table = await screen.findByRole('table');
    expect(table).toHaveClass('rj-data-table');
    expect(within(table).getByText('01/09/2026')).toBeInTheDocument();

    const cancelRowBtn = within(table).getByRole('button', { name: 'Hủy ghép' });
    cancelRowBtn.focus();
    fireEvent.click(cancelRowBtn);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveClass('rj-dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');

    // Focus trap: Tab and Shift+Tab keep focus within dialog
    const dialogButtons = within(dialog).getAllByRole('button');
    const firstBtn = dialogButtons[0];
    const lastBtn = dialogButtons[dialogButtons.length - 1];
    expect(document.activeElement).toBe(firstBtn);

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(lastBtn);

    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(firstBtn);

    // Escape closes dialog and restores focus to trigger button
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(document.activeElement).toBe(cancelRowBtn);
    expect(document.documentElement.hasAttribute('data-scroll-locked')).toBe(false);

    // Re-open and test backdrop click close
    fireEvent.click(cancelRowBtn);
    const backdropDialog = await screen.findByRole('dialog');
    fireEvent.click(backdropDialog.parentElement!);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Re-open and confirm cancellation
    fireEvent.click(cancelRowBtn);
    const reopenedDialog = await screen.findByRole('dialog');
    fireEvent.click(within(reopenedDialog).getByRole('button', { name: 'Xác nhận hủy ghép' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    const successText = await screen.findByText('Đã hủy lượt ghép thực tập thành công.');
    const successAlert = successText.closest('[role="status"]');
    expect(successAlert).toHaveClass('rj-alert', 'rj-alert-success');

    expect(
      fetchMock.mock.calls.some(
        ([u, i]) =>
          u === '/api/v1/staff/internship-placements/1/cancel' &&
          (i as RequestInit | undefined)?.method === 'POST',
      ),
    ).toBe(true);
  });

  it('shows inline .rj-alert-danger above the form when cancel returns 409', async () => {
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url === '/api/v1/staff/internship-demands') {
        return Promise.resolve(jsonOk([DEMAND_JAVA]));
      }
      if (url.includes('/api/v1/staff/applications')) {
        return Promise.resolve(jsonOk({ ...HIRED_PAGE_1, totalPages: 1, totalItems: 2 }));
      }
      if (url === '/api/v1/staff/internship-placements/1/cancel' && init?.method === 'POST') {
        return Promise.resolve(
          jsonError(409, 'PLACEMENT_ALREADY_CANCELLED', 'Lượt ghép thực tập đã được hủy'),
        );
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    globalThis.fetch = fetchMock as typeof globalThis.fetch;

    render(
      <AuthProvider initialToken="staff-jwt" initialUser={createUser('STAFF')}>
        <MemoryRouter initialEntries={['/staff/internship-placements']}>
          <StaffInternshipPlacementsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /Thực tập sinh Java Backend/i }));
    const table = await screen.findByRole('table');
    fireEvent.click(within(table).getByRole('button', { name: 'Hủy ghép' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận hủy ghép' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveClass('rj-alert', 'rj-alert-danger');
    expect(alert).toHaveTextContent(/Lỗi:\s*Lượt ghép thực tập đã được hủy/i);
    expect(screen.getByRole('button', { name: /Ghép thực tập/i })).toBeInTheDocument();
  });

  it('prevents duplicate POST when clicking "Ghép thực tập" twice in the same frame', async () => {
    let resolvePost: (res: Response) => void = () => {};
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url === '/api/v1/staff/internship-demands') {
        return Promise.resolve(jsonOk([DEMAND_JAVA]));
      }
      if (url.includes('/api/v1/staff/applications')) {
        return Promise.resolve(jsonOk({ ...HIRED_PAGE_1, totalPages: 1, totalItems: 2 }));
      }
      if (url === '/api/v1/staff/internship-placements' && init?.method === 'POST') {
        return new Promise<Response>((resolve) => {
          resolvePost = resolve;
        });
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    globalThis.fetch = fetchMock as typeof globalThis.fetch;

    render(
      <AuthProvider initialToken="staff-jwt" initialUser={createUser('STAFF')}>
        <MemoryRouter initialEntries={['/staff/internship-placements']}>
          <StaffInternshipPlacementsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /Thực tập sinh Java Backend/i }));
    const selectTrigger = await screen.findByRole('combobox', { name: /Ứng viên đã nhận việc/i });
    await waitFor(() => expect(selectTrigger).not.toBeDisabled());

    fireEvent.click(selectTrigger);
    const listbox = await screen.findByRole('listbox');
    fireEvent.click(within(listbox).getByRole('option', { name: /Nguyễn Văn An/i }));

    const submitBtn = screen.getByRole('button', { name: /Ghép thực tập/i });
    // Two synchronous clicks in the same frame before state re-renders disabled
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);

    const postCalls = fetchMock.mock.calls.filter(
      ([u, i]) =>
        u === '/api/v1/staff/internship-placements' &&
        (i as RequestInit | undefined)?.method === 'POST',
    );
    expect(postCalls).toHaveLength(1);

    resolvePost(jsonOk(CREATED_PLACEMENT, 201));
    expect(await screen.findByText('Đã ghép ứng viên vào đợt IOC thành công.')).toBeInTheDocument();
  });

  it('prevents duplicate cancel POST when clicking "Xác nhận hủy ghép" twice in the same frame', async () => {
    let resolveCancel: (res: Response) => void = () => {};
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url === '/api/v1/staff/internship-demands') {
        return Promise.resolve(jsonOk([DEMAND_JAVA]));
      }
      if (url.includes('/api/v1/staff/applications')) {
        return Promise.resolve(jsonOk({ ...HIRED_PAGE_1, totalPages: 1, totalItems: 2 }));
      }
      if (url === '/api/v1/staff/internship-placements/1/cancel' && init?.method === 'POST') {
        return new Promise<Response>((resolve) => {
          resolveCancel = resolve;
        });
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    globalThis.fetch = fetchMock as typeof globalThis.fetch;

    render(
      <AuthProvider initialToken="staff-jwt" initialUser={createUser('STAFF')}>
        <MemoryRouter initialEntries={['/staff/internship-placements']}>
          <StaffInternshipPlacementsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /Thực tập sinh Java Backend/i }));
    const table = await screen.findByRole('table');
    fireEvent.click(within(table).getByRole('button', { name: 'Hủy ghép' }));

    const dialog = await screen.findByRole('dialog');
    const confirmBtn = within(dialog).getByRole('button', { name: 'Xác nhận hủy ghép' });
    fireEvent.click(confirmBtn);
    fireEvent.click(confirmBtn);

    const cancelCalls = fetchMock.mock.calls.filter(
      ([u, i]) =>
        u === '/api/v1/staff/internship-placements/1/cancel' &&
        (i as RequestInit | undefined)?.method === 'POST',
    );
    expect(cancelCalls).toHaveLength(1);

    resolveCancel(jsonOk(CANCELLED_PLACEMENT));
    expect(await screen.findByText('Đã hủy lượt ghép thực tập thành công.')).toBeInTheDocument();
  });

  it('preserves loaded HIRED candidates when clicking the already-selected demand card', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url === '/api/v1/staff/internship-demands') {
        return Promise.resolve(jsonOk([DEMAND_JAVA, DEMAND_EMPTY]));
      }
      if (url.includes('/api/v1/staff/applications')) {
        return Promise.resolve(jsonOk({ ...HIRED_PAGE_1, totalPages: 1, totalItems: 2 }));
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    globalThis.fetch = fetchMock as typeof globalThis.fetch;

    render(
      <AuthProvider initialToken="staff-jwt" initialUser={createUser('STAFF')}>
        <MemoryRouter initialEntries={['/staff/internship-placements']}>
          <StaffInternshipPlacementsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const demandBtn = await screen.findByRole('button', { name: /Thực tập sinh Java Backend/i });
    fireEvent.click(demandBtn);

    const selectTrigger = await screen.findByRole('combobox', { name: /Ứng viên đã nhận việc/i });
    await waitFor(() => expect(selectTrigger).not.toBeDisabled());

    // Click the exact same already-selected demand card again
    fireEvent.click(demandBtn);

    expect(selectTrigger).not.toBeDisabled();
    expect(screen.getByText('1 ứng viên chờ ghép')).toBeInTheDocument();

    fireEvent.click(selectTrigger);
    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getByRole('option', { name: /Nguyễn Văn An/i })).toBeInTheDocument();
  });

  it('keeps focus off document.body after confirming cancel removes the trigger row on reload', async () => {
    const demandAfterCancel: InternshipDemand = {
      ...DEMAND_JAVA,
      hiredWaitingPlacement: 3,
      activePlacements: [],
    };
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url === '/api/v1/staff/internship-demands') {
        const cancelled = fetchMock.mock.calls.some(
          ([u, i]) =>
            u === '/api/v1/staff/internship-placements/1/cancel' &&
            (i as RequestInit | undefined)?.method === 'POST',
        );
        return Promise.resolve(jsonOk([cancelled ? demandAfterCancel : DEMAND_JAVA]));
      }
      if (url.includes('/api/v1/staff/applications')) {
        return Promise.resolve(jsonOk({ ...HIRED_PAGE_1, totalPages: 1, totalItems: 2 }));
      }
      if (url === '/api/v1/staff/internship-placements/1/cancel' && init?.method === 'POST') {
        return Promise.resolve(jsonOk(CANCELLED_PLACEMENT));
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    globalThis.fetch = fetchMock as typeof globalThis.fetch;

    render(
      <AuthProvider initialToken="staff-jwt" initialUser={createUser('STAFF')}>
        <MemoryRouter initialEntries={['/staff/internship-placements']}>
          <StaffInternshipPlacementsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /Thực tập sinh Java Backend/i }));
    const table = await screen.findByRole('table');
    const cancelRowBtn = within(table).getByRole('button', { name: 'Hủy ghép' });
    cancelRowBtn.focus();
    fireEvent.click(cancelRowBtn);

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận hủy ghép' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });

    const successText = await screen.findByText('Đã hủy lượt ghép thực tập thành công.');
    const successAlert = successText.closest('[role="status"]');
    expect(successAlert).not.toBeNull();
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toBe(successAlert);
  });

  it('enforces STAFF-only access on /staff/internship-placements via AppRoutes', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonOk([DEMAND_JAVA]));
    globalThis.fetch = fetchMock;

    const { unmount } = render(
      <AuthProvider initialToken="staff-jwt" initialUser={createUser('STAFF')}>
        <MemoryRouter initialEntries={['/staff/internship-placements']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ghép thực tập' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Thực tập sinh Java Backend')).toBeInTheDocument();
    unmount();

    const blockedFetch = vi.fn();
    globalThis.fetch = blockedFetch;

    render(
      <AuthProvider initialToken="hr-jwt" initialUser={createUser('HR')}>
        <MemoryRouter initialEntries={['/staff/internship-placements']}>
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
