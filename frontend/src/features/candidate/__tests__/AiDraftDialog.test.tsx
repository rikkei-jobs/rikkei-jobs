import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { AiDraftDialog } from '../components/cv/AiDraftDialog';
import type { AiDraft } from '../api/cvTypes';
import { resetAuthSessionState, setAuthToken } from '../../../shared/api/httpClient';

const DRAFT: AiDraft = {
  id: 7,
  cvId: 1,
  section: 'SUMMARY',
  projectId: null,
  targetJobId: null,
  output:
    'Lập trình viên Backend với nền tảng Java, Spring Boot và SQL vững chắc. Thành thạo triển khai Kubernetes cho hệ thống lớn, giúp rút ngắn 30% thời gian phản hồi.',
  warnings: [
    { kind: 'UNSUPPORTED_CLAIM', value: 'Kubernetes' },
    { kind: 'NUMERIC_CLAIM', value: '30' },
  ],
  status: 'DRAFT',
  createdAt: '2026-12-07T09:00:00Z',
  currentText: 'Sinh viên kỹ sư phần mềm, tập trung vào Java và Spring Boot.',
};

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const stubFetch = () => {
  const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.endsWith('/api/v1/cvs/1/ai-write') && method === 'POST') {
      return Promise.resolve(jsonResponse(DRAFT, 201));
    }
    if (url.includes('/api/v1/cvs/1/ai-drafts')) {
      return Promise.resolve(
        jsonResponse({ items: [DRAFT], page: 1, size: 5, totalItems: 1, totalPages: 1 }),
      );
    }
    if (url.endsWith('/api/v1/ai-drafts/7/accept')) {
      return Promise.resolve(jsonResponse({ ...DRAFT, status: 'ACCEPTED' }));
    }
    if (url.endsWith('/api/v1/ai-drafts/7/discard')) {
      return Promise.resolve(jsonResponse({ ...DRAFT, status: 'DISCARDED' }));
    }
    return Promise.resolve(jsonResponse({}, 404));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const renderDialog = (onAccepted = vi.fn(), onClose = vi.fn()) =>
  render(
    <AiDraftDialog
      cvId={1}
      section="SUMMARY"
      projectId={null}
      projectName={null}
      currentText={DRAFT.currentText}
      triggerElement={null}
      onClose={onClose}
      onAccepted={onAccepted}
    />,
  );

describe('AiDraftDialog (AI-02)', () => {
  beforeEach(() => {
    resetAuthSessionState();
    setAuthToken('test-token');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the two-column compare view with warned details highlighted', async () => {
    stubFetch();
    renderDialog();

    expect(
      await screen.findByText(/Sinh viên kỹ sư phần mềm, tập trung vào Java và Spring Boot/),
    ).toBeInTheDocument();
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(await screen.findByText('Kubernetes', { selector: 'mark' })).toBeInTheDocument();
    expect(screen.getByText('30', { selector: 'mark' })).toBeInTheDocument();
    expect(
      screen.getByText(/Kỹ năng hoặc công nghệ này không có trong hồ sơ của bạn/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Con số này không có trong hồ sơ của bạn/),
    ).toBeInTheDocument();
  });

  it('accepts the draft through POST /ai-drafts/{id}/accept and notifies the page', async () => {
    const fetchMock = stubFetch();
    const onAccepted = vi.fn();
    renderDialog(onAccepted);

    fireEvent.click(await screen.findByRole('button', { name: /Dùng bản này/i }));

    await waitFor(() => expect(onAccepted).toHaveBeenCalledTimes(1));
    const acceptCall = fetchMock.mock.calls.find(([input]) =>
      String(input).endsWith('/api/v1/ai-drafts/7/accept'),
    );
    expect(acceptCall).toBeTruthy();
    expect(onAccepted.mock.calls[0]?.[0]).toMatchObject({ id: 7, status: 'ACCEPTED' });
  });

  it('discards the draft through POST /ai-drafts/{id}/discard and closes without accepting', async () => {
    const fetchMock = stubFetch();
    const onClose = vi.fn();
    const onAccepted = vi.fn();
    renderDialog(onAccepted, onClose);

    fireEvent.click(await screen.findByRole('button', { name: /^Bỏ$/i }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onAccepted).not.toHaveBeenCalled();
    const discardCall = fetchMock.mock.calls.find(([input]) =>
      String(input).endsWith('/api/v1/ai-drafts/7/discard'),
    );
    expect(discardCall).toBeTruthy();
  });

  it('regenerates a draft through POST /cvs/{id}/ai-write when clicking Viết lại', async () => {
    const fetchMock = stubFetch();
    renderDialog();

    await screen.findByText('Kubernetes', { selector: 'mark' });
    fireEvent.click(screen.getByRole('button', { name: /Viết lại/i }));

    await waitFor(() => {
      const writeCalls = fetchMock.mock.calls.filter(
        ([input, init]) =>
          String(input).endsWith('/api/v1/cvs/1/ai-write') && init?.method === 'POST',
      );
      expect(writeCalls.length).toBe(2);
      const body = JSON.parse(String(writeCalls[1]?.[1]?.body)) as { section: string };
      expect(body.section).toBe('SUMMARY');
    });
  });

  it('offers the recent draft history with Vietnamese status labels', async () => {
    stubFetch();
    renderDialog();

    expect(await screen.findByText('Bản nháp AI gần đây')).toBeInTheDocument();
    expect(screen.getByText('Chờ chọn')).toBeInTheDocument();
  });

  it('shows the calm quota copy when the daily AI limit is exhausted', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          jsonResponse(
            { code: 'RATE_LIMITED', message: 'Bạn đã đạt hạn mức AI trong ngày.' },
            429,
          ),
        ),
      ),
    );
    renderDialog();

    expect(
      await screen.findByText(/Bạn đã đạt hạn mức AI trong ngày/),
    ).toBeInTheDocument();
  });
});
