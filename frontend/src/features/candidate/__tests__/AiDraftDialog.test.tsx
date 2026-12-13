import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { AiDraftDialog } from '../components/cv/AiDraftDialog';
import type { AiDraft } from '../api/cvTypes';
import { resetAuthSessionState, setAuthToken } from '../../../shared/api/httpClient';
import { resetScrollLockForTests } from '../../../shared/utils/scrollLock';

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
        jsonResponse({
          items: [
            DRAFT,
            { ...DRAFT, id: 6, status: 'ACCEPTED', createdAt: '2026-12-06T09:00:00Z' },
            { ...DRAFT, id: 5, status: 'DISCARDED', createdAt: '2026-12-05T09:00:00Z' },
          ],
          page: 1,
          size: 5,
          totalItems: 3,
          totalPages: 1,
        }),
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

const renderDialog = (
  onAccepted = vi.fn(),
  onClose = vi.fn(),
  triggerElement: HTMLElement | null = null,
) =>
  render(
    <AiDraftDialog
      cvId={1}
      section="SUMMARY"
      projectId={null}
      projectName={null}
      currentText={DRAFT.currentText}
      triggerElement={triggerElement}
      onClose={onClose}
      onAccepted={onAccepted}
    />,
  );

describe('AiDraftDialog (AI-02)', () => {
  beforeEach(() => {
    resetScrollLockForTests();
    resetAuthSessionState();
    setAuthToken('test-token');
  });

  afterEach(() => {
    resetScrollLockForTests();
    vi.unstubAllGlobals();
  });

  it('uses Direction A shared .rj-* primitives, two-column compare, and warned details highlighted', async () => {
    stubFetch();
    renderDialog();

    expect(
      await screen.findByText(/Sinh viên kỹ sư phần mềm, tập trung vào Java và Spring Boot/),
    ).toBeInTheDocument();
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveClass('rj-dialog', 'hs04-ai-dialog');
    expect(dialog.closest('.rj-dialog-backdrop')?.parentElement).toBe(document.body);
    expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');

    const compareGrid = dialog.querySelector('.rj-split-console.rj-split-50-50');
    expect(compareGrid).not.toBeNull();
    expect(dialog.querySelector('.rj-alert.rj-alert-warning')).not.toBeNull();

    expect(await screen.findByText('Kubernetes', { selector: 'mark' })).toBeInTheDocument();
    expect(screen.getByText('30', { selector: 'mark' })).toBeInTheDocument();
    expect(
      screen.getByText(/Kỹ năng hoặc công nghệ này không có trong hồ sơ của bạn/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Con số này không có trong hồ sơ của bạn/)).toBeInTheDocument();
  });

  it('sorts warned terms descending by length and applies numeric boundaries for NUMERIC_CLAIM', async () => {
    const boundaryDraft: AiDraft = {
      ...DRAFT,
      output:
        'Kinh nghiệm Spring Boot và Spring với 300 người dùng từ năm 2030, giúp tăng 30% hiệu năng.',
      warnings: [
        { kind: 'UNSUPPORTED_CLAIM', value: 'Spring' },
        { kind: 'UNSUPPORTED_CLAIM', value: 'Spring Boot' },
        { kind: 'NUMERIC_CLAIM', value: '30' },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/api/v1/cvs/1/ai-write') && init?.method === 'POST') {
          return Promise.resolve(jsonResponse(boundaryDraft, 201));
        }
        return Promise.resolve(
          jsonResponse({ items: [], page: 1, size: 5, totalItems: 0, totalPages: 0 }),
        );
      }),
    );

    renderDialog();

    const springBootMark = await screen.findByText('Spring Boot', { selector: 'mark' });
    expect(springBootMark).toBeInTheDocument();
    expect(screen.getByText('Spring', { selector: 'mark' })).toBeInTheDocument();

    const numericMarks = screen.getAllByText('30', { selector: 'mark' });
    expect(numericMarks).toHaveLength(1);
    expect(screen.getByText(/300 người dùng từ năm 2030/)).toBeInTheDocument();
  });

  it('uses Unicode word boundaries, decimal comma support, 1500 boundary, and safe tech aliases', async () => {
    const aliasDraft: AiDraft = {
      ...DRAFT,
      output:
        'Hệ thống draws tốt với AWS, Reactive UI dùng ReactJS và NodeJS, triển khai k8s cùng dotnet trong 1,5 năm cho 1500 người dùng (vượt mốc 300 và 2030, tăng 30%).',
      warnings: [
        { kind: 'UNSUPPORTED_CLAIM', value: 'AWS' },
        { kind: 'UNSUPPORTED_CLAIM', value: 'React' },
        { kind: 'UNSUPPORTED_CLAIM', value: 'Node.js' },
        { kind: 'UNSUPPORTED_CLAIM', value: 'Kubernetes' },
        { kind: 'UNSUPPORTED_CLAIM', value: '.NET' },
        { kind: 'NUMERIC_CLAIM', value: '1.5' },
        { kind: 'NUMERIC_CLAIM', value: '1500' },
        { kind: 'NUMERIC_CLAIM', value: '30' },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/api/v1/cvs/1/ai-write') && init?.method === 'POST') {
          return Promise.resolve(jsonResponse(aliasDraft, 201));
        }
        return Promise.resolve(
          jsonResponse({ items: [], page: 1, size: 5, totalItems: 0, totalPages: 0 }),
        );
      }),
    );

    renderDialog();

    expect(await screen.findByText('AWS', { selector: 'mark' })).toBeInTheDocument();
    expect(screen.getByText('ReactJS', { selector: 'mark' })).toBeInTheDocument();
    expect(screen.getByText('NodeJS', { selector: 'mark' })).toBeInTheDocument();
    expect(screen.getByText('k8s', { selector: 'mark' })).toBeInTheDocument();
    expect(screen.getByText('dotnet', { selector: 'mark' })).toBeInTheDocument();
    expect(screen.getByText('1,5', { selector: 'mark' })).toBeInTheDocument();
    expect(screen.getByText('1500', { selector: 'mark' })).toBeInTheDocument();
    expect(screen.getAllByText('30', { selector: 'mark' })).toHaveLength(1);

    // Must not highlight substrings inside words like "draws" or "Reactive"
    expect(screen.getByText(/Hệ thống draws tốt với/)).toBeInTheDocument();
    expect(screen.getByText(/, Reactive UI dùng/)).toBeInTheDocument();
    expect(screen.getByText(/vượt mốc 300 và 2030, tăng/)).toBeInTheDocument();
  });

  it('accepts the draft through POST /ai-drafts/{id}/accept without restoring focus to trigger', async () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'AI viết giúp';
    document.body.appendChild(trigger);
    trigger.focus();

    const fetchMock = stubFetch();
    const onAccepted = vi.fn();
    const { unmount } = renderDialog(onAccepted, vi.fn(), trigger);

    fireEvent.click(await screen.findByRole('button', { name: /Dùng bản này/i }));

    await waitFor(() => expect(onAccepted).toHaveBeenCalledTimes(1));
    const acceptCall = fetchMock.mock.calls.find(([input]) =>
      String(input).endsWith('/api/v1/ai-drafts/7/accept'),
    );
    expect(acceptCall).toBeTruthy();
    expect(onAccepted.mock.calls[0]?.[0]).toMatchObject({ id: 7, status: 'ACCEPTED' });

    unmount();
    expect(trigger).not.toHaveFocus();
    trigger.remove();
  });

  it('discards the draft through POST /ai-drafts/{id}/discard and restores focus to trigger', async () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'AI viết giúp';
    document.body.appendChild(trigger);
    trigger.focus();

    const fetchMock = stubFetch();
    const onAccepted = vi.fn();
    let isOpen = true;
    const onClose = vi.fn(() => {
      isOpen = false;
    });
    const { rerender } = render(
      <AiDraftDialog
        cvId={1}
        section="SUMMARY"
        projectId={null}
        projectName={null}
        currentText={DRAFT.currentText}
        triggerElement={trigger}
        onClose={onClose}
        onAccepted={onAccepted}
      />,
    );

    fireEvent.click(await screen.findByRole('button', { name: /^Bỏ$/i }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    if (!isOpen) {
      rerender(<div />);
    }
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(onAccepted).not.toHaveBeenCalled();
    const discardCall = fetchMock.mock.calls.find(([input]) =>
      String(input).endsWith('/api/v1/ai-drafts/7/discard'),
    );
    expect(discardCall).toBeTruthy();
    trigger.remove();
  });

  it('aborts in-flight loading on Escape, close button, or backdrop click and restores focus', async () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'AI viết giúp';
    document.body.appendChild(trigger);
    trigger.focus();

    let capturedSignal: AbortSignal | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
        capturedSignal = init?.signal as AbortSignal | undefined;
        return new Promise<Response>(() => {});
      }),
    );

    const onClose = vi.fn();
    const { rerender } = render(
      <AiDraftDialog
        cvId={1}
        section="SUMMARY"
        projectId={null}
        projectName={null}
        currentText={DRAFT.currentText}
        triggerElement={trigger}
        onClose={onClose}
        onAccepted={vi.fn()}
      />,
    );

    const closeBtn = await screen.findByRole('button', { name: /Đóng hộp thoại AI/i });
    expect(closeBtn).not.toBeDisabled();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(capturedSignal?.aborted).toBe(true);

    rerender(<div />);
    await waitFor(() => expect(trigger).toHaveFocus());

    // Also verify close button (×) and backdrop click abort during loading
    let secondSignal: AbortSignal | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
        secondSignal = init?.signal as AbortSignal | undefined;
        return new Promise<Response>(() => {});
      }),
    );
    const onCloseBtn = vi.fn();
    rerender(
      <AiDraftDialog
        cvId={1}
        section="SUMMARY"
        projectId={null}
        projectName={null}
        currentText={DRAFT.currentText}
        triggerElement={trigger}
        onClose={onCloseBtn}
        onAccepted={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: /Đóng hộp thoại AI/i }));
    expect(onCloseBtn).toHaveBeenCalledTimes(1);
    expect(secondSignal?.aborted).toBe(true);

    let thirdSignal: AbortSignal | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
        thirdSignal = init?.signal as AbortSignal | undefined;
        return new Promise<Response>(() => {});
      }),
    );
    const onCloseBackdrop = vi.fn();
    rerender(
      <AiDraftDialog
        cvId={2}
        section="SUMMARY"
        projectId={null}
        projectName={null}
        currentText={DRAFT.currentText}
        triggerElement={trigger}
        onClose={onCloseBackdrop}
        onAccepted={vi.fn()}
      />,
    );
    const backdrop = (await screen.findByRole('dialog')).parentElement as HTMLElement;
    fireEvent.click(backdrop);
    expect(onCloseBackdrop).toHaveBeenCalledTimes(1);
    expect(thirdSignal?.aborted).toBe(true);

    rerender(<div />);
    trigger.remove();
  });

  it('disables close button, Escape, and backdrop dismissal while resolving', async () => {
    let resolveAccept: (res: Response) => void = () => {};
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/api/v1/cvs/1/ai-write') && init?.method === 'POST') {
          return Promise.resolve(jsonResponse(DRAFT, 201));
        }
        if (url.endsWith('/api/v1/ai-drafts/7/accept')) {
          return new Promise<Response>((resolve) => {
            resolveAccept = resolve;
          });
        }
        return Promise.resolve(
          jsonResponse({ items: [], page: 1, size: 5, totalItems: 0, totalPages: 0 }),
        );
      }),
    );

    const onClose = vi.fn();
    const onAccepted = vi.fn();
    renderDialog(onAccepted, onClose);

    fireEvent.click(await screen.findByRole('button', { name: /Dùng bản này/i }));
    const closeBtn = screen.getByRole('button', { name: /Đóng hộp thoại AI/i });
    expect(closeBtn).toBeDisabled();

    fireEvent.keyDown(document, { key: 'Escape' });
    const backdrop = screen.getByRole('dialog').parentElement as HTMLElement;
    fireEvent.click(backdrop);
    expect(onClose).not.toHaveBeenCalled();

    resolveAccept(jsonResponse({ ...DRAFT, status: 'ACCEPTED' }));
    await waitFor(() => expect(onAccepted).toHaveBeenCalledTimes(1));
  });

  it('guards against synchronous double-clicks on Viết lại and makes a second POST after completion', async () => {
    let writeCount = 0;
    let resolveSecond: (res: Response) => void = () => {};
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.endsWith('/api/v1/cvs/1/ai-write') && method === 'POST') {
        writeCount += 1;
        if (writeCount === 1) {
          return Promise.resolve(jsonResponse(DRAFT, 201));
        }
        return new Promise<Response>((resolve) => {
          resolveSecond = resolve;
        });
      }
      if (url.includes('/api/v1/cvs/1/ai-drafts')) {
        return Promise.resolve(
          jsonResponse({ items: [DRAFT], page: 1, size: 5, totalItems: 1, totalPages: 1 }),
        );
      }
      return Promise.resolve(jsonResponse({}, 404));
    });
    vi.stubGlobal('fetch', fetchMock);

    renderDialog();
    await screen.findByText('Kubernetes', { selector: 'mark' });

    const retryBtn = screen.getByRole('button', { name: /Viết lại/i });
    fireEvent.click(retryBtn);
    fireEvent.click(retryBtn);

    await waitFor(() => {
      const writeCalls = fetchMock.mock.calls.filter(
        ([input, init]) =>
          String(input).endsWith('/api/v1/cvs/1/ai-write') && init?.method === 'POST',
      );
      expect(writeCalls).toHaveLength(2);
    });

    resolveSecond(jsonResponse({ ...DRAFT, id: 8 }, 201));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Viết lại/i })).not.toBeDisabled(),
    );
    const writeCallsAfter = fetchMock.mock.calls.filter(
      ([input, init]) =>
        String(input).endsWith('/api/v1/cvs/1/ai-write') && init?.method === 'POST',
    );
    expect(writeCallsAfter).toHaveLength(2);
  });

  it('traps Tab and Shift+Tab focus inside the dialog', async () => {
    stubFetch();
    renderDialog();

    const dialog = await screen.findByRole('dialog');
    await screen.findByText('Kubernetes', { selector: 'mark' });
    const closeBtn = within(dialog).getByRole('button', { name: /Đóng hộp thoại AI/i });
    const retryBtn = within(dialog).getByRole('button', { name: /Viết lại/i });

    retryBtn.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(closeBtn).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(retryBtn).toHaveFocus();
  });

  it('does not re-trigger createAiDraft when parent re-renders with new callback props', async () => {
    const fetchMock = stubFetch();
    const { rerender } = render(
      <AiDraftDialog
        cvId={1}
        section="SUMMARY"
        projectId={null}
        projectName={null}
        currentText={DRAFT.currentText}
        triggerElement={null}
        onClose={vi.fn()}
        onAccepted={vi.fn()}
      />,
    );

    await screen.findByText('Kubernetes', { selector: 'mark' });
    const btn = document.createElement('button');
    rerender(
      <AiDraftDialog
        cvId={1}
        section="SUMMARY"
        projectId={null}
        projectName={null}
        currentText={DRAFT.currentText}
        triggerElement={btn}
        onClose={vi.fn()}
        onAccepted={vi.fn()}
      />,
    );

    const writeCalls = fetchMock.mock.calls.filter(
      ([input, init]) =>
        String(input).endsWith('/api/v1/cvs/1/ai-write') && init?.method === 'POST',
    );
    expect(writeCalls).toHaveLength(1);
  });

  it('offers the recent draft history with Direction A badges and formatDisplayDate', async () => {
    stubFetch();
    renderDialog();

    expect(await screen.findByText('Bản nháp AI gần đây')).toBeInTheDocument();
    expect(screen.getByText('Chờ chọn')).toHaveClass('rj-badge', 'rj-badge-info');
    expect(screen.getByText('Đã dùng')).toHaveClass('rj-badge', 'rj-badge-success');
    expect(screen.getByText('Đã bỏ')).toHaveClass('rj-badge', 'rj-badge-neutral');
    expect(screen.getByText(/07\/12\/2026/)).toBeInTheDocument();
  });

  it('shows the calm quota copy with "Lỗi:" prefix when the daily AI limit is exhausted (429 RATE_LIMITED)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          jsonResponse({ code: 'RATE_LIMITED', message: 'Bạn đã đạt hạn mức AI trong ngày.' }, 429),
        ),
      ),
    );
    renderDialog();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveClass('rj-alert', 'rj-alert-danger');
    expect(alert).toHaveTextContent(/Lỗi:/);
    expect(alert).toHaveTextContent(/Bạn đã đạt hạn mức AI trong ngày/);
  });

  it('shows the AI_DISABLED error banner with "Lỗi:" prefix on 409 AI_DISABLED', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(jsonResponse({ code: 'AI_DISABLED', message: 'AI disabled' }, 409)),
      ),
    );
    renderDialog();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveClass('rj-alert', 'rj-alert-danger');
    expect(alert).toHaveTextContent(/Lỗi:/);
    expect(alert).toHaveTextContent(/AI đang tạm tắt nên chưa viết được bản nháp/);
  });
});
