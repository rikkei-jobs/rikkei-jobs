import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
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
    expect(screen.getByText('Bài 1-3: image, container và vòng đời container.')).toBeInTheDocument();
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
        'Hệ thống LMS tạm thời không khả dụng. Vui lòng thử lại sau.'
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
        'Đã đồng bộ tiến độ 1 khoá học từ LMS. Hoàn thành 1 khoá học'
      );
    });
  });

  it('renders the empty state when nothing is missing', async () => {
    mockFetchSequence([okResponse({ skills: [] }), okResponse([])]);

    render(<CourseSuggestionsSection />);

    await waitFor(() => {
      expect(
        screen.getByText(/Không có kỹ năng nào còn thiếu so với mục tiêu hiện tại/)
      ).toBeInTheDocument();
    });
  });
});
