import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../../identity/context/AuthContext';
import { CandidateLearningPage } from '../pages/CandidateLearningPage';
import type { CourseSuggestionsResponse, LearningPath } from '../types';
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
  currentReadiness: 71,
  completionPercent: 0,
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
      current: 0,
      gap: 60,
      mandatory: true,
    },
    {
      skillId: 10,
      skillCode: 'GIT',
      skillName: 'Git',
      required: 50,
      current: 80,
      gap: 0,
      mandatory: false,
    },
    {
      skillId: 11,
      skillCode: 'SQL',
      skillName: 'SQL',
      required: 70,
      current: 50,
      gap: 20,
      mandatory: true,
    },
  ],
  history: [],
};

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
          lessonHint: 'Bài 1-3',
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

describe('CandidateLearningPage', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    resetAuthSessionState();
    setAuthSessionHandlers({});
    setAuthToken(null);
    vi.restoreAllMocks();
  });

  it('synchronizes LearningPathSection and CourseSuggestionsSection in both directions', async () => {
    let pathStatus: 'PENDING' | 'DOING' | 'DONE' = 'PENDING';
    let enrolled = false;

    globalThis.fetch = vi
      .fn()
      .mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const method = (init?.method ?? 'GET').toUpperCase();

        if (url.endsWith('/api/v1/me/learning-path') && method === 'GET') {
          return Promise.resolve(
            okResponse({
              ...PATH,
              completionPercent: pathStatus === 'DONE' ? 100 : 0,
              currentReadiness: pathStatus === 'DONE' ? 100 : 71,
              steps: [
                { ...PATH.steps[0], status: pathStatus, progress: pathStatus === 'DONE' ? 100 : 0 },
              ],
            }),
          );
        }
        if (url.endsWith('/api/v1/me/course-suggestions') && method === 'GET') {
          return Promise.resolve(okResponse(SUGGESTIONS));
        }
        if (url.endsWith('/api/v1/me/enrollments') && method === 'GET') {
          return Promise.resolve(
            okResponse(
              enrolled
                ? [
                    {
                      id: 10,
                      lmsCourseId: 'LMS-C-DOCKER-01',
                      skillId: 9,
                      status: pathStatus === 'DONE' ? 'COMPLETED' : 'ENROLLED',
                      progress: pathStatus === 'DONE' ? 100 : 0,
                      score: pathStatus === 'DONE' ? 92 : null,
                      enrolledAt: '2026-12-10T00:00:00Z',
                      completedAt: pathStatus === 'DONE' ? '2026-12-10T01:00:00Z' : null,
                    },
                  ]
                : [],
            ),
          );
        }
        if (url.endsWith('/api/v1/me/enrollments') && method === 'POST') {
          enrolled = true;
          pathStatus = 'DOING';
          return Promise.resolve(
            createdResponse({
              id: 10,
              lmsCourseId: 'LMS-C-DOCKER-01',
              skillId: 9,
              status: 'ENROLLED',
              progress: 0,
              score: null,
              enrolledAt: '2026-12-10T00:00:00Z',
              completedAt: null,
            }),
          );
        }
        if (url.endsWith('/api/v1/me/enrollments/refresh') && method === 'POST') {
          pathStatus = 'DONE';
          return Promise.resolve(
            okResponse({
              checked: 1,
              updated: 1,
              completed: 1,
              enrollments: [],
              skillDeltas: [],
            }),
          );
        }
        throw new Error(`Unexpected fetch: ${method} ${url}`);
      });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/candidate/learning']}>
          <CandidateLearningPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Ghi danh/i })).toHaveLength(2);
    });

    expect(
      screen.getByRole('heading', { level: 1, name: 'Lộ trình học bổ sung' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Khoá học bổ sung' })).toBeInTheDocument();

    // Enroll from CourseSuggestionsSection (second button) -> LearningPathSection should sync to DOING ("Tiếp tục học").
    fireEvent.click(screen.getAllByRole('button', { name: /Ghi danh/i })[1]);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Tiếp tục học/i })).toBeInTheDocument();
    });

    // Refresh from LearningPathSection ("Tiếp tục học") -> CourseSuggestionsSection should sync to "Hoàn thành".
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục học/i }));

    await waitFor(() => {
      expect(screen.getAllByText('Hoàn thành').length).toBeGreaterThanOrEqual(2);
    });
  });
});
