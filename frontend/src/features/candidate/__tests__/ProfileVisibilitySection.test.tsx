import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, waitFor, fireEvent } from '@testing-library/react';
import { ProfileVisibilitySection } from '../components/profile/ProfileVisibilitySection';
import type { ProfileReviewEntry, ProfileVisibilityState } from '../api/visibilityTypes';
import {
  resetAuthSessionState,
  setAuthSessionHandlers,
  setAuthToken,
} from '../../../shared/api/httpClient';

type FetchCall = readonly [input: RequestInfo | URL, init?: RequestInit];

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const state = (overrides: Partial<ProfileVisibilityState> = {}): ProfileVisibilityState => ({
  visibility: 'PRIVATE',
  publicProfile: false,
  visibleToRecruiters: false,
  lastRejectionReason: null,
  consentAt: null,
  consentWithdrawnAt: null,
  ...overrides,
});

const HISTORY: readonly ProfileReviewEntry[] = [
  {
    id: 1,
    action: 'SUBMIT',
    reason: null,
    actorId: 1,
    createdAt: '2026-11-20T03:00:00Z',
  },
];

const stubFetch = (
  options: {
    initial?: ProfileVisibilityState;
    history?: readonly ProfileReviewEntry[];
    historyPages?: number;
    historyTotalItems?: number;
    publishResponse?: { status: number; body: unknown };
  } = {},
) => {
  let current = options.initial ?? state();
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost').pathname;
    if (url.endsWith('/api/v1/profiles/me/review-history')) {
      return Promise.resolve(
        jsonResponse({
          items: options.history ?? [],
          page: Number(new URL(String(input), 'http://localhost').searchParams.get('page') ?? 1),
          size: 20,
          totalItems: options.historyTotalItems ?? (options.history ?? []).length,
          totalPages: options.historyPages ?? ((options.history ?? []).length ? 1 : 0),
        }),
      );
    }
    if (url.endsWith('/api/v1/profiles/me/visibility')) {
      return Promise.resolve(jsonResponse(current));
    }
    if (url.endsWith('/api/v1/profiles/me/publish') && init?.method === 'POST') {
      if (options.publishResponse) {
        return Promise.resolve(
          jsonResponse(options.publishResponse.body, options.publishResponse.status),
        );
      }
      current = state({ visibility: 'PENDING', consentAt: '2026-11-28T00:00:00Z' });
      return Promise.resolve(jsonResponse(current));
    }
    if (url.endsWith('/api/v1/profiles/me/withdraw') && init?.method === 'POST') {
      current = state({ visibility: 'PRIVATE', consentWithdrawnAt: '2026-11-28T00:00:00Z' });
      return Promise.resolve(jsonResponse(current));
    }
    return Promise.resolve(jsonResponse({}));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('ProfileVisibilitySection (HS-05)', () => {
  beforeEach(() => {
    setAuthToken('test-token');
    resetAuthSessionState();
  });

  afterEach(() => {
    setAuthToken(null);
    setAuthSessionHandlers({});
    vi.restoreAllMocks();
    delete (globalThis as { fetch?: unknown }).fetch;
  });

  it('disables the publish button until consent is checked', async () => {
    stubFetch();
    render(<ProfileVisibilitySection />);

    const publish = await screen.findByRole('button', { name: 'Gửi duyệt công khai' });
    expect(publish).toBeDisabled();

    fireEvent.click(screen.getByLabelText(/Tôi đồng ý công khai hồ sơ/));
    expect(publish).not.toBeDisabled();
  });

  it('never calls the API while consent is unchecked', async () => {
    const fetchMock = stubFetch();
    render(<ProfileVisibilitySection />);

    await screen.findByRole('button', { name: 'Gửi duyệt công khai' });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi duyệt công khai' }));

    const posts = (fetchMock.mock.calls as readonly FetchCall[]).filter(
      (call) => call[1]?.method === 'POST',
    );
    expect(posts).toHaveLength(0);
  });

  it('sends consent and moves the badge to PENDING', async () => {
    const fetchMock = stubFetch();
    render(<ProfileVisibilitySection />);

    await screen.findByRole('button', { name: 'Gửi duyệt công khai' });
    fireEvent.click(screen.getByLabelText(/Tôi đồng ý công khai hồ sơ/));
    fireEvent.click(screen.getByRole('button', { name: 'Gửi duyệt công khai' }));

    await waitFor(() => expect(screen.getByText('Đang chờ duyệt')).toBeInTheDocument());

    const post = (fetchMock.mock.calls as readonly FetchCall[]).find(
      (call) => String(call[0]).endsWith('/publish') && call[1]?.method === 'POST',
    );
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ consent: true });
  });

  it('shows the rejection reason and offers a resubmit', async () => {
    stubFetch({
      initial: state({
        visibility: 'REJECTED',
        lastRejectionReason: 'Bổ sung vai trò dự án cụ thể hơn.',
      }),
      history: [
        ...HISTORY,
        {
          id: 2,
          action: 'REJECT',
          reason: 'Bổ sung vai trò dự án cụ thể hơn.',
          actorId: 9,
          createdAt: '2026-11-27T03:00:00Z',
        },
      ],
    });
    render(<ProfileVisibilitySection />);

    expect(await screen.findByText('Bị trả lại')).toBeInTheDocument();
    // The reason appears in the warning block and again in the history list.
    expect(screen.getAllByText(/Bổ sung vai trò dự án cụ thể hơn/).length).toBeGreaterThanOrEqual(
      1,
    );
    expect(screen.getByRole('button', { name: 'Gửi duyệt lại' })).toBeInTheDocument();
  });

  it('offers withdraw for a public profile and hides publish', async () => {
    stubFetch({
      initial: state({ visibility: 'PUBLIC', publicProfile: true, visibleToRecruiters: true }),
    });
    render(<ProfileVisibilitySection />);

    expect(await screen.findByText('Đã công khai')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rút công khai' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gửi duyệt công khai' })).not.toBeInTheDocument();
    expect(screen.getByText('Hồ sơ của bạn đang hiển thị với nhà tuyển dụng.')).toBeInTheDocument();
  });

  it('withdraws immediately and returns the badge to PRIVATE', async () => {
    stubFetch({
      initial: state({ visibility: 'PUBLIC', publicProfile: true, visibleToRecruiters: true }),
    });
    render(<ProfileVisibilitySection />);

    fireEvent.click(await screen.findByRole('button', { name: 'Rút công khai' }));

    await waitFor(() => expect(screen.getByText('Riêng tư')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Gửi duyệt công khai' })).toBeInTheDocument();
  });

  it('renders the review history with actor and time', async () => {
    stubFetch({ initial: state({ visibility: 'PENDING' }), history: HISTORY });
    render(<ProfileVisibilitySection />);

    expect(await screen.findByText('Gửi duyệt')).toBeInTheDocument();
    expect(screen.getByText(/Người thực hiện #1/)).toBeInTheDocument();
    expect(screen.getByText(/2026/)).toBeInTheDocument();
  });

  it('shows a calm 409 message and resyncs the state from the server', async () => {
    const fetchMock = stubFetch({
      publishResponse: {
        status: 409,
        body: { code: 'INVALID_VISIBILITY_TRANSITION', message: 'conflict' },
      },
    });
    render(<ProfileVisibilitySection />);

    await screen.findByRole('button', { name: 'Gửi duyệt công khai' });
    fireEvent.click(screen.getByLabelText(/Tôi đồng ý công khai hồ sơ/));
    fireEvent.click(screen.getByRole('button', { name: 'Gửi duyệt công khai' }));

    expect(
      await screen.findByText(
        'Trạng thái hồ sơ hiện tại không cho phép thao tác này. Hệ thống đã cập nhật lại trạng thái mới nhất.',
      ),
    ).toBeInTheDocument();
    // A stale tab must refetch /visibility after the conflict, not keep the old badge.
    const visibilityCalls = (fetchMock.mock.calls as readonly FetchCall[]).filter(([url]) =>
      String(url).endsWith('/api/v1/profiles/me/visibility'),
    );
    expect(visibilityCalls.length).toBeGreaterThanOrEqual(2);
  });

  it('does not blame the consent checkbox for an unrelated 400', async () => {
    stubFetch({
      publishResponse: {
        status: 400,
        body: { code: 'VALIDATION_ERROR', message: 'Tham số phân trang không hợp lệ' },
      },
    });
    render(<ProfileVisibilitySection />);

    await screen.findByRole('button', { name: 'Gửi duyệt công khai' });
    fireEvent.click(screen.getByLabelText(/Tôi đồng ý công khai hồ sơ/));
    fireEvent.click(screen.getByRole('button', { name: 'Gửi duyệt công khai' }));

    expect(
      await screen.findByText('Yêu cầu chưa hợp lệ. Vui lòng kiểm tra lại rồi thử lại.'),
    ).toBeInTheDocument();
  });

  it('explains an empty history instead of showing a blank block', async () => {
    stubFetch();
    render(<ProfileVisibilitySection />);

    expect(await screen.findByText('Chưa có lần gửi duyệt nào.')).toBeInTheDocument();
  });

  it('loads another bounded history page and allows returning to the first page', async () => {
    const fetchMock = stubFetch({ history: HISTORY, historyPages: 2 });
    render(<ProfileVisibilitySection />);
    expect(await screen.findByText('Trang 1 / 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trang trước' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(await screen.findByText('Trang 2 / 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trang sau' })).toBeDisabled();
    expect(
      (fetchMock.mock.calls as readonly FetchCall[]).some(([url]) =>
        String(url).includes('review-history?page=2&size=20'),
      ),
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Trang trước' }));
    expect(await screen.findByText('Trang 1 / 2')).toBeInTheDocument();
  });

  it('uses Direction A shared primitives across loading, error, and ready branches with aria-labelledby="hs05-heading"', async () => {
    let resolveVisibility!: (res: Response) => void;
    let attempt = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = new URL(String(input), 'http://localhost').pathname;
        if (url.endsWith('/api/v1/profiles/me/visibility')) {
          attempt += 1;
          if (attempt === 1) {
            return new Promise<Response>((resolve) => {
              resolveVisibility = resolve;
            });
          }
          return Promise.resolve(
            jsonResponse(state({ visibility: 'PENDING', publicProfile: true })),
          );
        }
        return Promise.resolve(
          jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
        );
      }),
    );

    const onVisibilityChange = vi.fn();
    const { container } = render(
      <ProfileVisibilitySection onVisibilityChange={onVisibilityChange} />,
    );

    const loadingSection = container.querySelector('section[aria-labelledby="hs05-heading"]');
    expect(loadingSection).toHaveClass('rj-surface-card');
    expect(loadingSection).toHaveAttribute('aria-busy', 'true');
    expect(
      screen.getByRole('status', { name: 'Đang tải trạng thái công khai...' }),
    ).toBeInTheDocument();
    expect(onVisibilityChange).toHaveBeenCalledWith(null);

    resolveVisibility(jsonResponse({ code: 'INTERNAL_ERROR', message: 'fail' }, 500));

    const retryBtn = await screen.findByRole('button', { name: 'Thử lại' });
    const errorSection = container.querySelector('section[aria-labelledby="hs05-heading"]');
    expect(errorSection).toHaveClass('rj-surface-card');
    expect(screen.getByRole('alert')).toHaveTextContent(/Lỗi:/);

    fireEvent.click(retryBtn);

    const badge = await screen.findByText('Đang chờ duyệt');
    expect(badge).toHaveClass('rj-badge', 'rj-badge-warning');
    expect(container.querySelector('section[aria-labelledby="hs05-heading"]')).toHaveClass(
      'rj-surface-card',
    );
    await waitFor(() => {
      expect(onVisibilityChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ visibility: 'PENDING', publicProfile: true }),
      );
    });
  });

  it('wires aria-describedby on disabled publish button, uses .hs-checkbox-row, and restores focus after publish and withdraw', async () => {
    stubFetch();
    render(<ProfileVisibilitySection />);

    const publish = await screen.findByRole('button', { name: 'Gửi duyệt công khai' });
    expect(publish).toBeDisabled();
    const hintId = publish.getAttribute('aria-describedby');
    expect(hintId).toBeTruthy();
    const hintEl = document.getElementById(hintId as string);
    expect(hintEl).toBeInTheDocument();

    const checkbox = screen.getByLabelText(/Tôi đồng ý công khai hồ sơ/);
    expect(checkbox.closest('label')).toHaveClass('hs-checkbox-row');

    fireEvent.click(checkbox);
    expect(publish).not.toBeDisabled();
    expect(publish).not.toHaveAttribute('aria-describedby');

    publish.focus();
    fireEvent.click(publish);

    await waitFor(() => expect(screen.getByText('Đang chờ duyệt')).toBeInTheDocument());
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
    const section = document.querySelector('section[aria-labelledby="hs05-heading"]');
    expect(section?.contains(document.activeElement)).toBe(true);

    const withdraw = screen.getByRole('button', { name: 'Rút công khai' });
    withdraw.focus();
    fireEvent.click(withdraw);

    await waitFor(() => expect(screen.getByText('Riêng tư')).toBeInTheDocument());
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
    expect(section?.contains(document.activeElement)).toBe(true);
  });

  it('formats action errors with Lỗi: prefix and preserves ready screen on history pagination failure', async () => {
    let historyPage2ShouldFail = true;
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const parsed = new URL(String(input), 'http://localhost');
        if (parsed.pathname.endsWith('/api/v1/profiles/me/visibility')) {
          return Promise.resolve(
            jsonResponse(
              state({ visibility: 'PUBLIC', publicProfile: true, visibleToRecruiters: true }),
            ),
          );
        }
        if (parsed.pathname.endsWith('/api/v1/profiles/me/review-history')) {
          const page = Number(parsed.searchParams.get('page') ?? 1);
          if (page === 2 && historyPage2ShouldFail) {
            return Promise.resolve(
              jsonResponse({ code: 'INTERNAL_ERROR', message: 'page error' }, 500),
            );
          }
          return Promise.resolve(
            jsonResponse({
              items: HISTORY,
              page,
              size: 20,
              totalItems: 21,
              totalPages: 2,
            }),
          );
        }
        if (parsed.pathname.endsWith('/api/v1/profiles/me/withdraw') && init?.method === 'POST') {
          return Promise.resolve(jsonResponse({ code: 'CONFLICT', message: 'conflict' }, 409));
        }
        return Promise.resolve(jsonResponse({}));
      }),
    );

    render(<ProfileVisibilitySection />);
    await screen.findByText('Trang 1 / 2');

    // Pagination failure keeps ready state visible and shows inline .rj-alert.rj-alert-danger with "Lỗi:"
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveClass('rj-alert', 'rj-alert-danger');
    expect(alert).toHaveTextContent(/^Lỗi:/);
    expect(screen.getByText('Đã công khai')).toBeInTheDocument();
    expect(screen.getByText('Trang 1 / 2')).toBeInTheDocument();

    // Succeeding page change clears the previous inline error
    historyPage2ShouldFail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    await waitFor(() => expect(screen.getByText('Trang 2 / 2')).toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('guards against stale history pagination responses and handles empty out-of-range page gracefully', async () => {
    let resolvePage1!: (res: Response) => void;
    let historyCalls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const parsed = new URL(String(input), 'http://localhost');
        if (parsed.pathname.endsWith('/api/v1/profiles/me/visibility')) {
          return Promise.resolve(jsonResponse(state()));
        }
        if (parsed.pathname.endsWith('/api/v1/profiles/me/review-history')) {
          historyCalls += 1;
          const page = Number(parsed.searchParams.get('page') ?? 1);
          if (historyCalls === 1) {
            return Promise.resolve(
              jsonResponse({ items: [], page: 2, size: 20, totalItems: 5, totalPages: 1 }),
            );
          }
          if (page === 1) {
            return new Promise<Response>((resolve) => {
              resolvePage1 = resolve;
            });
          }
        }
        return Promise.resolve(jsonResponse({}));
      }),
    );

    render(<ProfileVisibilitySection />);
    const returnBtn = await screen.findByRole('button', { name: 'Về trang 1' });
    expect(screen.getByText(/Trang này không có dữ liệu/)).toBeInTheDocument();

    fireEvent.click(returnBtn);
    resolvePage1(jsonResponse({ items: HISTORY, page: 1, size: 20, totalItems: 1, totalPages: 1 }));
    expect(await screen.findByText('Gửi duyệt')).toBeInTheDocument();
  });

  it('aborts in-flight history pagination on unmount without React state update warnings', async () => {
    let capturedSignal: AbortSignal | undefined;
    let resolvePage2!: (res: Response) => void;
    let callCount = 0;
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const parsed = new URL(String(input), 'http://localhost');
        if (parsed.pathname.endsWith('/api/v1/profiles/me/visibility')) {
          return Promise.resolve(jsonResponse(state()));
        }
        if (parsed.pathname.endsWith('/api/v1/profiles/me/review-history')) {
          callCount += 1;
          if (callCount === 1) {
            return Promise.resolve(
              jsonResponse({ items: HISTORY, page: 1, size: 20, totalItems: 25, totalPages: 2 }),
            );
          }
          capturedSignal = init?.signal ?? undefined;
          return new Promise<Response>((resolve) => {
            resolvePage2 = resolve;
          });
        }
        return Promise.resolve(jsonResponse({}));
      }),
    );

    try {
      const { unmount } = render(<ProfileVisibilitySection />);
      await screen.findByText('Trang 1 / 2');

      fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
      expect(capturedSignal?.aborted).toBe(false);

      unmount();
      expect(capturedSignal?.aborted).toBe(true);

      resolvePage2(
        jsonResponse({ items: HISTORY, page: 2, size: 20, totalItems: 25, totalPages: 2 }),
      );
      await Promise.resolve();

      const warnings = consoleErrorSpy.mock.calls.map((args) => args.map(String).join(' '));
      expect(warnings).toEqual([]);
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it('ignores a second synchronous Publish click before React re-renders disabled state', async () => {
    let current = state();
    let resolvePublish!: (res: Response) => void;
    const publishSignals: AbortSignal[] = [];

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost').pathname;
      if (url.endsWith('/api/v1/profiles/me/visibility')) {
        return Promise.resolve(jsonResponse(current));
      }
      if (url.endsWith('/api/v1/profiles/me/review-history')) {
        return Promise.resolve(
          jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
        );
      }
      if (url.endsWith('/api/v1/profiles/me/publish') && init?.method === 'POST') {
        if (init.signal) {
          publishSignals.push(init.signal);
        }
        return new Promise<Response>((resolve) => {
          resolvePublish = (res) => {
            current = state({ visibility: 'PENDING', consentAt: '2026-11-28T00:00:00Z' });
            resolve(res);
          };
        });
      }
      return Promise.resolve(jsonResponse({}));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<ProfileVisibilitySection />);

    const publishBtn = await screen.findByRole('button', { name: 'Gửi duyệt công khai' });
    fireEvent.click(screen.getByLabelText(/Tôi đồng ý công khai hồ sơ/));
    expect(publishBtn).not.toBeDisabled();

    act(() => {
      publishBtn.click();
      publishBtn.click();
    });

    const publishCalls = (fetchMock.mock.calls as readonly FetchCall[]).filter(
      ([input, init]) => String(input).endsWith('/publish') && init?.method === 'POST',
    );
    expect(publishCalls).toHaveLength(1);
    expect(publishSignals[0]?.aborted).toBe(false);
    expect(publishBtn).toBeDisabled();

    resolvePublish(
      jsonResponse(state({ visibility: 'PENDING', consentAt: '2026-11-28T00:00:00Z' })),
    );
    await waitFor(() => expect(screen.getByText('Đang chờ duyệt')).toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('ignores a second synchronous Withdraw click before React re-renders disabled state', async () => {
    let current = state({ visibility: 'PUBLIC', publicProfile: true, visibleToRecruiters: true });
    let resolveWithdraw!: (res: Response) => void;
    const withdrawSignals: AbortSignal[] = [];

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost').pathname;
      if (url.endsWith('/api/v1/profiles/me/visibility')) {
        return Promise.resolve(jsonResponse(current));
      }
      if (url.endsWith('/api/v1/profiles/me/review-history')) {
        return Promise.resolve(
          jsonResponse({ items: [], page: 1, size: 20, totalItems: 0, totalPages: 0 }),
        );
      }
      if (url.endsWith('/api/v1/profiles/me/withdraw') && init?.method === 'POST') {
        if (init.signal) {
          withdrawSignals.push(init.signal);
        }
        return new Promise<Response>((resolve) => {
          resolveWithdraw = (res) => {
            current = state({ visibility: 'PRIVATE', consentWithdrawnAt: '2026-11-28T00:00:00Z' });
            resolve(res);
          };
        });
      }
      return Promise.resolve(jsonResponse({}));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<ProfileVisibilitySection />);

    const withdrawBtn = await screen.findByRole('button', { name: 'Rút công khai' });
    expect(withdrawBtn).not.toBeDisabled();

    act(() => {
      withdrawBtn.click();
      withdrawBtn.click();
    });

    const withdrawCalls = (fetchMock.mock.calls as readonly FetchCall[]).filter(
      ([input, init]) => String(input).endsWith('/withdraw') && init?.method === 'POST',
    );
    expect(withdrawCalls).toHaveLength(1);
    expect(withdrawSignals[0]?.aborted).toBe(false);
    expect(withdrawBtn).toBeDisabled();

    resolveWithdraw(
      jsonResponse(state({ visibility: 'PRIVATE', consentWithdrawnAt: '2026-11-28T00:00:00Z' })),
    );
    await waitFor(() => expect(screen.getByText('Riêng tư')).toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('ignores a second synchronous history pagination click before React re-renders disabled state', async () => {
    let resolvePage2!: (res: Response) => void;
    const page2Signals: AbortSignal[] = [];

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const parsed = new URL(String(input), 'http://localhost');
      if (parsed.pathname.endsWith('/api/v1/profiles/me/visibility')) {
        return Promise.resolve(jsonResponse(state()));
      }
      if (parsed.pathname.endsWith('/api/v1/profiles/me/review-history')) {
        const page = Number(parsed.searchParams.get('page') ?? 1);
        if (page === 2) {
          if (init?.signal) {
            page2Signals.push(init.signal);
          }
          return new Promise<Response>((resolve) => {
            resolvePage2 = resolve;
          });
        }
        return Promise.resolve(
          jsonResponse({ items: HISTORY, page: 1, size: 20, totalItems: 25, totalPages: 2 }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<ProfileVisibilitySection />);

    await screen.findByText('Trang 1 / 2');
    const nextBtn = screen.getByRole('button', { name: 'Trang sau' });
    expect(nextBtn).not.toBeDisabled();

    act(() => {
      nextBtn.click();
      nextBtn.click();
    });

    const page2Calls = (fetchMock.mock.calls as readonly FetchCall[]).filter(([input]) =>
      String(input).includes('review-history?page=2'),
    );
    expect(page2Calls).toHaveLength(1);
    expect(page2Signals[0]?.aborted).toBe(false);
    expect(nextBtn).toBeDisabled();

    resolvePage2(
      jsonResponse({ items: HISTORY, page: 2, size: 20, totalItems: 25, totalPages: 2 }),
    );
    await waitFor(() => expect(screen.getByText('Trang 2 / 2')).toBeInTheDocument());
  });
});
