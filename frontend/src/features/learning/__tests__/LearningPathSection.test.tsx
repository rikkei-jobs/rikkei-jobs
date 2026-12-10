import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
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

  it('renders steps with completion percent and readiness comparison', async () => {
    mockFetchSequence([okResponse(PATH)]);

    render(<LearningPathSection />);

    await waitFor(() => {
      expect(screen.getByText('Docker căn bản')).toBeInTheDocument();
    });

    expect(screen.getByText('Đã hoàn thành 50% lộ trình')).toBeInTheDocument();
    expect(screen.getByText('71%')).toBeInTheDocument();
    expect(screen.getByText(/86%/)).toBeInTheDocument();
    expect(screen.getByText('Hoàn thành')).toBeInTheDocument();
    expect(screen.getByText('Đang học 40%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
  });

  it('shows the empty state with generate guidance when no path exists (404)', async () => {
    mockFetchSequence([errorResponse(404, 'Chưa có lộ trình học bổ sung', 'NOT_FOUND')]);

    render(<LearningPathSection />);

    await waitFor(() => {
      expect(screen.getByText(/Bạn chưa có lộ trình học bổ sung/)).toBeInTheDocument();
    });
    expect(
      screen.getByRole('button', { name: /Sinh lộ trình từ mục tiêu/i })
    ).toBeInTheDocument();
  });

  it('generates a path and shows a success notice with the step count', async () => {
    mockFetchSequence([
      errorResponse(404, 'Chưa có lộ trình học bổ sung', 'NOT_FOUND'),
      createdResponse(PATH),
    ]);

    render(<LearningPathSection />);

    await waitFor(() => {
      expect(screen.getByText(/Bạn chưa có lộ trình học bổ sung/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Sinh lộ trình từ mục tiêu/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Đã sinh lộ trình với 2 bước');
    });
    expect(screen.getByText('Docker căn bản')).toBeInTheDocument();
  });

  it('shows the target hint when generation answers 404 (no saved target)', async () => {
    mockFetchSequence([
      errorResponse(404, 'Chưa có lộ trình học bổ sung', 'NOT_FOUND'),
      errorResponse(404, 'Chưa chọn vị trí hoặc JD mục tiêu', 'NOT_FOUND'),
    ]);

    render(<LearningPathSection />);

    await waitFor(() => {
      expect(screen.getByText(/Bạn chưa có lộ trình học bổ sung/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Sinh lộ trình từ mục tiêu/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Bạn chưa chọn mục tiêu nghề nghiệp/);
    });
  });

  it('shows a retryable error when loading fails with 500', async () => {
    mockFetchSequence([errorResponse(500, 'Lỗi máy chủ')]);

    render(<LearningPathSection />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Không tải được lộ trình học/);
    });
    expect(screen.getByRole('button', { name: /Thử lại/i })).toBeInTheDocument();
  });
});
