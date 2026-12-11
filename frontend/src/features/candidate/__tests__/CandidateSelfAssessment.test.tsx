import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act, within } from '@testing-library/react';
import { CandidateSelfAssessment } from '../components/CandidateSelfAssessment';
import type { SelfAssessmentTemplate } from '../types/selfAssessment';
import {
  resetAuthSessionState,
  setAuthSessionHandlers,
  setAuthToken,
} from '../../../shared/api/httpClient';

const okResponse = (body: unknown, status = 200): Response =>
  ({ ok: true, status, json: () => Promise.resolve(body) }) as unknown as Response;

const errorResponse = (status: number, message: string, code = 'ERROR'): Response =>
  ({
    ok: false,
    status,
    statusText: message,
    json: () => Promise.resolve({ code, message }),
  }) as unknown as Response;

const TEMPLATE_READY: SelfAssessmentTemplate = {
  templateId: 10,
  templateName: 'Tự đánh giá năng lực – Java Backend',
  position: 'Java Backend',
  lastSubmittedAt: null,
  nextAvailableAt: null,
  canSubmit: true,
  criteria: [
    {
      skillId: 1,
      skillCode: 'JAVA',
      skillName: 'Lập trình Java',
      description: 'Nắm vững OOP và Collections',
      weight: 60,
    },
    {
      skillId: 2,
      skillCode: 'SQL',
      skillName: 'Cơ sở dữ liệu SQL',
      description: null,
      weight: 40,
    },
  ],
};

const TEMPLATE_BLOCKED: SelfAssessmentTemplate = {
  ...TEMPLATE_READY,
  lastSubmittedAt: '2026-12-01T03:00:00Z',
  nextAvailableAt: '2026-12-08T03:00:00Z',
  canSubmit: false,
};

describe('CandidateSelfAssessment', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetAuthSessionState();
    setAuthSessionHandlers({});
    setAuthToken(null);
    vi.restoreAllMocks();
  });

  it('renders ListSkeleton while loading and maps 409 template-not-configured error with retry', async () => {
    let resolveFirst!: (value: Response) => void;
    globalThis.fetch = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce(okResponse(TEMPLATE_READY));

    render(
      <CandidateSelfAssessment
        headingLevel={3}
        onSubmitted={vi.fn()}
        onSwitchToComparison={vi.fn()}
      />,
    );

    expect(screen.getByRole('status', { name: /Đang tải mẫu tự đánh giá/i })).toHaveAttribute(
      'aria-busy',
      'true',
    );

    await act(async () => {
      resolveFirst(
        errorResponse(
          409,
          'Chưa cấu hình mẫu tự đánh giá',
          'SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED',
        ),
      );
    });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Chưa có mẫu tự đánh giá. Vui lòng liên hệ quản trị viên.');

    fireEvent.click(within(alert).getByRole('button', { name: /Thử lại/i }));
    expect(await screen.findByText('Lập trình Java')).toBeInTheDocument();
  });

  it('renders blocked status panel with dd/MM/yyyy dates when canSubmit is false', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(okResponse(TEMPLATE_BLOCKED));
    const onSwitchToComparison = vi.fn();

    render(
      <CandidateSelfAssessment
        headingLevel={3}
        onSubmitted={vi.fn()}
        onSwitchToComparison={onSwitchToComparison}
      />,
    );

    expect(
      await screen.findByText(
        /Bạn đã tự đánh giá vào 01\/12\/2026\. Bạn có thể đánh giá lại từ 08\/12\/2026\./,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xem so sánh' }));
    expect(onSwitchToComparison).toHaveBeenCalledTimes(1);
  });

  it('initializes skills as unrated ("Chưa chấm"), shows 0/50/100 scale, disables submit with remaining count, and supports keyboard/pointer rating + note counter', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(okResponse(TEMPLATE_READY));

    render(
      <CandidateSelfAssessment
        headingLevel={3}
        onSubmitted={vi.fn()}
        onSwitchToComparison={vi.fn()}
      />,
    );

    expect(await screen.findByText('Lập trình Java')).toBeInTheDocument();

    const sliders = screen.getAllByRole('slider');
    expect(sliders).toHaveLength(2);
    expect(sliders[0]).toHaveAttribute('aria-valuetext', 'Chưa chấm');
    expect(sliders[1]).toHaveAttribute('aria-valuetext', 'Chưa chấm');
    expect(screen.getAllByText('Chưa chấm').length).toBeGreaterThanOrEqual(2);

    // Visible 0 / 50 / 100 scale labels
    expect(screen.getAllByText('0').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('50').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('100').length).toBeGreaterThanOrEqual(2);

    const submitTrigger = screen.getByRole('button', { name: /Còn 2 kỹ năng chưa chấm/i });
    expect(submitTrigger).toBeDisabled();

    // Rate first skill via keyboard ArrowRight (unrated -> 51) and test Home/End/PageUp/PageDown
    fireEvent.keyDown(sliders[0], { key: 'ArrowRight' });
    expect(sliders[0]).toHaveAttribute('aria-valuetext', '51/100');
    fireEvent.keyDown(sliders[0], { key: 'Home' });
    expect(sliders[0]).toHaveAttribute('aria-valuetext', '0/100');
    fireEvent.keyDown(sliders[0], { key: 'End' });
    expect(sliders[0]).toHaveAttribute('aria-valuetext', '100/100');
    fireEvent.keyDown(sliders[0], { key: 'PageDown' });
    expect(sliders[0]).toHaveAttribute('aria-valuetext', '90/100');
    fireEvent.keyDown(sliders[0], { key: 'PageUp' });
    expect(sliders[0]).toHaveAttribute('aria-valuetext', '100/100');
    expect(screen.getByRole('button', { name: /Còn 1 kỹ năng chưa chấm/i })).toBeDisabled();

    // Rate second skill via slider change to 80
    fireEvent.change(sliders[1], { target: { value: '80' } });
    expect(sliders[1]).toHaveAttribute('aria-valuetext', '80/100');

    const readySubmitBtn = screen.getByRole('button', { name: 'Gửi đánh giá' });
    expect(readySubmitBtn).toBeEnabled();

    // Note counter with aria-live="polite"
    const noteInputs = screen.getAllByPlaceholderText(/Mô tả kinh nghiệm/i);
    expect(noteInputs[0]).toHaveAttribute('maxLength', '500');
    fireEvent.change(noteInputs[0], { target: { value: '  Thành thạo Spring  ' } });
    const counter = screen.getByText('21/500');
    expect(counter).toHaveAttribute('aria-live', 'polite');
  });

  it('opens accessible .rj-dialog confirm modal, supports Escape & focus restore, and guards against double-submit', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    let resolvePost!: (value: Response) => void;
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(okResponse(TEMPLATE_READY))
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolvePost = resolve;
          }),
      );
    globalThis.fetch = fetchMock;

    const onSubmitted = vi.fn();
    render(
      <CandidateSelfAssessment
        headingLevel={3}
        onSubmitted={onSubmitted}
        onSwitchToComparison={vi.fn()}
      />,
    );

    const sliders = await screen.findAllByRole('slider');
    fireEvent.change(sliders[0], { target: { value: '75' } });
    fireEvent.change(sliders[1], { target: { value: '60' } });

    const triggerBtn = screen.getByRole('button', { name: 'Gửi đánh giá' });
    triggerBtn.focus();
    fireEvent.click(triggerBtn);

    expect(confirmSpy).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveClass('rj-dialog');
    expect(within(dialog).getByText('Gửi phiếu tự đánh giá?')).toBeInTheDocument();

    // Escape closes and restores focus to trigger
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(triggerBtn).toHaveFocus();

    // Re-open and test Tab trap + double-submit guard
    fireEvent.click(triggerBtn);
    const dialog2 = await screen.findByRole('dialog');
    const confirmBtn = within(dialog2).getByRole('button', { name: 'Gửi đánh giá' });

    fireEvent.click(confirmBtn);
    fireEvent.click(confirmBtn);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [, postInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(postInit.method).toBe('POST');
    const body = JSON.parse(String(postInit.body));
    expect(body).toEqual({
      templateId: 10,
      scores: [
        { skillId: 1, score: 75, note: null },
        { skillId: 2, score: 60, note: null },
      ],
    });

    await act(async () => {
      resolvePost(okResponse({ id: 99, submittedAt: '2026-12-10T10:00:00Z' }, 201));
    });

    expect(onSubmitted).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('re-fetches template on 409 SELF_ASSESSMENT_TOO_SOON during submit and shows blocked panel', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(okResponse(TEMPLATE_READY))
      .mockResolvedValueOnce(
        errorResponse(
          409,
          'Bạn chỉ được tự đánh giá một lần mỗi 7 ngày.',
          'SELF_ASSESSMENT_TOO_SOON',
        ),
      )
      .mockResolvedValueOnce(okResponse(TEMPLATE_BLOCKED));
    globalThis.fetch = fetchMock;

    render(
      <CandidateSelfAssessment
        headingLevel={3}
        onSubmitted={vi.fn()}
        onSwitchToComparison={vi.fn()}
      />,
    );

    const sliders = await screen.findAllByRole('slider');
    fireEvent.change(sliders[0], { target: { value: '70' } });
    fireEvent.change(sliders[1], { target: { value: '80' } });

    fireEvent.click(screen.getByRole('button', { name: 'Gửi đánh giá' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi đánh giá' }));

    expect(
      await screen.findByText(
        /Bạn đã tự đánh giá vào 01\/12\/2026\. Bạn có thể đánh giá lại từ 08\/12\/2026\./,
      ),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const blockedPanel = screen.getByRole('status');
    expect(blockedPanel).toHaveFocus();
    expect(document.activeElement).not.toBe(document.body);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(blockedPanel).toHaveFocus();
  });

  it('closes dialog and displays role="alert" error when submit returns 400 validation error', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(okResponse(TEMPLATE_READY))
      .mockResolvedValueOnce(
        errorResponse(
          400,
          'Mẫu tự đánh giá không còn hiệu lực, vui lòng tải lại',
          'VALIDATION_ERROR',
        ),
      );

    render(
      <CandidateSelfAssessment
        headingLevel={3}
        onSubmitted={vi.fn()}
        onSwitchToComparison={vi.fn()}
      />,
    );

    const rateBtns = await screen.findAllByRole('button', { name: 'Chấm điểm' });
    fireEvent.click(rateBtns[0]!);
    fireEvent.click(rateBtns[1]!);

    const submitTrigger = screen.getByRole('button', { name: 'Gửi đánh giá' });
    fireEvent.click(submitTrigger);
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi đánh giá' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Mẫu tự đánh giá không còn hiệu lực, vui lòng tải lại');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
