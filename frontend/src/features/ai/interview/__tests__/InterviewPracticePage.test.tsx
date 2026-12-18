import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom';
import { InterviewPracticePage } from '../InterviewPracticePage';
import type {
  InterviewPractice,
  InterviewPracticePage as InterviewPracticeHistoryPage,
} from '../types';

const JOBS = {
  items: [
    {
      id: 1,
      title: 'Kỹ sư Lập trình Java Backend',
      companyId: 1,
      companyName: 'Rikkeisoft',
      companyLogoUrl: null,
      location: 'Hà Nội',
      salaryRange: '15 - 25 triệu',
      deadline: '2027-12-31T16:59:59Z',
      createdAt: '2026-12-01T00:00:00Z',
      requiredSkills: [
        { skillCode: 'JAVA', skillName: 'Lập trình Java', requiredLevel: 75, mandatory: true },
      ],
    },
  ],
  page: 1,
  size: 50,
  totalItems: 1,
  totalPages: 1,
};

const HISTORY: InterviewPracticeHistoryPage = {
  items: [
    {
      id: 1,
      jobId: 1,
      jobTitle: 'Kỹ sư Lập trình Java Backend',
      companyName: 'Rikkeisoft',
      status: 'DONE',
      overallScore: 7.4,
      summary: 'Điểm mạnh: Câu 1 (Kỹ thuật) 8/10.',
      answeredCount: 5,
      totalQuestions: 5,
      createdAt: '2026-12-10T02:00:00Z',
    },
  ],
  page: 1,
  size: 10,
  totalItems: 1,
  totalPages: 1,
};

const CREATED: InterviewPractice = {
  id: 10,
  jobId: 1,
  jobTitle: 'Kỹ sư Lập trình Java Backend',
  companyName: 'Rikkeisoft',
  status: 'IN_PROGRESS',
  overallScore: null,
  summary: null,
  createdAt: '2026-12-15T08:00:00Z',
  questions: [],
};

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const SessionProbe = () => {
  const { practiceId } = useParams<{ practiceId: string }>();
  return <div>Trang luyện tập {practiceId}</div>;
};

const renderPage = (path = '/candidate/interview-practice') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/candidate/interview-practice" element={<InterviewPracticePage />} />
        <Route path="/candidate/interview-practice/:practiceId" element={<SessionProbe />} />
      </Routes>
    </MemoryRouter>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('InterviewPracticePage (AI-03)', () => {
  it('loads open JDs and history, starts a practice, and navigates to the session', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.includes('/api/v1/public/jobs')) {
        return Promise.resolve(jsonResponse(JOBS));
      }
      if (url.includes('/api/v1/me/interview-practices?page=1&size=10')) {
        return Promise.resolve(jsonResponse(HISTORY));
      }
      if (url.endsWith('/api/v1/me/interview-practices') && method === 'POST') {
        return Promise.resolve(jsonResponse(CREATED, 201));
      }
      return Promise.resolve(jsonResponse({}, 404));
    });
    vi.stubGlobal('fetch', fetchMock);
    renderPage();

    expect(screen.getByText(/Đang tải danh sách JD đang mở/)).toBeInTheDocument();
    const select = await screen.findByRole('combobox', { name: /Chọn JD/i });
    expect(select).toHaveValue('1');
    expect(await screen.findByText('Kỹ sư Lập trình Java Backend')).toBeInTheDocument();
    expect(screen.getByText('Hoàn thành')).toBeInTheDocument();
    expect(screen.getByText('Điểm: 7.4/10')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu luyện phỏng vấn/i }));

    expect(await screen.findByText('Trang luyện tập 10')).toBeInTheDocument();
    const createCall = fetchMock.mock.calls.find(
      ([input, init]) =>
        String(input).endsWith('/api/v1/me/interview-practices') && init?.method === 'POST',
    );
    expect(createCall).toBeTruthy();
    expect(JSON.parse(String(createCall?.[1]?.body))).toEqual({ jobId: 1 });
  });

  it('supports selecting another JD before starting', async () => {
    const jobs = {
      ...JOBS,
      items: [
        ...JOBS.items,
        {
          ...JOBS.items[0],
          id: 4,
          title: 'Frontend Developer (ReactJS)',
          companyName: 'CMC Global',
          requiredSkills: [
            { skillCode: 'REACTJS', skillName: 'ReactJS', requiredLevel: 75, mandatory: true },
          ],
        },
      ],
      totalItems: 2,
    };
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/v1/public/jobs')) {
        return Promise.resolve(jsonResponse(jobs));
      }
      if (url.includes('/api/v1/me/interview-practices?page=1&size=10')) {
        return Promise.resolve(jsonResponse({ ...HISTORY, items: [], totalItems: 0 }));
      }
      if (url.endsWith('/api/v1/me/interview-practices') && init?.method === 'POST') {
        return Promise.resolve(
          jsonResponse({ ...CREATED, id: 11, jobId: 4, jobTitle: 'Frontend Developer (ReactJS)' }, 201),
        );
      }
      return Promise.resolve(jsonResponse({}, 404));
    });
    vi.stubGlobal('fetch', fetchMock);
    renderPage();

    const select = await screen.findByRole('combobox', { name: /Chọn JD/i });
    fireEvent.change(select, { target: { value: '4' } });
    expect(select).toHaveValue('4');
    expect(screen.getByText('CMC Global')).toBeInTheDocument();
    expect(screen.getByText('ReactJS')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu luyện phỏng vấn/i }));
    expect(await screen.findByText('Trang luyện tập 11')).toBeInTheDocument();
    const createCall = fetchMock.mock.calls.find(
      ([input, init]) =>
        String(input).endsWith('/api/v1/me/interview-practices') && init?.method === 'POST',
    );
    expect(JSON.parse(String(createCall?.[1]?.body))).toEqual({ jobId: 4 });
  });

  it('shows empty states when no JD or history exists', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/v1/public/jobs')) {
        return Promise.resolve(jsonResponse({ ...JOBS, items: [], totalItems: 0 }));
      }
      return Promise.resolve(jsonResponse({ ...HISTORY, items: [], totalItems: 0 }));
    });
    vi.stubGlobal('fetch', fetchMock);
    renderPage();

    expect(await screen.findByText('Chưa có JD đang mở')).toBeInTheDocument();
    expect(await screen.findByText('Bạn chưa luyện phỏng vấn lần nào')).toBeInTheDocument();
  });

  it('shows a retryable error for jobs and maps AI_DISABLED when starting', async () => {
    let jobsAttempt = 0;
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/v1/public/jobs')) {
        jobsAttempt += 1;
        if (jobsAttempt === 1) {
          return Promise.resolve(jsonResponse({ code: 'INTERNAL_SERVER_ERROR' }, 500));
        }
        return Promise.resolve(jsonResponse(JOBS));
      }
      if (url.includes('/api/v1/me/interview-practices?page=1&size=10')) {
        return Promise.resolve(jsonResponse({ ...HISTORY, items: [], totalItems: 0 }));
      }
      if (url.endsWith('/api/v1/me/interview-practices') && init?.method === 'POST') {
        return Promise.resolve(
          jsonResponse({ code: 'AI_DISABLED', message: 'disabled' }, 409),
        );
      }
      return Promise.resolve(jsonResponse({}, 404));
    });
    vi.stubGlobal('fetch', fetchMock);
    renderPage();

    expect(
      await screen.findByText('Không thể tải danh sách JD đang mở. Vui lòng thử lại.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('combobox', { name: /Chọn JD/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu luyện phỏng vấn/i }));
    expect(await screen.findByText(/AI đang tạm tắt/i)).toBeInTheDocument();
  });

  it('shows a retryable history error and reloads when retrying', async () => {
    let historyAttempt = 0;
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/v1/public/jobs')) {
        return Promise.resolve(jsonResponse(JOBS));
      }
      historyAttempt += 1;
      if (historyAttempt === 1) {
        return Promise.resolve(jsonResponse({ code: 'INTERNAL_SERVER_ERROR' }, 500));
      }
      return Promise.resolve(jsonResponse(HISTORY));
    });
    vi.stubGlobal('fetch', fetchMock);
    renderPage();

    expect(
      await screen.findByText('Không thể tải lịch sử luyện phỏng vấn. Vui lòng thử lại.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(screen.getByText('Hoàn thành')).toBeInTheDocument());
  });
});
