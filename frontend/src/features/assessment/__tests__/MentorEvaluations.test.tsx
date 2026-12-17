import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../../identity/context/AuthContext';
import { AppRoutes } from '../../../App';
import { MentorEvaluationWorkspace } from '../components/MentorEvaluationWorkspace';
import { resetScrollLockForTests } from '../../../shared/utils/scrollLock';
import { resetMotionRegistry } from '../../../shared/utils/motion';
import { preloadRouteForPath } from '../../../shared/utils/routeLazy';
import type { UserDto } from '../../identity/types';
import type { EvaluationTemplate, MentorEvaluationTask } from '../types';
import {
  formatEvaluationTaskContext,
  formatMissingCriteriaMessage,
} from '../utils/evaluationFormatters';
import { MentorEvaluationRow } from '../components/MentorEvaluationRow';
import mentorEvaluationsCss from '../styles/mentorEvaluations.css?raw';

const mentorUser: UserDto = {
  id: 8,
  email: 'mentor1@rikkeijobs.test',
  fullName: 'Mentor One',
  role: 'MENTOR',
  companyId: null,
  status: 'ACTIVE',
  mustChangePassword: false,
};

const sampleTemplate: EvaluationTemplate = {
  id: 1,
  name: 'Mẫu thực tập Java',
  position: 'Java Backend',
  context: 'INTERNSHIP',
  active: true,
  criteria: [
    { id: 101, skillId: 1, description: 'Java Core', weight: 60 },
    { id: 102, skillId: 2, description: 'Spring Boot', weight: 40 },
  ],
};

const internshipTasks: MentorEvaluationTask[] = [
  {
    userId: 1,
    fullName: 'Nguyễn Văn A',
    email: 'a@rikkei.vn',
    evaluationId: null,
    status: 'NOT_STARTED',
    batchId: 'IOC-JB-2026-09',
    batchName: 'Đợt Java 09/2026',
    interviewRoundId: null,
    roundNo: null,
    roundName: null,
    deadline: '2026-09-30',
  },
  {
    userId: 2,
    fullName: 'Trần Thị B',
    email: 'b@rikkei.vn',
    evaluationId: 10,
    status: 'DRAFT',
    batchId: 'IOC-JB-2026-10',
    batchName: 'Đợt Java 10/2026',
    interviewRoundId: null,
    roundNo: null,
    roundName: null,
    deadline: null,
  },
  {
    userId: 3,
    fullName: 'Lê Văn C',
    email: 'c@rikkei.vn',
    evaluationId: 11,
    status: 'SUBMITTED',
    batchId: 'IOC-JB-2026-10',
    batchName: 'Đợt Java 10/2026',
    interviewRoundId: null,
    roundNo: null,
    roundName: null,
    deadline: '2026-10-15',
  },
];

const interviewTasks: MentorEvaluationTask[] = [
  {
    userId: 4,
    fullName: 'Phạm Minh D',
    email: 'd@rikkei.vn',
    evaluationId: 12,
    status: 'DRAFT',
    batchId: null,
    batchName: null,
    interviewRoundId: 21,
    roundNo: 1,
    roundName: 'Phỏng vấn kỹ thuật Java',
    deadline: '2026-11-20T09:30:00+07:00',
  },
];

const sampleCandidateSummary = {
  userId: 2,
  skills: [
    {
      skillId: 1,
      skillCode: 'JAVA',
      skillName: 'Lập trình Java',
      verifiedScore: 82,
      selfScore: 75,
      level: 'ADVANCED',
    },
  ],
  internshipTasks: [
    {
      id: 501,
      title: 'Xây dựng REST API quản lý ứng viên',
      acceptedScore: 88,
      acceptedAt: '2026-09-12T10:00:00Z',
    },
  ],
};

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    json: () => Promise.resolve(body),
  } as unknown as Response;
}

describe('DG-04 Mentor Evaluation List & Workspace', () => {
  const originalFetch = globalThis.fetch;

  beforeAll(async () => {
    await Promise.all([
      preloadRouteForPath('/mentor'),
      preloadRouteForPath('/mentor/evaluations'),
      preloadRouteForPath('/mentor/evaluations/new'),
    ]);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    resetScrollLockForTests();
    resetMotionRegistry();
    document.documentElement.removeAttribute('data-scroll-locked');
  });

  afterEach(() => {
    vi.useRealTimers();
    globalThis.fetch = originalFetch;
    resetScrollLockForTests();
    document.documentElement.removeAttribute('data-scroll-locked');
    window.history.pushState(null, '', '/');
  });

  it('renders loading, error + retry, and 5-column data states with remaining count and action aria-labels', async () => {
    let failFirst = true;
    let resolveInitialFetch!: (res: Response) => void;

    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks')) {
        if (failFirst) {
          failFirst = false;
          return new Promise<Response>((resolve) => {
            resolveInitialFetch = resolve;
          });
        }
        return Promise.resolve(
          jsonResponse({
            context: 'INTERNSHIP',
            batchId: null,
            total: internshipTasks.length,
            remainingCount: 2,
            items: internshipTasks,
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MemoryRouter initialEntries={['/mentor/evaluations']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    // Loading state first (held open deterministically via deferred promise)
    expect(
      await screen.findByRole('status', { name: /Đang tải danh sách đánh giá/i }),
    ).toBeInTheDocument();

    resolveInitialFetch(jsonResponse({ code: 'INTERNAL_ERROR', message: 'Lỗi máy chủ' }, 500));

    // Error state with Retry button
    const retryBtn = await screen.findByRole('button', { name: /Thử lại/i });
    expect(screen.getByText(/Lỗi máy chủ/i)).toBeInTheDocument();
    fireEvent.click(retryBtn);

    // Data state: 5 columns + remaining count + deadline + badges
    expect(await screen.findByText('Nguyễn Văn A')).toBeInTheDocument();
    expect(screen.getByTestId('remaining-evaluations-count')).toHaveTextContent('2');
    expect(screen.getByText('30/09/2026')).toBeInTheDocument();
    expect(screen.getByText('Chưa có hạn')).toBeInTheDocument();
    expect(screen.getByText('Chưa làm')).toBeInTheDocument();
    expect(screen.getByText('Nháp')).toBeInTheDocument();
    expect(screen.getByText('Đã gửi')).toBeInTheDocument();

    // Row actions carry candidate & batch context in aria-label
    expect(
      screen.getByRole('button', {
        name: /Tạo phiếu đánh giá cho Nguyễn Văn A — Đợt Java 09\/2026/i,
      }),
    ).toBeInTheDocument();
  });

  it('filters internship tasks by batch and switches to interview tab via ArrowRight keyboard navigation', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks')) {
        if (urlStr.includes('context=INTERVIEW')) {
          return Promise.resolve(
            jsonResponse({
              context: 'INTERVIEW',
              batchId: null,
              total: interviewTasks.length,
              remainingCount: 1,
              items: interviewTasks,
            }),
          );
        }
        if (urlStr.includes('batchId=IOC-JB-2026-09')) {
          const filtered = internshipTasks.filter((t) => t.batchId === 'IOC-JB-2026-09');
          return Promise.resolve(
            jsonResponse({
              context: 'INTERNSHIP',
              batchId: 'IOC-JB-2026-09',
              total: filtered.length,
              remainingCount: 1,
              items: filtered,
            }),
          );
        }
        return Promise.resolve(
          jsonResponse({
            context: 'INTERNSHIP',
            batchId: null,
            total: internshipTasks.length,
            remainingCount: 2,
            items: internshipTasks,
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MemoryRouter initialEntries={['/mentor/evaluations']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText('Nguyễn Văn A')).toBeInTheDocument();

    // Batch filter Select has label and filters list
    const batchCombo = screen.getByRole('combobox', { name: /Đợt thực tập/i });
    fireEvent.click(batchCombo);
    const batchOption = await screen.findByRole('option', { name: 'Đợt Java 09/2026' });
    fireEvent.click(batchOption);

    await waitFor(() => {
      expect(screen.getByText('Nguyễn Văn A')).toBeInTheDocument();
      expect(screen.queryByText('Trần Thị B')).not.toBeInTheDocument();
      expect(screen.getByTestId('remaining-evaluations-count')).toHaveTextContent('1');
    });

    // Keyboard tab navigation (ArrowRight -> INTERVIEW tab + tabpanel linkage)
    const internshipTab = screen.getByRole('tab', { name: 'Thực tập' });
    const interviewTab = screen.getByRole('tab', { name: 'Phỏng vấn' });
    expect(internshipTab).toHaveAttribute('aria-controls', 'me-tabpanel');
    internshipTab.focus();
    fireEvent.keyDown(internshipTab, { key: 'ArrowRight' });

    await waitFor(() => {
      expect(interviewTab).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', interviewTab.id);
    });
    expect(await screen.findByText('Vòng 1: Phỏng vấn kỹ thuật Java')).toBeInTheDocument();
    expect(screen.getByText('20/11/2026 09:30')).toBeInTheDocument();
  });

  it('K18: autosaves every 30s on fake timers during continuous typing without resetting interval', async () => {
    vi.useFakeTimers();
    const putBodies: Array<{ overallComment: string | null }> = [];

    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(jsonResponse(sampleCandidateSummary));
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(jsonResponse([sampleTemplate]));
      }
      if (urlStr.includes('/api/v1/evaluations/10') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(
          jsonResponse({
            id: 10,
            templateId: 1,
            userId: 2,
            mentorId: 8,
            context: 'INTERNSHIP',
            batchId: 'IOC-JB-2026-10',
            interviewRoundId: null,
            status: 'DRAFT',
            overallComment: '',
            submittedAt: null,
            scores: [
              { id: 1, criterionId: 101, score: 70, comment: '' },
              { id: 2, criterionId: 102, score: 80, comment: '' },
            ],
          }),
        );
      }
      if (urlStr.includes('/api/v1/evaluations/10') && init?.method === 'PUT') {
        putBodies.push(JSON.parse(String(init.body)) as { overallComment: string | null });
        return Promise.resolve(jsonResponse(null, 204));
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MentorEvaluationWorkspace
          task={internshipTasks[1]}
          context="INTERNSHIP"
          mode="EDIT"
          onClose={vi.fn()}
          onSubmitted={vi.fn()}
        />
      </AuthProvider>,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    const overallInput = screen.getByLabelText('Nhận xét chung');

    for (let i = 1; i <= 14; i += 1) {
      await act(async () => {
        fireEvent.change(overallInput, { target: { value: `Gõ liên tục lần ${i}` } });
        vi.advanceTimersByTime(5_000);
        await Promise.resolve();
      });
    }

    expect(putBodies.length).toBeGreaterThanOrEqual(2);

    // Advance remaining 20s to t=90s without typing so the final edit flushes cleanly
    await act(async () => {
      vi.advanceTimersByTime(20_000);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(putBodies).toHaveLength(3);
    expect(putBodies[2]?.overallComment).toBe('Gõ liên tục lần 14');
    expect(screen.getByText(/Đã lưu lúc/i)).toBeInTheDocument();
  });

  it('K19: serializes versioned saves, prevents lost updates, retries failed save, and awaits in-flight save on submit', async () => {
    let resolveFirstPut!: (res: Response) => void;
    let failSecondPut = true;
    const putBodies: Array<{ overallComment: string | null }> = [];
    const callOrder: string[] = [];

    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(jsonResponse(sampleCandidateSummary));
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(jsonResponse([sampleTemplate]));
      }
      if (urlStr.includes('/api/v1/evaluations/10') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(
          jsonResponse({
            id: 10,
            templateId: 1,
            userId: 2,
            mentorId: 8,
            context: 'INTERNSHIP',
            batchId: 'IOC-JB-2026-10',
            interviewRoundId: null,
            status: 'DRAFT',
            overallComment: '',
            submittedAt: null,
            scores: [
              { id: 1, criterionId: 101, score: 70, comment: '' },
              { id: 2, criterionId: 102, score: 80, comment: '' },
            ],
          }),
        );
      }
      if (urlStr.includes('/api/v1/evaluations/10/submit') && init?.method === 'POST') {
        callOrder.push('SUBMIT');
        return Promise.resolve(jsonResponse(null, 204));
      }
      if (urlStr.includes('/api/v1/evaluations/10') && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body)) as { overallComment: string | null };
        putBodies.push(body);
        callOrder.push(`PUT:${body.overallComment}`);
        if (putBodies.length === 1) {
          return new Promise<Response>((resolve) => {
            resolveFirstPut = resolve;
          });
        }
        if (putBodies.length === 2 && failSecondPut) {
          failSecondPut = false;
          return Promise.resolve(jsonResponse({ message: 'Mất kết nối tạm thời' }, 500));
        }
        return Promise.resolve(jsonResponse(null, 204));
      }
      return Promise.resolve(jsonResponse({}));
    });

    const onSubmitted = vi.fn();

    render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MentorEvaluationWorkspace
          task={internshipTasks[1]}
          context="INTERNSHIP"
          mode="EDIT"
          onClose={vi.fn()}
          onSubmitted={onSubmitted}
        />
      </AuthProvider>,
    );

    const overallInput = await screen.findByLabelText('Nhận xét chung');

    // Start PUT #1 on blur
    fireEvent.change(overallInput, { target: { value: 'Bản nháp 1' } });
    fireEvent.blur(overallInput);

    await waitFor(() => {
      expect(putBodies).toHaveLength(1);
    });

    // Type more while PUT #1 is still in flight
    fireEvent.change(overallInput, { target: { value: 'Bản nháp 2' } });

    // Resolve PUT #1 -> loop automatically starts PUT #2 (which fails), so dirty must remain true
    await act(async () => {
      resolveFirstPut(jsonResponse(null, 204));
      await Promise.resolve();
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Lưu nháp thất bại/i);
    });
    expect(screen.getByRole('button', { name: 'Lưu nháp' })).not.toBeDisabled();

    // Retry manually -> PUT #3 succeeds with 'Bản nháp 2'
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    await waitFor(() => {
      expect(screen.getByText(/Đã lưu lúc/i)).toBeInTheDocument();
    });
    expect(putBodies.some((b) => b.overallComment === 'Bản nháp 2')).toBe(true);

    // Edit again and submit while a new save is in flight
    fireEvent.change(overallInput, { target: { value: 'Bản cuối cùng' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi phiếu' }));
    const confirmBtn = await screen.findByRole('button', { name: 'Xác nhận gửi' });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(onSubmitted).toHaveBeenCalledTimes(1);
    });
    const lastPutIndex = callOrder.lastIndexOf('PUT:Bản cuối cùng');
    const submitIndex = callOrder.indexOf('SUBMIT');
    expect(lastPutIndex).toBeGreaterThan(-1);
    expect(submitIndex).toBeGreaterThan(lastPutIndex);
  });

  it('K20: guards close, sidebar links, header brand, logout, popstate, and beforeunload only when dirty', async () => {
    window.history.pushState({ idx: 1 }, '', '/mentor/evaluations/10');

    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(jsonResponse(sampleCandidateSummary));
      }
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks')) {
        return Promise.resolve(
          jsonResponse({
            context: 'INTERNSHIP',
            batchId: null,
            total: internshipTasks.length,
            remainingCount: 2,
            items: internshipTasks,
          }),
        );
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(jsonResponse([sampleTemplate]));
      }
      if (urlStr.includes('/api/v1/evaluations/10') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(
          jsonResponse({
            id: 10,
            templateId: 1,
            userId: 2,
            mentorId: 8,
            context: 'INTERNSHIP',
            batchId: 'IOC-JB-2026-10',
            interviewRoundId: null,
            status: 'DRAFT',
            overallComment: '',
            submittedAt: null,
            scores: [
              { id: 1, criterionId: 101, score: 70, comment: '' },
              { id: 2, criterionId: 102, score: 80, comment: '' },
            ],
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>,
    );

    const overallInput = await screen.findByLabelText('Nhận xét chung');

    // Clean state: beforeunload does not preventDefault
    const cleanUnloadEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(cleanUnloadEvent);
    expect(cleanUnloadEvent.defaultPrevented).toBe(false);

    // Make form dirty
    fireEvent.change(overallInput, { target: { value: 'Chỉnh sửa chưa lưu' } });

    // Dirty state: beforeunload calls preventDefault
    const dirtyUnloadEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirtyUnloadEvent);
    expect(dirtyUnloadEvent.defaultPrevented).toBe(true);

    // 1. Sidebar link while dirty -> shows modal -> "Ở lại" cancels
    fireEvent.click(screen.getByRole('link', { name: 'Trang chủ' }));
    const stayBtn = await screen.findByRole('button', { name: 'Ở lại' });
    expect(stayBtn).toHaveFocus();
    fireEvent.click(stayBtn);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Nhận xét chung')).toHaveValue('Chỉnh sửa chưa lưu');

    // 2. Back button ("Quay lại danh sách") -> shows modal -> Escape cancels
    fireEvent.click(screen.getByRole('button', { name: /Quay lại danh sách/i }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    // 3. Logout button while dirty -> shows modal -> "Ở lại" stays authenticated
    fireEvent.click(screen.getByRole('button', { name: /Đăng xuất/i }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ở lại' }));
    expect(screen.getByLabelText('Nhận xét chung')).toBeInTheDocument();

    // 4. Browser popstate (Back/Forward) while dirty -> blocks and opens modal
    act(() => {
      window.history.pushState({ idx: 0 }, '', '/mentor/evaluations');
      window.dispatchEvent(new PopStateEvent('popstate', { state: { idx: 0 } }));
    });
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/mentor/evaluations/10');

    // Confirm "Rời trang" -> navigates cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Rời trang' }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/mentor/evaluations');
    });
  });

  it('K21, K22, K14, K16: creates evaluation, supports 0 vs Chưa chấm, focuses missing criterion, portals confirm modal, handles inactive template & candidate summary', async () => {
    const submitCalls: string[] = [];

    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(jsonResponse(sampleCandidateSummary));
      }
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks')) {
        return Promise.resolve(
          jsonResponse({
            context: 'INTERNSHIP',
            batchId: null,
            total: internshipTasks.length,
            remainingCount: 2,
            items: internshipTasks,
          }),
        );
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(jsonResponse([sampleTemplate]));
      }
      if (urlStr.endsWith('/api/v1/evaluations') && init?.method === 'POST') {
        return Promise.resolve(
          jsonResponse({
            id: 99,
            templateId: 1,
            userId: 1,
            mentorId: 8,
            context: 'INTERNSHIP',
            batchId: 'IOC-JB-2026-09',
            interviewRoundId: null,
            status: 'DRAFT',
            overallComment: null,
            submittedAt: null,
            scores: [],
          }),
        );
      }
      if (urlStr.includes('/api/v1/evaluations/99') && init?.method === 'PUT') {
        return Promise.resolve(jsonResponse(null, 204));
      }
      if (urlStr.includes('/api/v1/evaluations/99/submit') && init?.method === 'POST') {
        submitCalls.push(urlStr);
        return Promise.resolve(jsonResponse(null, 204));
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MemoryRouter
          initialEntries={[
            '/mentor/evaluations/new?context=INTERNSHIP&userId=1&batchId=IOC-JB-2026-09',
          ]}
        >
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    // Candidate summary (K14 + K26)
    expect(await screen.findByText('Lập trình Java')).toBeInTheDocument();
    expect(screen.getByText('Tốt')).toBeInTheDocument();
    expect(screen.getByText('Xây dựng REST API quản lý ứng viên')).toBeInTheDocument();

    // Select template via labeled Select and create
    const templateCombo = screen.getByRole('combobox', { name: /Mẫu đánh giá/i });
    fireEvent.click(templateCombo);
    fireEvent.click(await screen.findByRole('option', { name: 'Mẫu thực tập Java' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tạo phiếu' }));

    await screen.findByText('Java Core');

    // Both criteria start as "Chưa chấm"
    const javaSlider = screen.getByRole('slider', { name: /Thanh trượt điểm Java Core/i });
    expect(javaSlider).toHaveAttribute('aria-valuetext', 'Chưa chấm');

    // Score 0 via Home key on slider updates to 0 / 100
    fireEvent.keyDown(javaSlider, { key: 'Home' });
    expect(javaSlider).toHaveAttribute('aria-valuetext', '0 trên 100');
    expect(screen.getByText('0 / 100')).toBeInTheDocument();

    // Try submitting while Spring Boot is still unscored -> lists missing criterion & focuses its input
    fireEvent.click(screen.getByRole('button', { name: 'Gửi phiếu' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Spring Boot/);
    const springNumberInput = screen.getByRole('spinbutton', { name: /Điểm Spring Boot/i });
    expect(springNumberInput).toHaveFocus();
    expect(submitCalls).toHaveLength(0);

    // Enter 0 in Spring Boot number input -> submit opens portaled confirmation modal
    fireEvent.change(springNumberInput, { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi phiếu' }));

    const confirmDialog = await screen.findByRole('alertdialog');
    expect(within(confirmDialog).getByText('Xác nhận gửi phiếu?')).toBeInTheDocument();
    expect(within(confirmDialog).getByText('Gửi xong không sửa được.')).toBeInTheDocument();
    expect(document.documentElement.getAttribute('data-scroll-locked')).toBe('true');

    // Confirm modal is portaled directly under document.body (outside <main>)
    const main = screen.getByRole('main');
    expect(main.contains(confirmDialog)).toBe(false);
    expect(document.body.contains(confirmDialog)).toBe(true);

    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Xác nhận gửi' }));
    await waitFor(() => {
      expect(submitCalls).toHaveLength(1);
    });
  });

  it('K16 & A3: opens evaluation with deactivated template and renders SUBMITTED form strictly read-only', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(jsonResponse({ userId: 3, skills: [], internshipTasks: [] }));
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        // Inactive template is NOT returned in active templates list
        return Promise.resolve(jsonResponse([]));
      }
      if (urlStr.includes('/api/v1/evaluations/11') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(
          jsonResponse({
            id: 11,
            templateId: 77,
            templateName: 'Mẫu cũ đã ngừng sử dụng',
            templatePosition: 'QA',
            templateActive: false,
            templateCriteria: [
              {
                criterionId: 201,
                skillId: 11,
                skillCode: 'TESTING',
                skillName: 'Kiểm thử',
                description: 'Viết test case',
                weight: 100,
              },
            ],
            userId: 3,
            mentorId: 8,
            context: 'INTERNSHIP',
            batchId: 'IOC-JB-2026-10',
            interviewRoundId: null,
            status: 'SUBMITTED',
            overallComment: 'Hoàn thành tốt',
            submittedAt: '2026-10-16T08:00:00Z',
            scores: [{ id: 50, criterionId: 201, score: 90, comment: 'Rõ ràng' }],
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MentorEvaluationWorkspace
          task={internshipTasks[2]}
          context="INTERNSHIP"
          mode="VIEW"
          onClose={vi.fn()}
          onSubmitted={vi.fn()}
        />
      </AuthProvider>,
    );

    expect(await screen.findByText('Mẫu cũ đã ngừng sử dụng')).toBeInTheDocument();
    expect(screen.getByText('Viết test case')).toBeInTheDocument();
    expect(screen.getByText('90 / 100')).toBeInTheDocument();
    expect(
      screen.getByText(/Chưa có dữ liệu kỹ năng hoặc hạng mục thực tập cho ứng viên này/i),
    ).toBeInTheDocument();

    expect(screen.getByRole('slider', { name: /Thanh trượt điểm Viết test case/i })).toBeDisabled();
    expect(screen.getByLabelText('Nhận xét chung')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Lưu nháp' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gửi phiếu' })).not.toBeInTheDocument();
  });

  it('K27, A2, K14, K11: preserves tab/batch filter across form open/close, reloads /:id directly, retries summary error, and locks on 409 conflict', async () => {
    let failSummary = true;
    let returnConflictOnSubmit = true;

    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        if (failSummary) {
          failSummary = false;
          return Promise.resolve(jsonResponse({ message: 'Tạm thời gián đoạn' }, 503));
        }
        return Promise.resolve(jsonResponse(sampleCandidateSummary));
      }
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks')) {
        return Promise.resolve(
          jsonResponse({
            context: 'INTERVIEW',
            batchId: null,
            total: interviewTasks.length,
            remainingCount: 1,
            items: interviewTasks,
          }),
        );
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(
          jsonResponse([
            {
              ...sampleTemplate,
              id: 2,
              context: 'INTERVIEW',
            },
          ]),
        );
      }
      if (urlStr.includes('/api/v1/evaluations/12/submit') && init?.method === 'POST') {
        if (returnConflictOnSubmit) {
          returnConflictOnSubmit = false;
          return Promise.resolve(
            jsonResponse({ code: 'CONFLICT', message: 'Đã gửi trước đó' }, 409),
          );
        }
        return Promise.resolve(jsonResponse(null, 204));
      }
      if (urlStr.includes('/api/v1/evaluations/12') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(
          jsonResponse({
            id: 12,
            templateId: 2,
            userId: 4,
            mentorId: 8,
            context: 'INTERVIEW',
            batchId: null,
            interviewRoundId: 21,
            status: 'DRAFT',
            overallComment: 'Nháp phỏng vấn đã lưu',
            submittedAt: null,
            scores: [
              { id: 1, criterionId: 101, score: 85, comment: '' },
              { id: 2, criterionId: 102, score: 90, comment: '' },
            ],
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MemoryRouter initialEntries={['/mentor/evaluations?context=INTERVIEW']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    const editBtn = await screen.findByRole('button', {
      name: /Chỉnh sửa phiếu đánh giá cho Phạm Minh D — Vòng 1: Phỏng vấn kỹ thuật Java/i,
    });
    fireEvent.click(editBtn);

    // Summary error state with retry button recovers cleanly
    const summaryRetry = await screen.findByRole('button', { name: 'Thử lại' });
    fireEvent.click(summaryRetry);
    expect(await screen.findByText('Lập trình Java')).toBeInTheDocument();

    // Test Escape & focus restoration on Submit confirmation modal
    const submitBtn = screen.getByRole('button', { name: 'Gửi phiếu' });
    submitBtn.focus();
    fireEvent.click(submitBtn);
    const confirmDialog = await screen.findByRole('alertdialog');
    expect(within(confirmDialog).getByRole('button', { name: 'Quay lại' })).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(submitBtn).toHaveFocus();

    // 409 CONFLICT on submit locks workspace to read-only with Vietnamese message
    fireEvent.click(submitBtn);
    const confirmSubmitBtn = await screen.findByRole('button', { name: 'Xác nhận gửi' });
    fireEvent.click(confirmSubmitBtn);

    expect(
      await screen.findByText('Phiếu đánh giá đã được gửi trước đó và không thể chỉnh sửa.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Nhận xét chung')).toBeDisabled();

    // Closing returns to INTERVIEW tab preserved in URL
    fireEvent.click(screen.getByRole('button', { name: /Quay lại danh sách/i }));
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Phỏng vấn' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
    });
  });

  it('K23, K21: renders empty list state and allows scoring 0 directly by clicking slider when unscored', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(jsonResponse({ userId: 1, skills: [], internshipTasks: [] }));
      }
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks')) {
        return Promise.resolve(
          jsonResponse({
            context: 'INTERNSHIP',
            batchId: null,
            total: 0,
            remainingCount: 0,
            items: [],
          }),
        );
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(jsonResponse([sampleTemplate]));
      }
      if (urlStr.includes('/api/v1/evaluations/10')) {
        return Promise.resolve(
          jsonResponse({
            id: 10,
            templateId: 1,
            userId: 1,
            mentorId: 8,
            context: 'INTERNSHIP',
            batchId: 'IOC-JB-2026-09',
            interviewRoundId: null,
            status: 'DRAFT',
            overallComment: '',
            submittedAt: null,
            scores: [],
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    const { unmount } = render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MemoryRouter initialEntries={['/mentor/evaluations']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText('Không có ứng viên cần đánh giá')).toBeInTheDocument();
    expect(screen.getByTestId('remaining-evaluations-count')).toHaveTextContent('0');
    unmount();

    // Direct pointer/click on slider at 0 sets 0 / 100
    render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MentorEvaluationWorkspace
          task={internshipTasks[1]}
          context="INTERNSHIP"
          mode="EDIT"
          onClose={vi.fn()}
          onSubmitted={vi.fn()}
        />
      </AuthProvider>,
    );

    const slider = await screen.findByRole('slider', { name: /Thanh trượt điểm Java Core/i });
    expect(slider).toHaveAttribute('aria-valuetext', 'Chưa chấm');
    fireEvent.click(slider);
    expect(slider).toHaveAttribute('aria-valuetext', '0 trên 100');
    expect(screen.getByText('0 / 100')).toBeInTheDocument();
  });

  it('A2 regression (PROBE-1): reloads latest saved draft from server after creating on /new and reloading /:id', async () => {
    window.history.pushState(
      null,
      '',
      '/mentor/evaluations/new?context=INTERNSHIP&userId=1&batchId=IOC-JB-2026-09',
    );

    let getEvalCount = 0;
    let savedOverallComment: string | null = null;
    let savedScores: Array<{
      id: number;
      criterionId: number;
      score: number | null;
      comment: string | null;
    }> = [];

    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(jsonResponse(sampleCandidateSummary));
      }
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks')) {
        return Promise.resolve(
          jsonResponse({
            context: 'INTERNSHIP',
            batchId: null,
            total: internshipTasks.length,
            remainingCount: 2,
            items: internshipTasks,
          }),
        );
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(jsonResponse([sampleTemplate]));
      }
      if (urlStr.endsWith('/api/v1/evaluations') && init?.method === 'POST') {
        return Promise.resolve(
          jsonResponse(
            {
              id: 99,
              templateId: 1,
              userId: 1,
              mentorId: 8,
              context: 'INTERNSHIP',
              batchId: 'IOC-JB-2026-09',
              interviewRoundId: null,
              status: 'DRAFT',
              overallComment: null,
              submittedAt: null,
              scores: [],
            },
            201,
          ),
        );
      }
      if (urlStr.includes('/api/v1/evaluations/99') && init?.method === 'PUT') {
        const payload = JSON.parse(String(init.body)) as {
          overallComment: string | null;
          scores: Array<{ criterionId: number; score: number | null; comment: string | null }>;
        };
        savedOverallComment = payload.overallComment;
        savedScores = payload.scores.map((item, idx) => ({
          id: idx + 1,
          criterionId: item.criterionId,
          score: item.score,
          comment: item.comment,
        }));
        return Promise.resolve(jsonResponse(null, 204));
      }
      if (urlStr.includes('/api/v1/evaluations/99') && (!init?.method || init.method === 'GET')) {
        getEvalCount += 1;
        return Promise.resolve(
          jsonResponse({
            id: 99,
            templateId: 1,
            userId: 1,
            mentorId: 8,
            context: 'INTERNSHIP',
            batchId: 'IOC-JB-2026-09',
            interviewRoundId: null,
            status: 'DRAFT',
            overallComment: savedOverallComment,
            submittedAt: null,
            scores: savedScores,
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    const { unmount } = render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>,
    );

    const templateCombo = await screen.findByRole('combobox', { name: /Mẫu đánh giá/i });
    fireEvent.click(templateCombo);
    fireEvent.click(await screen.findByRole('option', { name: 'Mẫu thực tập Java' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tạo phiếu' }));

    await screen.findByText('Java Core');

    fireEvent.change(screen.getByRole('spinbutton', { name: /Điểm Java Core/i }), {
      target: { value: '85' },
    });
    fireEvent.change(screen.getByLabelText('Nhận xét chung'), {
      target: { value: 'Nháp đã lưu trước F5' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }));

    expect(await screen.findByText(/Đã lưu lúc/i)).toBeInTheDocument();
    expect(window.location.pathname).toBe('/mentor/evaluations/99');

    // Simulate full browser reload (F5) at the same URL & persisted window.history.state
    unmount();

    render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>,
    );

    const reloadedComment = await screen.findByLabelText('Nhận xét chung');
    expect(reloadedComment).toHaveValue('Nháp đã lưu trước F5');
    expect(screen.getByRole('spinbutton', { name: /Điểm Java Core/i })).toHaveValue(85);
    expect(getEvalCount).toBeGreaterThanOrEqual(1);
  });

  it('K20 regression (PROBE-2): restores stay URL on popstate when history.state lacks .idx', async () => {
    window.history.pushState(null, '', '/mentor/evaluations/10');

    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(jsonResponse(sampleCandidateSummary));
      }
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks')) {
        return Promise.resolve(
          jsonResponse({
            context: 'INTERNSHIP',
            batchId: null,
            total: internshipTasks.length,
            remainingCount: 2,
            items: internshipTasks,
          }),
        );
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(jsonResponse([sampleTemplate]));
      }
      if (urlStr.includes('/api/v1/evaluations/10') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(
          jsonResponse({
            id: 10,
            templateId: 1,
            userId: 2,
            mentorId: 8,
            context: 'INTERNSHIP',
            batchId: 'IOC-JB-2026-10',
            interviewRoundId: null,
            status: 'DRAFT',
            overallComment: '',
            submittedAt: null,
            scores: [
              { id: 1, criterionId: 101, score: 70, comment: '' },
              { id: 2, criterionId: 102, score: 80, comment: '' },
            ],
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>,
    );

    const overallInput = await screen.findByLabelText('Nhận xét chung');
    fireEvent.change(overallInput, { target: { value: 'Sửa chưa lưu thiếu idx' } });

    act(() => {
      window.history.pushState(null, '', '/mentor/evaluations');
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
    });

    const stayBtn = await screen.findByRole('button', { name: 'Ở lại' });
    fireEvent.click(stayBtn);

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(window.location.pathname).toBe('/mentor/evaluations/10');
    expect(screen.getByLabelText('Nhận xét chung')).toHaveValue('Sửa chưa lưu thiếu idx');

    // Trigger popstate again without .idx and confirm "Rời trang"
    act(() => {
      window.history.pushState(null, '', '/mentor/evaluations');
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Rời trang' }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/mentor/evaluations');
    });
  });

  it('F-A regression: registers popstate listener before BrowserRouter without re-registering on navigation and blocks Back/Forward in registration order', async () => {
    window.history.pushState({ idx: 0 }, '', '/mentor/evaluations');

    const popstateEvents: Array<{
      op: 'add' | 'remove';
      listener: EventListenerOrEventListenerObject;
    }> = [];
    const activeInOrder: Array<{
      listener: EventListenerOrEventListenerObject;
      capture: boolean;
    }> = [];
    const origAdd = window.addEventListener.bind(window);
    const origRemove = window.removeEventListener.bind(window);

    const normalizeCapture = (options?: boolean | AddEventListenerOptions): boolean =>
      typeof options === 'boolean' ? options : Boolean(options?.capture);

    window.addEventListener = ((
      type: string,
      listener: EventListenerOrEventListenerObject | null,
      options?: boolean | AddEventListenerOptions,
    ) => {
      if (!listener) {
        return;
      }
      if (type === 'popstate') {
        popstateEvents.push({ op: 'add', listener });
        activeInOrder.push({ listener, capture: normalizeCapture(options) });
      }
      origAdd(type, listener, options);
    }) as typeof window.addEventListener;

    window.removeEventListener = ((
      type: string,
      listener: EventListenerOrEventListenerObject | null,
      options?: boolean | EventListenerOptions,
    ) => {
      if (!listener) {
        return;
      }
      if (type === 'popstate') {
        popstateEvents.push({ op: 'remove', listener });
        const cap = normalizeCapture(options);
        const idx = activeInOrder.findIndex(
          (entry) => entry.listener === listener && entry.capture === cap,
        );
        if (idx >= 0) {
          activeInOrder.splice(idx, 1);
        }
      }
      origRemove(type, listener, options);
    }) as typeof window.removeEventListener;

    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(jsonResponse(sampleCandidateSummary));
      }
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks')) {
        return Promise.resolve(
          jsonResponse({
            context: 'INTERNSHIP',
            batchId: null,
            total: internshipTasks.length,
            remainingCount: 2,
            items: internshipTasks,
          }),
        );
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(jsonResponse([sampleTemplate]));
      }
      if (urlStr.includes('/api/v1/evaluations/10') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(
          jsonResponse({
            id: 10,
            templateId: 1,
            userId: 2,
            mentorId: 8,
            context: 'INTERNSHIP',
            batchId: 'IOC-JB-2026-10',
            interviewRoundId: null,
            status: 'DRAFT',
            overallComment: '',
            submittedAt: null,
            scores: [
              { id: 1, criterionId: 101, score: 70, comment: '' },
              { id: 2, criterionId: 102, score: 80, comment: '' },
            ],
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    try {
      render(
        <AuthProvider initialToken="token" initialUser={mentorUser}>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>,
      );

      const editBtn = await screen.findByRole('button', {
        name: /Chỉnh sửa phiếu đánh giá cho Trần Thị B — Đợt Java 10\/2026/i,
      });

      const addCountBeforeNav = popstateEvents.filter((item) => item.op === 'add').length;
      expect(addCountBeforeNav).toBeGreaterThanOrEqual(2);

      // Navigate into /mentor/evaluations/10
      fireEvent.click(editBtn);
      const overallInput = await screen.findByLabelText('Nhận xét chung');

      // Listener must NOT be torn down and re-added after BrowserRouter when location changes
      const opsAfterMount = popstateEvents.slice(addCountBeforeNav);
      expect(opsAfterMount).toHaveLength(0);

      fireEvent.change(overallInput, { target: { value: 'Chỉnh sửa Back/Forward' } });

      // Simulate Chromium AT_TARGET popstate dispatch strictly in registration order
      const dispatchChromiumOrderPopState = (state: unknown, url: string) => {
        window.history.pushState(state, '', url);
        const event = new PopStateEvent('popstate', { state });
        let stoppedImmediately = false;
        const origStopImmediate = event.stopImmediatePropagation.bind(event);
        event.stopImmediatePropagation = () => {
          stoppedImmediately = true;
          origStopImmediate();
        };
        for (const entry of [...activeInOrder]) {
          if (stoppedImmediately) {
            break;
          }
          if (typeof entry.listener === 'function') {
            entry.listener(event);
          } else {
            entry.listener.handleEvent(event);
          }
        }
      };

      // Back popstate while dirty -> guard runs BEFORE BrowserRouter, opens modal, keeps form
      act(() => {
        dispatchChromiumOrderPopState({ idx: 0 }, '/mentor/evaluations');
      });
      expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
      expect(window.location.pathname).toBe('/mentor/evaluations/10');
      fireEvent.click(screen.getByRole('button', { name: 'Ở lại' }));
      expect(screen.getByLabelText('Nhận xét chung')).toHaveValue('Chỉnh sửa Back/Forward');

      // Forward popstate while dirty -> guard runs BEFORE BrowserRouter, opens modal
      act(() => {
        dispatchChromiumOrderPopState({ idx: 2 }, '/mentor');
      });
      expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
      expect(window.location.pathname).toBe('/mentor/evaluations/10');
      fireEvent.click(screen.getByRole('button', { name: 'Rời trang' }));
      await waitFor(() => {
        expect(window.location.pathname).toBe('/mentor');
      });
    } finally {
      window.addEventListener = origAdd;
      window.removeEventListener = origRemove;
    }
  });

  it('F-C regression: does not duplicate "Vòng N:" prefix when roundName already starts with it', async () => {
    expect(
      formatEvaluationTaskContext(
        {
          ...interviewTasks[0],
          roundNo: 1,
          roundName: 'Vòng 1: Phỏng vấn chuyên môn Java',
        },
        'INTERVIEW',
      ),
    ).toBe('Vòng 1: Phỏng vấn chuyên môn Java');

    expect(
      formatEvaluationTaskContext(
        {
          ...interviewTasks[0],
          roundNo: 2,
          roundName: 'Vòng 2: Phỏng vấn kiến trúc hệ thống',
        },
        'INTERVIEW',
      ),
    ).toBe('Vòng 2: Phỏng vấn kiến trúc hệ thống');

    expect(
      formatEvaluationTaskContext(
        {
          ...interviewTasks[0],
          roundNo: 1,
          roundName: 'Phỏng vấn kỹ thuật Java',
        },
        'INTERVIEW',
      ),
    ).toBe('Vòng 1: Phỏng vấn kỹ thuật Java');

    const duplicatedSeedTask: MentorEvaluationTask = {
      ...interviewTasks[0],
      roundNo: 1,
      roundName: 'Vòng 1: Phỏng vấn chuyên môn Java',
    };

    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/v1/mentor/evaluation-tasks')) {
        return Promise.resolve(
          jsonResponse({
            context: 'INTERVIEW',
            batchId: null,
            total: 1,
            remainingCount: 1,
            items: [duplicatedSeedTask],
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MemoryRouter initialEntries={['/mentor/evaluations?context=INTERVIEW']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText('Vòng 1: Phỏng vấn chuyên môn Java')).toBeInTheDocument();
    expect(screen.queryByText(/Vòng 1:\s*Vòng 1:/i)).not.toBeInTheDocument();
  });

  it('F-D regression: displays save error near footer with "Thử lại" button and exponential backoff 5s -> 10s -> 20s -> 30s', async () => {
    vi.useFakeTimers();
    let putAttempts = 0;

    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(jsonResponse(sampleCandidateSummary));
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(jsonResponse([sampleTemplate]));
      }
      if (urlStr.includes('/api/v1/evaluations/10') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(
          jsonResponse({
            id: 10,
            templateId: 1,
            userId: 2,
            mentorId: 8,
            context: 'INTERNSHIP',
            batchId: 'IOC-JB-2026-10',
            interviewRoundId: null,
            status: 'DRAFT',
            overallComment: '',
            submittedAt: null,
            scores: [
              { id: 1, criterionId: 101, score: 70, comment: '' },
              { id: 2, criterionId: 102, score: 80, comment: '' },
            ],
          }),
        );
      }
      if (urlStr.includes('/api/v1/evaluations/10') && init?.method === 'PUT') {
        putAttempts += 1;
        if (putAttempts <= 4) {
          return Promise.resolve(jsonResponse({ message: 'Máy chủ tạm gián đoạn' }, 503));
        }
        return Promise.resolve(jsonResponse(null, 204));
      }
      return Promise.resolve(jsonResponse({}));
    });

    const { container } = render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MentorEvaluationWorkspace
          task={internshipTasks[1]}
          context="INTERNSHIP"
          mode="EDIT"
          onClose={vi.fn()}
          onSubmitted={vi.fn()}
        />
      </AuthProvider>,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    const overallInput = screen.getByLabelText('Nhận xét chung');
    await act(async () => {
      fireEvent.change(overallInput, { target: { value: 'Nội dung cần lưu lại' } });
      fireEvent.blur(overallInput);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(putAttempts).toBe(1);
    const footerError = container.querySelector('.me-save-error');
    expect(footerError).not.toBeNull();
    expect(within(footerError as HTMLElement).getByRole('alert')).toHaveTextContent(
      /Lưu nháp thất bại/i,
    );
    const retrySaveBtn = within(footerError as HTMLElement).getByRole('button', {
      name: 'Thử lại',
    });
    expect(retrySaveBtn).toBeInTheDocument();

    // Retry #1 at +5s (t = 5s)
    await act(async () => {
      vi.advanceTimersByTime(4_999);
      await Promise.resolve();
    });
    expect(putAttempts).toBe(1);

    await act(async () => {
      vi.advanceTimersByTime(1);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(putAttempts).toBe(2);

    // Next retry is +10s (t = 15s) — must NOT fire at +5s (t = 10s)
    await act(async () => {
      vi.advanceTimersByTime(5_000);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(putAttempts).toBe(2);

    await act(async () => {
      vi.advanceTimersByTime(5_000);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(putAttempts).toBe(3);

    // Next retry is +20s (t = 35s) — 30s interval tick must skip while retry timer is pending
    await act(async () => {
      vi.advanceTimersByTime(15_000);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(putAttempts).toBe(3);

    await act(async () => {
      vi.advanceTimersByTime(5_000);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(putAttempts).toBe(4);

    // Manual "Thử lại" click succeeds immediately on attempt #5 and clears error
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(putAttempts).toBe(5);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText(/Đã lưu lúc/i)).toBeInTheDocument();
  });

  it('F-E regression: renders missing criteria alert inside the first missing criterion card alongside focused input', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(jsonResponse(sampleCandidateSummary));
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(jsonResponse([sampleTemplate]));
      }
      if (urlStr.includes('/api/v1/evaluations/10') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(
          jsonResponse({
            id: 10,
            templateId: 1,
            userId: 2,
            mentorId: 8,
            context: 'INTERNSHIP',
            batchId: 'IOC-JB-2026-10',
            interviewRoundId: null,
            status: 'DRAFT',
            overallComment: '',
            submittedAt: null,
            scores: [{ id: 1, criterionId: 101, score: 80, comment: '' }],
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MentorEvaluationWorkspace
          task={internshipTasks[1]}
          context="INTERNSHIP"
          mode="EDIT"
          onClose={vi.fn()}
          onSubmitted={vi.fn()}
        />
      </AuthProvider>,
    );

    const springNumberInput = await screen.findByRole('spinbutton', { name: /Điểm Spring Boot/i });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi phiếu' }));

    expect(springNumberInput).toHaveFocus();
    const springCard = springNumberInput.closest('.me-criterion') as HTMLElement;
    expect(springCard).not.toBeNull();
    const inlineAlert = within(springCard).getByRole('alert');
    expect(inlineAlert).toHaveTextContent(/Spring Boot/);

    // Scoring the missing criterion clears the missing-criteria notice
    fireEvent.change(springNumberInput, { target: { value: '0' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('G1 regression: switches task table to card layout at container <= 780px without 215px min-width overflow and wraps email after @', () => {
    expect(mentorEvaluationsCss).not.toMatch(/min-width:\s*215px/);
    expect(mentorEvaluationsCss).toMatch(
      /@container\s+me-workspace-shell\s*\(\s*max-width:\s*780px\s*\)/,
    );

    render(
      <table>
        <tbody>
          <MentorEvaluationRow
            task={{ ...interviewTasks[0], email: 'candidate1@rikkeijobs.test' }}
            context="INTERVIEW"
            onCreate={vi.fn()}
            onEdit={vi.fn()}
            onView={vi.fn()}
          />
        </tbody>
      </table>,
    );

    const emailEl = screen.getByText('candidate1@rikkeijobs.test');
    expect(emailEl).toBeInTheDocument();
    expect(emailEl.querySelector('wbr')).not.toBeNull();
    expect(emailEl.innerHTML).toBe('candidate1@<wbr>rikkeijobs.test');
  });

  it('G2 regression: scrolls missing criteria alert banner into view with mobile sticky header clearance and focuses input with preventScroll', async () => {
    expect(mentorEvaluationsCss).toMatch(/\.me-criterion-alert[\s\S]*scroll-margin-top:/);
    expect(mentorEvaluationsCss).toMatch(
      /@media\s*\(\s*max-width:\s*767px\s*\)[\s\S]*\.me-criterion-alert[\s\S]*scroll-margin-top:/,
    );

    const scrollCalls: Array<{ element: HTMLElement; arg: unknown }> = [];
    const origScrollIntoView = HTMLElement.prototype.scrollIntoView;
    const origInputFocus = HTMLInputElement.prototype.focus;
    const focusCalls: Array<{ id: string; arg: unknown }> = [];

    HTMLElement.prototype.scrollIntoView = function (
      this: HTMLElement,
      arg?: boolean | ScrollIntoViewOptions,
    ) {
      scrollCalls.push({ element: this, arg });
    };
    HTMLInputElement.prototype.focus = function (this: HTMLInputElement, options?: FocusOptions) {
      focusCalls.push({ id: this.id, arg: options });
      origInputFocus.call(this, options);
    };

    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(jsonResponse(sampleCandidateSummary));
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(jsonResponse([sampleTemplate]));
      }
      if (urlStr.includes('/api/v1/evaluations/10') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(
          jsonResponse({
            id: 10,
            templateId: 1,
            userId: 2,
            mentorId: 8,
            context: 'INTERNSHIP',
            batchId: 'IOC-JB-2026-10',
            interviewRoundId: null,
            status: 'DRAFT',
            overallComment: '',
            submittedAt: null,
            scores: [{ id: 1, criterionId: 101, score: 80, comment: '' }],
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    try {
      render(
        <AuthProvider initialToken="token" initialUser={mentorUser}>
          <MentorEvaluationWorkspace
            task={internshipTasks[1]}
            context="INTERNSHIP"
            mode="EDIT"
            onClose={vi.fn()}
            onSubmitted={vi.fn()}
          />
        </AuthProvider>,
      );

      const springNumberInput = await screen.findByRole('spinbutton', {
        name: /Điểm Spring Boot/i,
      });
      fireEvent.click(screen.getByRole('button', { name: 'Gửi phiếu' }));

      expect(springNumberInput).toHaveFocus();
      expect(focusCalls).toContainEqual({
        id: 'criterion-score-102',
        arg: { preventScroll: true },
      });

      const alertEl = screen.getByRole('alert');
      expect(scrollCalls.some((c) => c.element === alertEl)).toBe(true);
      expect(scrollCalls.find((c) => c.element === alertEl)?.arg).toEqual({
        block: 'start',
        behavior: 'instant',
      });
    } finally {
      HTMLElement.prototype.scrollIntoView = origScrollIntoView;
      HTMLInputElement.prototype.focus = origInputFocus;
    }
  });

  it('F1-FE: clearing a score box sends score null, reaches clean saved state, blocks submit, and guards rejected characters (-, e)', async () => {
    const putPayloads: Array<{
      overallComment: string | null;
      scores: Array<{ criterionId: number; score: number | null; comment: string | null }>;
    }> = [];
    const submitCalls: string[] = [];

    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(jsonResponse(sampleCandidateSummary));
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(jsonResponse([sampleTemplate]));
      }
      if (urlStr.includes('/api/v1/evaluations/10') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(
          jsonResponse({
            id: 10,
            templateId: 1,
            userId: 2,
            mentorId: 8,
            context: 'INTERNSHIP',
            batchId: 'IOC-JB-2026-10',
            interviewRoundId: null,
            status: 'DRAFT',
            overallComment: '',
            submittedAt: null,
            scores: [
              { id: 1, criterionId: 101, score: 80, comment: 'Ổn' },
              { id: 2, criterionId: 102, score: 90, comment: '' },
            ],
          }),
        );
      }
      if (urlStr.includes('/api/v1/evaluations/10/submit') && init?.method === 'POST') {
        submitCalls.push(urlStr);
        return Promise.resolve(jsonResponse(null, 204));
      }
      if (urlStr.includes('/api/v1/evaluations/10') && init?.method === 'PUT') {
        putPayloads.push(
          JSON.parse(String(init.body)) as {
            overallComment: string | null;
            scores: Array<{ criterionId: number; score: number | null; comment: string | null }>;
          },
        );
        return Promise.resolve(jsonResponse(null, 204));
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MentorEvaluationWorkspace
          task={internshipTasks[1]}
          context="INTERNSHIP"
          mode="EDIT"
          onClose={vi.fn()}
          onSubmitted={vi.fn()}
        />
      </AuthProvider>,
    );

    const javaInput = (await screen.findByRole('spinbutton', {
      name: /Điểm Java Core/i,
    })) as HTMLInputElement;
    expect(javaInput).toHaveValue(80);

    // Rejected characters (-, e) are blocked on keyDown
    const minusEvent = new KeyboardEvent('keydown', { key: '-', bubbles: true, cancelable: true });
    javaInput.dispatchEvent(minusEvent);
    expect(minusEvent.defaultPrevented).toBe(true);

    const expEvent = new KeyboardEvent('keydown', { key: 'e', bubbles: true, cancelable: true });
    javaInput.dispatchEvent(expEvent);
    expect(expEvent.defaultPrevented).toBe(true);

    // Simulated browser badInput (e.g. "80e" yields value="" with validity.badInput=true) does not corrupt score 80
    let badInputFlag = true;
    Object.defineProperty(javaInput, 'validity', {
      configurable: true,
      get: () => ({ badInput: badInputFlag }) as ValidityState,
    });
    try {
      fireEvent.change(javaInput, { target: { value: '' } });
      expect(javaInput).toHaveValue(80);
      expect(screen.queryByText('Chưa chấm')).not.toBeInTheDocument();

      fireEvent.blur(javaInput);
      expect(javaInput.value).toBe('80');
      expect(putPayloads).toHaveLength(0);
    } finally {
      badInputFlag = false;
      delete (javaInput as unknown as Record<string, unknown>).validity;
    }

    // Genuine clear (80 -> '') sends score: null, shows "Chưa chấm", reaches clean saved state, and blocks submit
    fireEvent.change(javaInput, { target: { value: '' } });
    expect(screen.getByText('Chưa chấm')).toBeInTheDocument();
    fireEvent.blur(javaInput);

    await waitFor(() => {
      expect(putPayloads).toHaveLength(1);
    });
    expect(putPayloads[0]?.scores).toContainEqual({
      criterionId: 101,
      score: null,
      comment: 'Ổn',
    });
    expect(await screen.findByText(/Đã lưu lúc/i)).toBeInTheDocument();

    const unloadEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unloadEvent);
    expect(unloadEvent.defaultPrevented).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Gửi phiếu' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Java Core/);
    expect(submitCalls).toHaveLength(0);
  });

  it('F3: displays criterion text visibly once per card while keeping short labels and full accessible names', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(jsonResponse(sampleCandidateSummary));
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(jsonResponse([sampleTemplate]));
      }
      if (urlStr.includes('/api/v1/evaluations/10') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(
          jsonResponse({
            id: 10,
            templateId: 1,
            userId: 2,
            mentorId: 8,
            context: 'INTERNSHIP',
            batchId: 'IOC-JB-2026-10',
            interviewRoundId: null,
            status: 'DRAFT',
            overallComment: '',
            submittedAt: null,
            scores: [{ id: 1, criterionId: 101, score: 75, comment: '' }],
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MentorEvaluationWorkspace
          task={internshipTasks[1]}
          context="INTERNSHIP"
          mode="EDIT"
          onClose={vi.fn()}
          onSubmitted={vi.fn()}
        />
      </AuthProvider>,
    );

    expect(await screen.findByText('Java Core')).toBeInTheDocument();
    expect(screen.getAllByText(/Java Core/)).toHaveLength(1);
    expect(screen.getAllByText(/Spring Boot/)).toHaveLength(1);

    expect(screen.getAllByText('Điểm')).toHaveLength(2);
    expect(screen.getAllByText('Nhận xét')).toHaveLength(2);
    expect(screen.getByText('75 / 100')).toBeInTheDocument();
    expect(screen.getByText('Chưa chấm')).toBeInTheDocument();

    expect(screen.getByRole('slider', { name: 'Thanh trượt điểm Java Core' })).toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: 'Điểm Java Core' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Nhận xét (Java Core)' })).toBeInTheDocument();
  });

  it('F4: omits level badge when skill.level is null while keeping fallback for unknown non-null levels', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(
          jsonResponse({
            userId: 2,
            skills: [
              {
                skillId: 1,
                skillCode: 'JAVA',
                skillName: 'Lập trình Java',
                verifiedScore: null,
                selfScore: 70,
                level: null,
              },
              {
                skillId: 2,
                skillCode: 'SQL',
                skillName: 'Cơ sở dữ liệu SQL',
                verifiedScore: null,
                selfScore: 60,
                level: 'UNKNOWN_CUSTOM_LEVEL',
              },
            ],
            internshipTasks: [],
          }),
        );
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(jsonResponse([sampleTemplate]));
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MentorEvaluationWorkspace
          task={internshipTasks[0]}
          context="INTERNSHIP"
          mode="CREATE"
          onClose={vi.fn()}
          onSubmitted={vi.fn()}
        />
      </AuthProvider>,
    );

    const javaSkillCard = (await screen.findByText('Lập trình Java')).closest('li') as HTMLElement;
    expect(within(javaSkillCard).queryByText('Không xác định')).not.toBeInTheDocument();
    expect(within(javaSkillCard).getByText(/Xác thực:\s*Chưa có/)).toBeInTheDocument();
    expect(within(javaSkillCard).getByText(/Tự đánh giá:\s*70/)).toBeInTheDocument();

    const sqlSkillCard = screen.getByText('Cơ sở dữ liệu SQL').closest('li') as HTMLElement;
    expect(within(sqlSkillCard).getByText('Không xác định')).toBeInTheDocument();
  });

  it('F5: places template picker before candidate summary in CREATE mode and keeps existing order once created', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(jsonResponse(sampleCandidateSummary));
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(jsonResponse([sampleTemplate]));
      }
      if (urlStr.endsWith('/api/v1/evaluations') && init?.method === 'POST') {
        return Promise.resolve(
          jsonResponse(
            {
              id: 99,
              templateId: 1,
              userId: 1,
              mentorId: 8,
              context: 'INTERNSHIP',
              batchId: 'IOC-JB-2026-09',
              interviewRoundId: null,
              status: 'DRAFT',
              overallComment: null,
              submittedAt: null,
              scores: [],
            },
            201,
          ),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    const { container } = render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MentorEvaluationWorkspace
          task={internshipTasks[0]}
          context="INTERNSHIP"
          mode="CREATE"
          onClose={vi.fn()}
          onSubmitted={vi.fn()}
        />
      </AuthProvider>,
    );

    const pickerHeading = await screen.findByRole('heading', { name: 'Chọn mẫu đánh giá' });
    const summaryHeading = await screen.findByRole('heading', { name: 'Tóm tắt ứng viên' });
    const pickerEl = pickerHeading.closest('.me-template-picker') as HTMLElement;
    const summaryEl = summaryHeading.closest('.me-candidate-summary') as HTMLElement;

    expect(pickerEl).not.toBeNull();
    expect(summaryEl).not.toBeNull();
    expect(
      Boolean(pickerEl.compareDocumentPosition(summaryEl) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true);
    expect(within(pickerEl).getByRole('combobox', { name: /Mẫu đánh giá/i })).toBeInTheDocument();
    expect(within(pickerEl).getByRole('button', { name: 'Tạo phiếu' })).toBeInTheDocument();

    // Once created, existing evaluation keeps candidate summary before workspace meta and criteria
    fireEvent.click(within(pickerEl).getByRole('combobox', { name: /Mẫu đánh giá/i }));
    fireEvent.click(await screen.findByRole('option', { name: 'Mẫu thực tập Java' }));
    fireEvent.click(within(pickerEl).getByRole('button', { name: 'Tạo phiếu' }));

    await screen.findByText('Java Core');
    const summaryAfter = container.querySelector('.me-candidate-summary') as HTMLElement;
    const metaAfter = container.querySelector('.me-workspace-meta') as HTMLElement;
    const criteriaAfter = container.querySelector('.me-criteria-list') as HTMLElement;
    expect(
      Boolean(summaryAfter.compareDocumentPosition(metaAfter) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true);
    expect(
      Boolean(metaAfter.compareDocumentPosition(criteriaAfter) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true);
  });

  it('F6: drops unknown batchId with replace when unfiltered batch list succeeds, preserves valid batchId, and never drops on error', async () => {
    window.history.pushState(
      null,
      '',
      '/mentor/evaluations?context=INTERNSHIP&batchId=DOES-NOT-EXIST',
    );
    const historyLenBefore = window.history.length;

    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks')) {
        if (urlStr.includes('batchId=DOES-NOT-EXIST')) {
          return Promise.resolve(
            jsonResponse({
              context: 'INTERNSHIP',
              batchId: 'DOES-NOT-EXIST',
              total: 0,
              remainingCount: 0,
              items: [],
            }),
          );
        }
        return Promise.resolve(
          jsonResponse({
            context: 'INTERNSHIP',
            batchId: null,
            total: internshipTasks.length,
            remainingCount: 2,
            items: internshipTasks,
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    const { unmount } = render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText('Nguyễn Văn A')).toBeInTheDocument();
    expect(screen.getByText('Trần Thị B')).toBeInTheDocument();
    expect(screen.getByTestId('remaining-evaluations-count')).toHaveTextContent('2');
    expect(screen.getByRole('combobox', { name: /Đợt thực tập/i })).toHaveTextContent(
      'Tất cả các đợt',
    );
    expect(new URLSearchParams(window.location.search).has('batchId')).toBe(false);
    expect(new URLSearchParams(window.location.search).get('context')).toBe('INTERNSHIP');
    expect(window.history.length).toBe(historyLenBefore);
    unmount();

    // Valid batchId persists across load
    window.history.pushState(
      null,
      '',
      '/mentor/evaluations?context=INTERNSHIP&batchId=IOC-JB-2026-09',
    );
    const validRender = render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>,
    );
    expect(await screen.findByText('Nguyễn Văn A')).toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get('batchId')).toBe('IOC-JB-2026-09');
    validRender.unmount();

    // Request failure must NOT drop batchId from URL
    window.history.pushState(
      null,
      '',
      '/mentor/evaluations?context=INTERNSHIP&batchId=DOES-NOT-EXIST',
    );
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/v1/mentor/evaluation-tasks')) {
        return Promise.resolve(jsonResponse({ message: 'Lỗi kết nối' }, 500));
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>,
    );

    expect(await screen.findByRole('button', { name: /Thử lại/i })).toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get('batchId')).toBe('DOES-NOT-EXIST');
  });

  it('F7b: formats missing-criteria banner cleanly in both code paths without double punctuation', async () => {
    const punctuatedTemplate: EvaluationTemplate = {
      id: 1,
      name: 'Mẫu chuẩn hóa câu',
      position: 'Backend',
      context: 'INTERNSHIP',
      active: true,
      criteria: [
        { id: 101, skillId: 1, description: 'Tuân thủ quy trình merge.', weight: 50 },
        { id: 102, skillId: 2, description: 'Kỹ năng giao tiếp với thành viên...', weight: 50 },
      ],
    };

    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(jsonResponse(sampleCandidateSummary));
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(jsonResponse([punctuatedTemplate]));
      }
      if (urlStr.includes('/api/v1/evaluations/10') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(
          jsonResponse({
            id: 10,
            templateId: 1,
            userId: 2,
            mentorId: 8,
            context: 'INTERNSHIP',
            batchId: 'IOC-JB-2026-10',
            interviewRoundId: null,
            status: 'DRAFT',
            overallComment: '',
            submittedAt: null,
            scores: [],
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MentorEvaluationWorkspace
          task={internshipTasks[1]}
          context="INTERNSHIP"
          mode="EDIT"
          onClose={vi.fn()}
          onSubmitted={vi.fn()}
        />
      </AuthProvider>,
    );

    expect(await screen.findByText('Tuân thủ quy trình merge.')).toBeInTheDocument();

    // Path 1: validateMissingCriteria on submit attempt
    fireEvent.click(screen.getByRole('button', { name: 'Gửi phiếu' }));
    const initialAlert = await screen.findByRole('alert');
    expect(initialAlert).toHaveTextContent(
      'Vui lòng chấm điểm các tiêu chí còn thiếu trước khi gửi: Tuân thủ quy trình merge; Kỹ năng giao tiếp với thành viên.',
    );

    // Path 2: handleScoreChange updates banner cleanly for remaining missing criteria
    const firstInput = screen.getByRole('spinbutton', { name: /Điểm Tuân thủ quy trình merge/i });
    fireEvent.change(firstInput, { target: { value: '80' } });
    const updatedAlert = await screen.findByRole('alert');
    expect(updatedAlert).toHaveTextContent(
      'Vui lòng chấm điểm các tiêu chí còn thiếu trước khi gửi: Kỹ năng giao tiếp với thành viên.',
    );

    // Direct helper unit tests: trailing ., ..., !, ?, and no punctuation
    expect(
      formatMissingCriteriaMessage([
        'Tiêu chí một.',
        'Tiêu chí hai...',
        'Tiêu chí ba!',
        'Tiêu chí bốn?',
        'Tiêu chí năm',
      ]),
    ).toBe(
      'Vui lòng chấm điểm các tiêu chí còn thiếu trước khi gửi: Tiêu chí một; Tiêu chí hai; Tiêu chí ba; Tiêu chí bốn; Tiêu chí năm.',
    );
    expect(formatMissingCriteriaMessage(['', '   '])).toBe('');
  });

  it('Wave 2 R2 & Slice 3e: renders StandaloneLeaveModal and SubmitConfirmModal with unified .rj-dialog* primitives and 2-column workspace grid', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(jsonResponse(sampleCandidateSummary));
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(jsonResponse([sampleTemplate]));
      }
      if (urlStr.includes('/api/v1/evaluations/10') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(
          jsonResponse({
            id: 10,
            templateId: 1,
            userId: 2,
            mentorId: 8,
            context: 'INTERNSHIP',
            batchId: 'IOC-JB-2026-10',
            interviewRoundId: null,
            status: 'DRAFT',
            overallComment: '',
            submittedAt: null,
            scores: [
              { id: 1, criterionId: 101, score: 80, comment: '' },
              { id: 2, criterionId: 102, score: 90, comment: '' },
            ],
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    const onClose = vi.fn();
    const { container } = render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MentorEvaluationWorkspace
          task={internshipTasks[1]}
          context="INTERNSHIP"
          mode="EDIT"
          onClose={onClose}
          onSubmitted={vi.fn()}
        />
      </AuthProvider>,
    );

    const overallInput = await screen.findByLabelText('Nhận xét chung');
    expect(container.querySelector('.me-workspace-grid')).toBeInTheDocument();
    expect(
      container.querySelector('.me-workspace-grid > .me-candidate-summary'),
    ).toBeInTheDocument();
    expect(container.querySelector('.me-workspace-grid > .me-scoring-panel')).toBeInTheDocument();

    // Verify SubmitConfirmModal uses .rj-dialog-subtitle and .rj-unsaved-dialog-icon
    fireEvent.click(screen.getByRole('button', { name: 'Gửi phiếu' }));
    const submitDialog = await screen.findByRole('alertdialog');
    expect(submitDialog).toHaveClass('rj-dialog');
    expect(submitDialog.querySelector('.rj-unsaved-dialog-icon')).toBeInTheDocument();
    expect(submitDialog.querySelector('.rj-dialog-subtitle')).toHaveTextContent(
      'Gửi xong không sửa được.',
    );
    fireEvent.click(within(submitDialog).getByRole('button', { name: 'Quay lại' }));

    // Dirty the standalone workspace and verify StandaloneLeaveModal uses unified .rj-dialog* primitives
    fireEvent.change(overallInput, { target: { value: 'Thay đổi chưa lưu' } });
    fireEvent.click(screen.getByRole('button', { name: /Quay lại danh sách/i }));

    const leaveDialog = await screen.findByRole('alertdialog');
    expect(leaveDialog.parentElement).toHaveClass('rj-dialog-backdrop');
    expect(leaveDialog).toHaveClass('rj-dialog', 'rj-unsaved-dialog');
    expect(leaveDialog.querySelector('.rj-row-start')).toBeInTheDocument();
    expect(leaveDialog.querySelector('.rj-unsaved-dialog-icon')).toBeInTheDocument();
    expect(leaveDialog.querySelector('.rj-dialog-title')).toHaveTextContent(
      'Rời trang khi chưa lưu thay đổi?',
    );
    expect(leaveDialog.querySelector('.rj-dialog-subtitle')).toBeInTheDocument();
    expect(leaveDialog.querySelector('.rj-dialog-actions')).toBeInTheDocument();

    const leaveBtn = within(leaveDialog).getByRole('button', { name: 'Rời trang' });
    expect(leaveBtn).toHaveClass('rj-btn', 'rj-btn-destructive');
    fireEvent.click(leaveBtn);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Wave 2B Task Inbox & Grading Studio: renders Command Header, 2-KPI ribbon, docked tabs/toolbar on /mentor/evaluations and slim studio header + sticky footer on workspace', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks/candidate-summary')) {
        return Promise.resolve(jsonResponse(sampleCandidateSummary));
      }
      if (urlStr.includes('/api/v1/mentor/evaluation-tasks')) {
        return Promise.resolve(
          jsonResponse({
            context: 'INTERNSHIP',
            batchId: null,
            total: internshipTasks.length,
            remainingCount: 2,
            items: internshipTasks,
          }),
        );
      }
      if (urlStr.includes('/api/v1/evaluation-templates')) {
        return Promise.resolve(jsonResponse([sampleTemplate]));
      }
      if (urlStr.includes('/api/v1/evaluations/10') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(
          jsonResponse({
            id: 10,
            templateId: 1,
            userId: 2,
            mentorId: 8,
            context: 'INTERNSHIP',
            batchId: 'IOC-JB-2026-10',
            interviewRoundId: null,
            status: 'DRAFT',
            overallComment: '',
            submittedAt: null,
            scores: [
              { id: 1, criterionId: 101, score: 80, comment: '' },
              { id: 2, criterionId: 102, score: 90, comment: '' },
            ],
          }),
        );
      }
      return Promise.resolve(jsonResponse({}));
    });

    const listRender = render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MemoryRouter initialEntries={['/mentor/evaluations']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText('Nguyễn Văn A')).toBeInTheDocument();
    expect(listRender.container.querySelector('.rj-cmd-header')).toBeInTheDocument();
    const ribbon = listRender.container.querySelector('.rj-kpi-ribbon');
    expect(ribbon).toBeInTheDocument();
    expect(ribbon?.querySelectorAll('.rj-kpi-cell')).toHaveLength(2);
    expect(listRender.container.querySelector('.rj-docked-panel .rj-tabs')).toBeInTheDocument();
    expect(listRender.container.querySelector('.rj-docked-toolbar')).toBeInTheDocument();
    listRender.unmount();

    const studioRender = render(
      <AuthProvider initialToken="token" initialUser={mentorUser}>
        <MentorEvaluationWorkspace
          task={internshipTasks[1]}
          context="INTERNSHIP"
          mode="EDIT"
          onClose={vi.fn()}
          onSubmitted={vi.fn()}
        />
      </AuthProvider>,
    );

    expect(await screen.findByLabelText('Nhận xét chung')).toBeInTheDocument();
    expect(
      studioRender.container.querySelector('.rj-cmd-header.me-studio-header'),
    ).toBeInTheDocument();
    expect(
      studioRender.container.querySelector('.rj-sticky-bar.me-workspace-footer'),
    ).toBeInTheDocument();
  });
});
