import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CourseSuggestionsSection } from '../components/CourseSuggestionsSection';
import type { CourseSuggestionsResponse, Enrollment } from '../types';
import {
  resetAuthSessionState,
  setAuthSessionHandlers,
  setAuthToken,
} from '../../../shared/api/httpClient';

const SUGGESTIONS: CourseSuggestionsResponse = {
  skills: [
    {
      skillId: 9,
      skillCode: 'DOCKER',
      skillName: 'Đóng gói ứng dụng Docker',
      required: 60,
      current: 0,
      gap: 60,
      priority: 'HIGH',
      currentLevel: 'BASIC',
      courses: [
        {
          lmsCourseId: 'LMS-C-DOCKER-01',
          courseName: 'Docker căn bản',
          lessonHint: 'Bài 1-3: image, container và vòng đời container.',
          levelFrom: 'BASIC',
          levelTo: 'INTERMEDIATE',
          enrollmentStatus: null,
          progress: 0,
          score: null,
        },
      ],
    },
    {
      skillId: 12,
      skillCode: 'LINUX',
      skillName: 'Hệ điều hành Linux',
      required: 50,
      current: 10,
      gap: 40,
      priority: 'MEDIUM',
      currentLevel: 'BASIC',
      courses: [
        {
          lmsCourseId: 'LMS-C-GIT-01',
          courseName: 'Git cho người mới',
          lessonHint: 'Bài 1-3: commit, branch và merge.',
          levelFrom: 'BASIC',
          levelTo: 'INTERMEDIATE',
          enrollmentStatus: 'IN_PROGRESS',
          progress: 40,
          score: null,
        },
      ],
    },
  ],
};

const MULTI_SKILL_SUGGESTIONS: CourseSuggestionsResponse = {
  skills: [
    {
      skillId: 9,
      skillCode: 'DOCKER',
      skillName: 'Đóng gói ứng dụng Docker',
      required: 60,
      current: 0,
      gap: 60,
      priority: 'HIGH',
      currentLevel: 'BASIC',
      courses: [
        {
          lmsCourseId: 'LMS-C-DOCKER-01',
          courseName: 'Docker căn bản',
          lessonHint: 'Bài 1-3: image, container và vòng đời container.',
          levelFrom: 'BASIC',
          levelTo: 'INTERMEDIATE',
          enrollmentStatus: null,
          progress: 0,
          score: null,
        },
      ],
    },
    {
      skillId: 12,
      skillCode: 'LINUX',
      skillName: 'Hệ điều hành Linux',
      required: 50,
      current: 10,
      gap: 40,
      priority: 'MEDIUM',
      currentLevel: 'BASIC',
      courses: [
        {
          lmsCourseId: 'LMS-C-DOCKER-01',
          courseName: 'Docker căn bản',
          lessonHint: 'Bài 1-3: image, container và vòng đời container.',
          levelFrom: 'BASIC',
          levelTo: 'INTERMEDIATE',
          enrollmentStatus: null,
          progress: 0,
          score: null,
        },
      ],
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

describe('CourseSuggestionsSection', () => {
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

  it('renders grouped suggestions with course name, hint and level', async () => {
    mockFetchSequence([okResponse(SUGGESTIONS), okResponse([])]);

    render(<CourseSuggestionsSection />);

    await waitFor(() => {
      expect(screen.getByText('Docker căn bản')).toBeInTheDocument();
    });

    expect(screen.getByText('Git cho người mới')).toBeInTheDocument();
    expect(
      screen.getByText('Bài 1-3: image, container và vòng đời container.'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Phù hợp: Cơ bản – Trung cấp')).toHaveLength(2);
    expect(screen.getByText('Thiếu 60 điểm')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Ghi danh/i })).toHaveLength(2);
  });

  it('shows already enrolled status and progress instead of the enroll button', async () => {
    const enrollment: Enrollment = {
      id: 3,
      lmsCourseId: 'LMS-C-GIT-01',
      skillId: 12,
      status: 'IN_PROGRESS',
      progress: 40,
      score: null,
      enrolledAt: '2026-12-01T00:00:00Z',
      completedAt: null,
    };
    mockFetchSequence([okResponse(SUGGESTIONS), okResponse([enrollment])]);

    render(<CourseSuggestionsSection />);

    await waitFor(() => {
      expect(screen.getByText('Đang học')).toBeInTheDocument();
    });

    expect(screen.getByText('Đang học 40%')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Ghi danh/i })).toHaveLength(1);
  });

  it('enrolls and reloads suggestions with a success notice', async () => {
    mockFetchSequence([
      okResponse(SUGGESTIONS),
      okResponse([]),
      createdResponse({}),
      okResponse(SUGGESTIONS),
      okResponse([]),
    ]);

    render(<CourseSuggestionsSection />);

    await waitFor(() => {
      expect(screen.getByText('Docker căn bản')).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole('button', { name: /Ghi danh/i })[0]);

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Đã ghi danh khoá "Docker căn bản"');
    });
  });

  it('shows a conflict notice when the course was already enrolled', async () => {
    mockFetchSequence([
      okResponse(SUGGESTIONS),
      okResponse([]),
      errorResponse(409, 'Sinh viên đã ghi danh khoá học này', 'ALREADY_ENROLLED'),
    ]);

    render(<CourseSuggestionsSection />);

    await waitFor(() => {
      expect(screen.getByText('Docker căn bản')).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole('button', { name: /Ghi danh/i })[0]);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Bạn đã ghi danh khoá học này.');
    });
  });

  it('shows the LMS outage notice when enrollment fails with 503', async () => {
    mockFetchSequence([
      okResponse(SUGGESTIONS),
      okResponse([]),
      errorResponse(503, 'Hệ thống ngoài không khả dụng', 'EXTERNAL_UNAVAILABLE'),
    ]);

    render(<CourseSuggestionsSection />);

    await waitFor(() => {
      expect(screen.getByText('Docker căn bản')).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole('button', { name: /Ghi danh/i })[0]);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Hệ thống LMS tạm thời không khả dụng. Vui lòng thử lại sau.',
      );
    });
  });

  it('shows the target hint when the candidate has no saved target (404)', async () => {
    mockFetchSequence([
      errorResponse(404, 'Chưa chọn vị trí hoặc JD mục tiêu', 'NOT_FOUND'),
      okResponse([]),
    ]);

    render(<CourseSuggestionsSection />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Bạn chưa chọn mục tiêu nghề nghiệp/);
    });
  });

  it('refreshes progress from LMS and reports the result', async () => {
    mockFetchSequence([
      okResponse(SUGGESTIONS),
      okResponse([]),
      okResponse({ checked: 1, updated: 1, completed: 1, enrollments: [], skillDeltas: [] }),
      okResponse(SUGGESTIONS),
      okResponse([]),
    ]);

    render(<CourseSuggestionsSection />);

    await waitFor(() => {
      expect(screen.getByText('Docker căn bản')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Cập nhật tiến độ/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        'Đã đồng bộ tiến độ 1 khoá học từ LMS. Hoàn thành 1 khoá học',
      );
    });
  });

  it('renders the empty state when nothing is missing with a link to gap analysis', async () => {
    mockFetchSequence([okResponse({ skills: [] }), okResponse([])]);

    render(
      <MemoryRouter>
        <CourseSuggestionsSection />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Không có kỹ năng nào còn thiếu so với mục tiêu hiện tại/),
      ).toBeInTheDocument();
    });

    const gapLink = screen.getByRole('link', { name: /Xem Lộ trình|Kiểm tra Lộ trình/i });
    expect(gapLink).toHaveAttribute('href', '/candidate/gap-analysis');
  });

  it('indexes enrollments by lmsCourseId so multi-skill courses stay synchronized across skills', async () => {
    const dockerEnrollment: Enrollment = {
      id: 7,
      lmsCourseId: 'LMS-C-DOCKER-01',
      skillId: 9,
      status: 'ENROLLED',
      progress: 0,
      score: null,
      enrolledAt: '2026-12-01T00:00:00Z',
      completedAt: null,
    };
    mockFetchSequence([okResponse(MULTI_SKILL_SUGGESTIONS), okResponse([dockerEnrollment])]);

    render(<CourseSuggestionsSection />);

    await waitFor(() => {
      expect(screen.getAllByText('Đã ghi danh')).toHaveLength(2);
    });

    expect(screen.queryAllByRole('button', { name: /Ghi danh/i })).toHaveLength(0);
  });

  it('displays skillDeltas in the status banner and moves focus to it after refreshing', async () => {
    mockFetchSequence([
      okResponse(SUGGESTIONS),
      okResponse([]),
      okResponse({
        checked: 2,
        updated: 1,
        completed: 1,
        enrollments: [],
        skillDeltas: [
          { skillId: 9, skillCode: 'DOCKER', before: 0, after: 92 },
          { skillId: 12, skillCode: 'LINUX', before: 10, after: 45.5 },
        ],
      }),
      okResponse(SUGGESTIONS),
      okResponse([]),
    ]);

    render(<CourseSuggestionsSection />);

    await waitFor(() => {
      expect(screen.getByText('Docker căn bản')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Cập nhật tiến độ/i }));

    await waitFor(() => {
      const status = screen.getByRole('status');
      expect(status).toHaveTextContent(/DOCKER:\s*0\s*→\s*92 điểm/);
      expect(status).toHaveTextContent(/LINUX:\s*10\s*→\s*45\.5 điểm/);
      expect(status).toHaveFocus();
    });
  });

  it('renders Direction A primitives, progress scaleX bar, and zero legacy classes', async () => {
    const enrollment: Enrollment = {
      id: 3,
      lmsCourseId: 'LMS-C-GIT-01',
      skillId: 12,
      status: 'IN_PROGRESS',
      progress: 40,
      score: null,
      enrolledAt: '2026-12-01T00:00:00Z',
      completedAt: null,
    };
    mockFetchSequence([okResponse(SUGGESTIONS), okResponse([enrollment])]);

    const { container } = render(<CourseSuggestionsSection headingLevel={1} />);

    expect(screen.getByRole('status', { name: /Đang tải khoá học gợi ý/i })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Docker căn bản')).toBeInTheDocument();
    });

    expect(container.querySelector('.rj-page-header-shell')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Khoá học bổ sung' })).toHaveClass(
      'rj-page-title',
    );
    expect(container.querySelectorAll('.rj-surface-card')).toHaveLength(2);
    expect(container.querySelectorAll('.rj-surface-card--inset')).toHaveLength(2);
    expect(container.querySelector('[class*="learn-"]')).toBeNull();
    expect(container.querySelector('.rj-row-between .rj-flex-1')).toBeNull();

    const progressFill = container.querySelector('.rj-progress-fill') as HTMLElement | null;
    expect(progressFill).toBeInTheDocument();
    expect(progressFill?.style.transform).toContain('scaleX(0.4');
  });

  it('prevents double-click duplicate requests and restores focus on repeated status notices', async () => {
    let resolveRefresh!: (value: Response) => void;
    const deferredRefresh = new Promise<Response>((resolve) => {
      resolveRefresh = resolve;
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(okResponse(SUGGESTIONS))
      .mockResolvedValueOnce(okResponse([]))
      .mockImplementationOnce(() => deferredRefresh)
      .mockResolvedValueOnce(okResponse(SUGGESTIONS))
      .mockResolvedValueOnce(okResponse([]))
      .mockResolvedValueOnce(
        okResponse({ checked: 1, updated: 0, completed: 0, enrollments: [], skillDeltas: [] }),
      )
      .mockResolvedValueOnce(okResponse(SUGGESTIONS))
      .mockResolvedValueOnce(okResponse([]));
    globalThis.fetch = fetchMock;

    render(<CourseSuggestionsSection />);

    await waitFor(() => {
      expect(screen.getByText('Docker căn bản')).toBeInTheDocument();
    });

    const refreshBtn = screen.getByRole('button', { name: /Cập nhật tiến độ/i });
    fireEvent.click(refreshBtn);
    fireEvent.click(refreshBtn);

    expect(fetchMock).toHaveBeenCalledTimes(3);

    resolveRefresh(
      okResponse({ checked: 1, updated: 0, completed: 0, enrollments: [], skillDeltas: [] }),
    );

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveFocus();
    });

    // Move focus back to button, then trigger a second refresh with identical message.
    refreshBtn.focus();
    expect(refreshBtn).toHaveFocus();

    fireEvent.click(refreshBtn);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(8);
      expect(screen.getByRole('status')).toHaveFocus();
    });
  });

  it('prevents duplicate POST /me/enrollments on rapid double-click', async () => {
    let resolveEnroll!: (value: Response) => void;
    const deferredEnroll = new Promise<Response>((resolve) => {
      resolveEnroll = resolve;
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(okResponse(SUGGESTIONS))
      .mockResolvedValueOnce(okResponse([]))
      .mockImplementationOnce(() => deferredEnroll)
      .mockResolvedValueOnce(okResponse(SUGGESTIONS))
      .mockResolvedValueOnce(okResponse([]));
    globalThis.fetch = fetchMock;

    render(<CourseSuggestionsSection />);

    await waitFor(() => {
      expect(screen.getByText('Docker căn bản')).toBeInTheDocument();
    });

    const enrollBtn = screen.getAllByRole('button', { name: /Ghi danh/i })[0];
    fireEvent.click(enrollBtn);
    fireEvent.click(enrollBtn);

    expect(fetchMock).toHaveBeenCalledTimes(3);

    resolveEnroll(createdResponse({}));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Đã ghi danh khoá "Docker căn bản"');
      expect(screen.getByRole('status')).toHaveFocus();
    });
  });

  it('renders SectionTitle when headingLevel is 2 and supports ErrorState retry', async () => {
    mockFetchSequence([
      errorResponse(503, 'Dịch vụ tạm gián đoạn', 'EXTERNAL_UNAVAILABLE'),
      okResponse([]),
      okResponse(SUGGESTIONS),
      okResponse([]),
    ]);

    const { container } = render(<CourseSuggestionsSection headingLevel={2} />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Lỗi:\s*Không tải được dữ liệu khoá học/);
    });

    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));

    await waitFor(() => {
      expect(screen.getByText('Docker căn bản')).toBeInTheDocument();
    });

    expect(container.querySelector('.rj-section-title')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Khoá học bổ sung' })).toHaveClass(
      'rj-section-title-heading',
    );
  });

  it('renders completed course score, formatted completion date, and 503 refresh error', async () => {
    const completedEnrollment: Enrollment = {
      id: 9,
      lmsCourseId: 'LMS-C-GIT-01',
      skillId: 12,
      status: 'COMPLETED',
      progress: 100,
      score: 95,
      enrolledAt: '2026-12-01T00:00:00Z',
      completedAt: '2026-12-02T17:30:00Z',
    };
    mockFetchSequence([
      okResponse(SUGGESTIONS),
      okResponse([completedEnrollment]),
      errorResponse(503, 'Hệ thống ngoài không khả dụng', 'EXTERNAL_UNAVAILABLE'),
    ]);

    render(<CourseSuggestionsSection />);

    await waitFor(() => {
      expect(screen.getByText('Hoàn thành')).toBeInTheDocument();
    });

    expect(screen.getByText('Điểm 95')).toBeInTheDocument();
    // 2026-12-02T17:30:00Z -> 2026-12-03 00:30 UTC+7 (Asia/Ho_Chi_Minh)
    expect(screen.getByText('Hoàn thành: 03/12/2026')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Cập nhật tiến độ/i }));

    await waitFor(() => {
      const alert = screen.getByRole('alert');
      expect(alert).toHaveTextContent(
        'Hệ thống LMS tạm thời không khả dụng. Vui lòng thử lại sau.',
      );
      expect(alert).toHaveFocus();
    });
  });

  it('tracks pendingCourseIds independently across concurrent enrollments and locks refresh until all finish', async () => {
    let resolveEnrollA!: (value: Response) => void;
    let resolveEnrollB!: (value: Response) => void;
    const deferredEnrollA = new Promise<Response>((resolve) => {
      resolveEnrollA = resolve;
    });
    const deferredEnrollB = new Promise<Response>((resolve) => {
      resolveEnrollB = resolve;
    });

    const enrollmentA: Enrollment = {
      id: 101,
      lmsCourseId: 'LMS-C-DOCKER-01',
      skillId: 9,
      status: 'ENROLLED',
      progress: 0,
      score: null,
      enrolledAt: '2026-12-10T00:00:00Z',
      completedAt: null,
    };
    const enrollmentB: Enrollment = {
      id: 102,
      lmsCourseId: 'LMS-C-GIT-01',
      skillId: 12,
      status: 'ENROLLED',
      progress: 0,
      score: null,
      enrolledAt: '2026-12-10T00:00:00Z',
      completedAt: null,
    };

    const fetchMock = vi
      .fn()
      // Initial load
      .mockResolvedValueOnce(okResponse(SUGGESTIONS))
      .mockResolvedValueOnce(okResponse([]))
      // Enroll A (POST)
      .mockImplementationOnce(() => deferredEnrollA)
      // Enroll B (POST)
      .mockImplementationOnce(() => deferredEnrollB)
      // Reload after A completes
      .mockResolvedValueOnce(okResponse(SUGGESTIONS))
      .mockResolvedValueOnce(okResponse([enrollmentA]))
      // Reload after B completes
      .mockResolvedValueOnce(okResponse(SUGGESTIONS))
      .mockResolvedValueOnce(okResponse([enrollmentA, enrollmentB]));
    globalThis.fetch = fetchMock;

    render(<CourseSuggestionsSection />);

    await waitFor(() => {
      expect(screen.getByText('Docker căn bản')).toBeInTheDocument();
    });

    const enrollButtons = screen.getAllByRole('button', { name: /Ghi danh/i });
    expect(enrollButtons).toHaveLength(2);
    const refreshBtn = screen.getByRole('button', { name: /Cập nhật tiến độ/i });

    fireEvent.click(enrollButtons[0]);
    fireEvent.click(enrollButtons[1]);

    expect(enrollButtons[0]).toBeDisabled();
    expect(enrollButtons[0]).toHaveTextContent('Đang ghi danh...');
    expect(enrollButtons[1]).toBeDisabled();
    expect(enrollButtons[1]).toHaveTextContent('Đang ghi danh...');
    expect(refreshBtn).toBeDisabled();

    // Complete A first: B must remain disabled with "Đang ghi danh..." and refreshBtn still disabled.
    resolveEnrollA(createdResponse(enrollmentA));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Đã ghi danh khoá "Docker căn bản"');
    });

    const pendingButtonB = screen.getByRole('button', { name: /Đang ghi danh/i });
    expect(pendingButtonB).toBeDisabled();
    expect(refreshBtn).toBeDisabled();

    // Now complete B: both courses enrolled and refreshBtn re-enabled.
    resolveEnrollB(createdResponse(enrollmentB));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Đã ghi danh khoá "Git cho người mới"');
    });

    expect(screen.getAllByText('Đã ghi danh')).toHaveLength(2);
    expect(refreshBtn).not.toBeDisabled();
  });

  it('invokes onLearningMutated after enroll and refresh and reloads silently when syncKey increments', async () => {
    const onLearningMutated = vi.fn();
    mockFetchSequence([
      okResponse(SUGGESTIONS),
      okResponse([]),
      createdResponse({}),
      okResponse(SUGGESTIONS),
      okResponse([]),
      okResponse({ checked: 1, updated: 0, completed: 0, enrollments: [], skillDeltas: [] }),
      okResponse(SUGGESTIONS),
      okResponse([]),
      okResponse({ skills: [] }),
      okResponse([]),
    ]);

    const { rerender } = render(
      <MemoryRouter>
        <CourseSuggestionsSection syncKey={0} onLearningMutated={onLearningMutated} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Docker căn bản')).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole('button', { name: /Ghi danh/i })[0]);

    await waitFor(() => {
      expect(onLearningMutated).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: /Cập nhật tiến độ/i }));

    await waitFor(() => {
      expect(onLearningMutated).toHaveBeenCalledTimes(2);
    });

    rerender(
      <MemoryRouter>
        <CourseSuggestionsSection syncKey={1} onLearningMutated={onLearningMutated} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Không có kỹ năng nào còn thiếu so với mục tiêu hiện tại/),
      ).toBeInTheDocument();
    });
  });
});
