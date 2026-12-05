import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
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
          totalItems: (options.history ?? []).length,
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
});
