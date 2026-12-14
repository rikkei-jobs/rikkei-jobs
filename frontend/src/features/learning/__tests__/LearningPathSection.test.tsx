import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LearningPathSection } from '../components/LearningPathSection';
import type { LearningPath } from '../types';
import {
  resetAuthSessionState,
  setAuthSessionHandlers,
  setAuthToken,
} from '../../../shared/api/httpClient';

const PATH: LearningPath = {
  id: 1,
  targetType: 'POSITION',
  targetId: 1,
  targetCode: 'JAVA_BACKEND_FRESHER',
  targetName: 'Java Backend Fresher',
  status: 'ACTIVE',
  readinessAtStart: 71,
  currentReadiness: 86,
  completionPercent: 50,
  createdAt: '2026-12-09T00:00:00Z',
  steps: [
    {
      stepOrder: 1,
      skillId: 9,
      skillCode: 'DOCKER',
      skillName: 'Đóng gói ứng dụng Docker',
      gapAtStart: 60,
      priority: 'HIGH',
      lmsCourseId: 'LMS-C-DOCKER-01',
      courseName: 'Docker căn bản',
      status: 'DONE',
      progress: 100,
      doneAt: '2026-12-09T00:00:00Z',
    },
    {
      stepOrder: 2,
      skillId: 13,
      skillCode: 'CLEAN_CODE',
      skillName: 'Viết mã sạch',
      gapAtStart: 60,
      priority: 'HIGH',
      lmsCourseId: 'LMS-C-GIT-01',
      courseName: 'Git cho người mới',
      status: 'DOING',
      progress: 40,
      doneAt: null,
    },
    {
      stepOrder: 3,
      skillId: 5,
      skillCode: 'SQL',
      skillName: 'Cơ sở dữ liệu SQL',
      gapAtStart: 30,
      priority: 'MEDIUM',
      lmsCourseId: 'LMS-C-SQL-01',
      courseName: 'SQL thực chiến',
      status: 'PENDING',
      progress: 0,
      doneAt: null,
    },
  ],
  radarSkills: [
    {
      skillId: 9,
      skillCode: 'DOCKER',
      skillName: 'Đóng gói ứng dụng Docker',
      required: 60,
      current: 92,
      gap: 0,
      mandatory: true,
    },
    {
      skillId: 13,
      skillCode: 'CLEAN_CODE',
      skillName: 'Viết mã sạch',
      required: 70,
      current: 40,
      gap: 30,
      mandatory: true,
    },
    {
      skillId: 5,
      skillCode: 'SQL',
      skillName: 'Cơ sở dữ liệu SQL',
      required: 75,
      current: 45,
      gap: 30,
      mandatory: false,
    },
    {
      skillId: 10,
      skillCode: 'GIT',
      skillName: 'Quản lý mã nguồn Git',
      required: 50,
      current: 80,
      gap: 0,
      mandatory: false,
    },
  ],
  history: [
    {
      id: 99,
      targetType: 'POSITION',
      targetId: 2,
      targetCode: 'FRONTEND_REACTJS_FRESHER',
      targetName: 'Frontend ReactJS Fresher',
      status: 'ARCHIVED',
      readinessAtStart: 20,
      completionPercent: 0,
      stepCount: 1,
      completedSteps: 0,
      createdAt: '2026-12-01T00:00:00Z',
      archivedAt: '2026-12-08T00:00:00Z',
    },
  ],
};

const okResponse = (body: unknown): Response =>
  ({
    ok: true,
    status: 200,
    json: () => Promise.resolve(body),
  }) as unknown as Response;

const createdResponse = (body: unknown): Response =>
  ({
    ok: true,
    status: 201,
    json: () => Promise.resolve(body),
  }) as unknown as Response;

const errorResponse = (status: number, message: string, code = 'ERROR'): Response =>
  ({
    ok: false,
    status,
    statusText: message,
    json: () => Promise.resolve({ code, message }),
  }) as unknown as Response;

describe('LearningPathSection', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetAuthSessionState();
    setAuthSessionHandlers({});
    setAuthToken(null);
    vi.restoreAllMocks();
  });

  const mockFetchSequence = (responses: Response[]) => {
    const queue = [...responses];
    globalThis.fetch = vi.fn().mockImplementation(() => {
      const next = queue.shift();
      if (!next) {
        throw new Error('Unexpected fetch call');
      }
      return Promise.resolve(next);
    });
  };

  it('renders Direction A circular readiness gauge, path progress bar, step timeline, and zero legacy classes', async () => {
    mockFetchSequence([okResponse(PATH)]);

    const { container } = render(
      <MemoryRouter>
        <LearningPathSection headingLevel={1} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Docker căn bản')).toBeInTheDocument();
    });

    expect(container.querySelector('[class*="learn-"]')).toBeNull();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Lộ trình học bổ sung' }),
    ).toBeInTheDocument();

    const readinessRing = screen.getByRole('progressbar', { name: /Mức sẵn sàng hiện tại/i });
    expect(readinessRing).toHaveAttribute('aria-valuenow', '86');

    const pathProgress = screen.getByRole('progressbar', { name: /Tiến độ hoàn thành lộ trình/i });
    expect(pathProgress).toHaveAttribute('aria-valuenow', '50');

    const stepProgress = screen.getByRole('progressbar', { name: /Git cho người mới/i });
    expect(stepProgress).toHaveAttribute('aria-valuenow', '40');

    expect(screen.getByText('Đã hoàn thành 50% lộ trình')).toBeInTheDocument();
    expect(screen.getByText('71%')).toBeInTheDocument();
    expect(screen.getByText('+15%')).toBeInTheDocument();
    expect(screen.getByText('Hoàn thành')).toBeInTheDocument();
    expect(screen.getByText('Đang học 40%')).toBeInTheDocument();
    expect(screen.getByText('Chưa bắt đầu')).toBeInTheDocument();
    expect(
      screen.getByText(/Đóng gói ứng dụng Docker \(DOCKER\) · Thiếu 60 điểm$/),
    ).toBeInTheDocument();
  });

  it('renders 2-layer SVG radar chart without overflow-visible class and supports focus, click toggle, and keyboard navigation', async () => {
    mockFetchSequence([okResponse(PATH)]);

    const { container } = render(
      <MemoryRouter>
        <LearningPathSection />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Docker căn bản')).toBeInTheDocument();
    });

    const radarSvg = screen.getByRole('img', { name: /Biểu đồ radar kỹ năng/i });
    expect(radarSvg).toHaveAttribute('viewBox', '0 0 460 320');
    expect(radarSvg).not.toHaveClass('rj-competency-radar-svg');
    expect((radarSvg as HTMLElement).style.overflow).toBe('hidden');
    expect(radarSvg.querySelectorAll('polygon[data-layer]')).toHaveLength(2);
    expect(container.querySelector('[data-layer="required"]')).toBeInTheDocument();
    expect(container.querySelector('[data-layer="current"]')).toBeInTheDocument();

    const dockerTrigger = screen.getByRole('button', { name: /Đóng gói ứng dụng Docker/i });
    const detailBox = container.querySelector('.rj-radar-detail-box');
    expect(dockerTrigger).toHaveAttribute('aria-pressed', 'false');

    // Simulate real browser click sequence: focus fires immediately before click on an unselected vertex.
    fireEvent.focus(dockerTrigger);
    expect(detailBox).toHaveTextContent(
      /Đóng gói ứng dụng Docker \(DOCKER\):\s*Hiện tại 92 \/ Yêu cầu 60/,
    );
    expect(dockerTrigger).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(dockerTrigger);
    expect(dockerTrigger).toHaveAttribute('aria-pressed', 'true');
    expect(detailBox).toHaveTextContent(
      /Đóng gói ứng dụng Docker \(DOCKER\):\s*Hiện tại 92 \/ Yêu cầu 60/,
    );

    // Second click deselects and clears focus/hover so the detail box returns to the default hint.
    fireEvent.click(dockerTrigger);
    expect(dockerTrigger).toHaveAttribute('aria-pressed', 'false');
    expect(detailBox).toHaveTextContent(/Di chuột hoặc dùng phím Tab/);

    // Keyboard Enter selects, Space deselects, and Enter + Escape clears all states.
    fireEvent.keyDown(dockerTrigger, { key: 'Enter' });
    expect(dockerTrigger).toHaveAttribute('aria-pressed', 'true');
    expect(detailBox).toHaveTextContent(
      /Đóng gói ứng dụng Docker \(DOCKER\):\s*Hiện tại 92 \/ Yêu cầu 60/,
    );

    fireEvent.keyDown(dockerTrigger, { key: ' ' });
    expect(dockerTrigger).toHaveAttribute('aria-pressed', 'false');
    expect(detailBox).toHaveTextContent(/Di chuột hoặc dùng phím Tab/);

    fireEvent.keyDown(dockerTrigger, { key: 'Enter' });
    expect(dockerTrigger).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyDown(dockerTrigger, { key: 'Escape' });
    expect(dockerTrigger).toHaveAttribute('aria-pressed', 'false');
    expect(detailBox).toHaveTextContent(/Di chuột hoặc dùng phím Tab/);
  });

  it('falls back to comparison bars when fewer than 3 radar skills are present', async () => {
    const twoSkillsPath: LearningPath = {
      ...PATH,
      radarSkills: PATH.radarSkills.slice(0, 2),
    };
    mockFetchSequence([okResponse(twoSkillsPath)]);

    render(
      <MemoryRouter>
        <LearningPathSection />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Docker căn bản')).toBeInTheDocument();
    });

    expect(screen.queryByRole('img', { name: /Biểu đồ radar kỹ năng/i })).toBeNull();
    expect(screen.getByText(/Hiện tại 92 \/ Yêu cầu 60/)).toBeInTheDocument();
  });

  it('renders archived learning path history when present', async () => {
    mockFetchSequence([okResponse(PATH)]);

    render(
      <MemoryRouter>
        <LearningPathSection />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Lịch sử lộ trình')).toBeInTheDocument();
    });

    expect(screen.getByText('Frontend ReactJS Fresher')).toBeInTheDocument();
    expect(screen.getByText('Đã lưu trữ')).toBeInTheDocument();
    expect(screen.getByText(/Mức sẵn sàng lúc tạo: 20%/)).toBeInTheDocument();
  });

  it('enrolls a PENDING step, reloads path, focuses status notice, and notifies sibling callback', async () => {
    const onLearningMutated = vi.fn();
    const updatedPath: LearningPath = {
      ...PATH,
      steps: PATH.steps.map((s) =>
        s.stepOrder === 3 ? { ...s, status: 'DOING', progress: 0 } : s,
      ),
    };
    mockFetchSequence([
      okResponse(PATH),
      createdResponse({ id: 55, lmsCourseId: 'LMS-C-SQL-01', status: 'ENROLLED' }),
      okResponse(updatedPath),
    ]);

    render(
      <MemoryRouter>
        <LearningPathSection onLearningMutated={onLearningMutated} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('SQL thực chiến')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Ghi danh/i }));

    await waitFor(() => {
      const status = screen.getByRole('status');
      expect(status).toHaveTextContent('Đã ghi danh khoá "SQL thực chiến"');
      expect(status).toHaveFocus();
    });

    expect(onLearningMutated).toHaveBeenCalledTimes(1);
  });

  it('shows accessible error alerts with focus when step Ghi danh returns 409 or 503', async () => {
    mockFetchSequence([
      okResponse(PATH),
      errorResponse(409, 'Đã ghi danh khoá học này', 'ALREADY_ENROLLED'),
      errorResponse(503, 'LMS không khả dụng', 'EXTERNAL_UNAVAILABLE'),
    ]);

    render(
      <MemoryRouter>
        <LearningPathSection />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('SQL thực chiến')).toBeInTheDocument();
    });

    const enrollBtn = screen.getByRole('button', { name: /Ghi danh/i });
    fireEvent.click(enrollBtn);

    await waitFor(() => {
      const alert = screen.getByRole('alert');
      expect(alert).toHaveTextContent('Lỗi: Bạn đã ghi danh khoá học này.');
      expect(alert).toHaveFocus();
    });

    fireEvent.click(enrollBtn);

    await waitFor(() => {
      const alert = screen.getByRole('alert');
      expect(alert).toHaveTextContent(
        'Lỗi: Hệ thống LMS tạm thời không khả dụng. Vui lòng thử lại sau.',
      );
      expect(alert).toHaveFocus();
    });
  });

  it('refreshes progress from a DOING step via Tiếp tục học and handles 503 error', async () => {
    const onLearningMutated = vi.fn();
    const completedPath: LearningPath = {
      ...PATH,
      completionPercent: 100,
      currentReadiness: 100,
      steps: PATH.steps.map((s) => ({
        ...s,
        status: 'DONE',
        progress: 100,
        doneAt: '2026-12-10T00:00:00Z',
      })),
    };
    mockFetchSequence([
      okResponse(PATH),
      errorResponse(503, 'LMS không khả dụng', 'EXTERNAL_UNAVAILABLE'),
      okResponse({ checked: 2, updated: 1, completed: 1, enrollments: [], skillDeltas: [] }),
      okResponse(completedPath),
    ]);

    render(
      <MemoryRouter>
        <LearningPathSection onLearningMutated={onLearningMutated} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Tiếp tục học/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục học/i }));

    await waitFor(() => {
      const alert = screen.getByRole('alert');
      expect(alert).toHaveTextContent(
        'Lỗi: Hệ thống LMS tạm thời không khả dụng. Vui lòng thử lại sau.',
      );
      expect(alert).toHaveFocus();
    });

    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục học/i }));

    await waitFor(() => {
      const status = screen.getAllByRole('status')[0];
      expect(status).toHaveTextContent(/Đã đồng bộ tiến độ 2 khoá học từ LMS/);
      expect(status).toHaveFocus();
    });

    expect(screen.getByText(/Chúc mừng! Bạn đã hoàn thành 100% lộ trình/)).toBeInTheDocument();
    expect(onLearningMutated).toHaveBeenCalledTimes(1);
  });

  it('shows empty state with link to /candidate/gap-analysis when no path exists (404)', async () => {
    mockFetchSequence([errorResponse(404, 'Chưa có lộ trình học bổ sung', 'NOT_FOUND')]);

    render(
      <MemoryRouter>
        <LearningPathSection />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Bạn chưa có lộ trình học bổ sung/)).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /Sinh lộ trình từ mục tiêu/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Chọn vị trí mục tiêu/i })).toHaveAttribute(
      'href',
      '/candidate/gap-analysis',
    );
  });

  it('generates a path, focuses status notice, and invokes onLearningMutated', async () => {
    const onLearningMutated = vi.fn();
    mockFetchSequence([
      errorResponse(404, 'Chưa có lộ trình học bổ sung', 'NOT_FOUND'),
      createdResponse(PATH),
    ]);

    render(
      <MemoryRouter>
        <LearningPathSection onLearningMutated={onLearningMutated} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Bạn chưa có lộ trình học bổ sung/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Sinh lộ trình từ mục tiêu/i }));

    await waitFor(() => {
      const status = screen.getByRole('status');
      expect(status).toHaveTextContent('Đã sinh lộ trình với 3 bước');
      expect(status).toHaveFocus();
    });
    expect(screen.getByText('Docker căn bản')).toBeInTheDocument();
    expect(onLearningMutated).toHaveBeenCalledTimes(1);
  });

  it('shows the target hint and /candidate/gap-analysis link when generation answers 404 (no saved target)', async () => {
    mockFetchSequence([
      errorResponse(404, 'Chưa có lộ trình học bổ sung', 'NOT_FOUND'),
      errorResponse(404, 'Chưa chọn vị trí hoặc JD mục tiêu', 'NOT_FOUND'),
    ]);

    render(
      <MemoryRouter>
        <LearningPathSection />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Bạn chưa có lộ trình học bổ sung/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Sinh lộ trình từ mục tiêu/i }));

    await waitFor(() => {
      const alert = screen.getByRole('alert');
      expect(alert).toHaveTextContent(/Bạn chưa chọn mục tiêu nghề nghiệp/);
      expect(alert).toHaveFocus();
    });

    const targetLinks = screen.getAllByRole('link', { name: /Chọn vị trí mục tiêu/i });
    expect(targetLinks.some((el) => el.getAttribute('href') === '/candidate/gap-analysis')).toBe(
      true,
    );
  });

  it('reloads silently when syncKey increments', async () => {
    const updatedPath: LearningPath = {
      ...PATH,
      completionPercent: 100,
    };
    mockFetchSequence([okResponse(PATH), okResponse(updatedPath)]);

    const { rerender } = render(
      <MemoryRouter>
        <LearningPathSection syncKey={0} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Đã hoàn thành 50% lộ trình')).toBeInTheDocument();
    });

    rerender(
      <MemoryRouter>
        <LearningPathSection syncKey={1} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Đã hoàn thành 100% lộ trình')).toBeInTheDocument();
    });
  });

  it('shows a retryable ErrorState when loading fails with 500', async () => {
    mockFetchSequence([errorResponse(500, 'Lỗi máy chủ')]);

    render(
      <MemoryRouter>
        <LearningPathSection />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Lỗi:\s*Không tải được lộ trình học/);
    });
    expect(screen.getByRole('button', { name: /Thử lại/i })).toBeInTheDocument();
  });
});
