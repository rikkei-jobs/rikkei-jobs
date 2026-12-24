import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { InterviewPracticeSessionPage } from '../InterviewPracticeSessionPage';
import type {
  InterviewPractice,
  InterviewPracticeQuestion,
  PracticeQuestionType,
} from '../types';

const makeQuestion = (
  id: number,
  qOrder: number,
  type: PracticeQuestionType,
  overrides: Partial<InterviewPracticeQuestion> = {},
): InterviewPracticeQuestion => ({
  id,
  practiceId: 10,
  qOrder,
  question: `Nội dung câu hỏi ${qOrder} về ${type}`,
  type,
  answer: null,
  score: null,
  feedback: null,
  suggestion: null,
  ...overrides,
});

const makePractice = (overrides: Partial<InterviewPractice> = {}): InterviewPractice => ({
  id: 10,
  jobId: 1,
  jobTitle: 'Kỹ sư Lập trình Java Backend',
  companyName: 'Rikkeisoft',
  status: 'IN_PROGRESS',
  overallScore: null,
  summary: null,
  createdAt: '2026-12-15T08:00:00Z',
  questions: [
    makeQuestion(101, 1, 'TECH'),
    makeQuestion(102, 2, 'TECH'),
    makeQuestion(103, 3, 'TECH'),
    makeQuestion(104, 4, 'BEHAVIOR'),
    makeQuestion(105, 5, 'BEHAVIOR'),
  ],
  ...overrides,
});

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const renderSession = (practiceId = '10') =>
  render(
    <MemoryRouter initialEntries={[`/candidate/interview-practice/${practiceId}`]}>
      <Routes>
        <Route
          path="/candidate/interview-practice/:practiceId"
          element={<InterviewPracticeSessionPage />}
        />
      </Routes>
    </MemoryRouter>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('InterviewPracticeSessionPage (AI-03)', () => {
  it('validates blank answer without calling AI, submits an answer, and shows score/feedback/suggestion', async () => {
    const updatedFirst = makeQuestion(101, 1, 'TECH', {
      answer: 'Dùng batch query để tránh N+1.',
      score: 7.5,
      feedback: 'Đúng: 8/10 · Đủ: 7/10 · Rõ ràng: 7.5/10. Nhận xét cụ thể.',
      suggestion: 'Nên trình bày theo cấu trúc STAR.',
    });
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/v1/me/interview-practices/10') && (init?.method ?? 'GET') === 'GET') {
        return Promise.resolve(jsonResponse(makePractice()));
      }
      if (url.endsWith('/api/v1/me/interview-practices/10/questions/101/answer')) {
        return Promise.resolve(jsonResponse(updatedFirst));
      }
      return Promise.resolve(jsonResponse({}, 404));
    });
    vi.stubGlobal('fetch', fetchMock);
    renderSession();

    expect(await screen.findByText('Nội dung câu hỏi 1 về TECH')).toBeInTheDocument();
    expect(screen.getByText('Đã trả lời 0/5 câu')).toBeInTheDocument();
    const textarea = screen.getByLabelText('Câu trả lời của bạn');
    fireEvent.click(screen.getByRole('button', { name: /Gửi câu trả lời/i }));

    expect(await screen.findByText('Vui lòng nhập câu trả lời trước khi gửi.')).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([input]) => String(input).includes('/questions/101/answer')),
    ).toBe(false);

    fireEvent.change(textarea, { target: { value: 'Dùng batch query để tránh N+1.' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi câu trả lời/i }));

    expect(await screen.findByText('7.5/10')).toBeInTheDocument();
    expect(
      screen.getByText(/Đúng: 8\/10 · Đủ: 7\/10 · Rõ ràng: 7.5\/10/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Nên trình bày theo cấu trúc STAR/)).toBeInTheDocument();
    expect(screen.getByText('Đã trả lời 1/5 câu')).toBeInTheDocument();

    const answerCall = fetchMock.mock.calls.find(([input]) =>
      String(input).includes('/questions/101/answer'),
    );
    expect(JSON.parse(String(answerCall?.[1]?.body))).toEqual({
      answer: 'Dùng batch query để tránh N+1.',
    });
    const nextAnswerField = await screen.findByLabelText('Câu trả lời của bạn');
    expect(nextAnswerField).toBeInTheDocument();
  });

  it('reopens a DONE practice with every question, answer, score, feedback, and suggestion', async () => {
    const done = makePractice({
      status: 'DONE',
      overallScore: 7.4,
      summary:
        'Điểm mạnh: Câu 1 (Kỹ thuật) 8/10. Điểm cần cải thiện: Câu 5 (Hành vi) 6.5/10.',
      questions: [
        makeQuestion(101, 1, 'TECH', {
          answer: 'Câu trả lời 1',
          score: 8,
          feedback: 'Nhận xét 1',
          suggestion: 'Gợi ý 1',
        }),
        makeQuestion(102, 2, 'TECH', {
          answer: 'Câu trả lời 2',
          score: 7,
          feedback: 'Nhận xét 2',
          suggestion: 'Gợi ý 2',
        }),
        makeQuestion(103, 3, 'TECH', {
          answer: 'Câu trả lời 3',
          score: 7.5,
          feedback: 'Nhận xét 3',
          suggestion: 'Gợi ý 3',
        }),
        makeQuestion(104, 4, 'BEHAVIOR', {
          answer: 'Câu trả lời 4',
          score: 8,
          feedback: 'Nhận xét 4',
          suggestion: 'Gợi ý 4',
        }),
        makeQuestion(105, 5, 'BEHAVIOR', {
          answer: 'Câu trả lời 5',
          score: 6.5,
          feedback: 'Nhận xét 5',
          suggestion: 'Gợi ý 5',
        }),
      ],
    });
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/v1/me/interview-practices/10')) {
        return Promise.resolve(jsonResponse(done));
      }
      return Promise.resolve(jsonResponse({}, 404));
    });
    vi.stubGlobal('fetch', fetchMock);
    renderSession();

    expect(await screen.findByText('Kết quả từng câu hỏi')).toBeInTheDocument();
    expect(screen.getByText('Điểm trung bình: 7.4/10')).toBeInTheDocument();
    expect(screen.getByText(/Điểm mạnh: Câu 1/)).toBeInTheDocument();
    expect(screen.getByText('Đã trả lời 5/5 câu')).toBeInTheDocument();
    expect(screen.getByText('Nội dung câu hỏi 1 về TECH')).toBeInTheDocument();
    expect(screen.getByText('Nội dung câu hỏi 5 về BEHAVIOR')).toBeInTheDocument();
    expect(screen.getAllByText(/Câu trả lời của bạn/).length).toBeGreaterThanOrEqual(5);
    expect(screen.getByText(/Nhận xét 5/)).toBeInTheDocument();
    expect(screen.getByText(/Gợi ý 5/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Câu trả lời của bạn')).not.toBeInTheDocument();
  });

  it('finishes a fully answered IN_PROGRESS practice and shows the final result', async () => {
    const answeredQuestions = [1, 2, 3, 4, 5].map((order) =>
      makeQuestion(100 + order, order, order <= 3 ? 'TECH' : 'BEHAVIOR', {
        answer: `Câu trả lời ${order}`,
        score: 7.5,
        feedback: `Nhận xét ${order}`,
        suggestion: `Gợi ý ${order}`,
      }),
    );
    const inProgress = makePractice({ questions: answeredQuestions });
    const finished = makePractice({
      status: 'DONE',
      overallScore: 7.5,
      summary: 'Điểm mạnh: Câu 1 (Kỹ thuật) 7.5/10. Điểm cần cải thiện: chưa có điểm yếu nổi bật.',
      questions: answeredQuestions,
    });
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/v1/me/interview-practices/10/finish') && init?.method === 'POST') {
        return Promise.resolve(jsonResponse(finished));
      }
      if (url.endsWith('/api/v1/me/interview-practices/10')) {
        return Promise.resolve(jsonResponse(inProgress));
      }
      return Promise.resolve(jsonResponse({}, 404));
    });
    vi.stubGlobal('fetch', fetchMock);
    renderSession();

    const finishButton = await screen.findByRole('button', { name: /Xem kết quả cuối/i });
    fireEvent.click(finishButton);

    expect(await screen.findByText('Kết quả từng câu hỏi')).toBeInTheDocument();
    expect(screen.getByText('Điểm trung bình: 7.5/10')).toBeInTheDocument();
    expect(screen.getByText(/Điểm mạnh: Câu 1/)).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          String(input).endsWith('/api/v1/me/interview-practices/10/finish') &&
          init?.method === 'POST',
      ),
    ).toBe(true);
  });

  it('shows a retryable load error and recovers on retry', async () => {
    let attempts = 0;
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/v1/me/interview-practices/10')) {
        attempts += 1;
        if (attempts === 1) {
          return Promise.resolve(jsonResponse({ code: 'INTERNAL_SERVER_ERROR' }, 500));
        }
        return Promise.resolve(jsonResponse(makePractice()));
      }
      return Promise.resolve(jsonResponse({}, 404));
    });
    vi.stubGlobal('fetch', fetchMock);
    renderSession();

    expect(await screen.findByRole('alert')).toHaveTextContent(/Lỗi:/);
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Nội dung câu hỏi 1 về TECH')).toBeInTheDocument();
  });

  it('shows an invalid id error without fetching', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderSession('invalid');

    expect(screen.getByText('Bài luyện phỏng vấn không hợp lệ.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps server answer errors to friendly copy and keeps the answer text', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/v1/me/interview-practices/10') && (init?.method ?? 'GET') === 'GET') {
        return Promise.resolve(jsonResponse(makePractice()));
      }
      if (url.includes('/questions/101/answer')) {
        return Promise.resolve(
          jsonResponse(
            { code: 'AI_INVALID_RESPONSE', message: 'AI trả về dữ liệu không hợp lệ' },
            502,
          ),
        );
      }
      return Promise.resolve(jsonResponse({}, 404));
    });
    vi.stubGlobal('fetch', fetchMock);
    renderSession();

    const textarea = await screen.findByLabelText('Câu trả lời của bạn');
    fireEvent.change(textarea, { target: { value: 'Câu trả lời của tôi' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi câu trả lời/i }));

    expect(await screen.findByText(/AI trả về dữ liệu không hợp lệ/i)).toBeInTheDocument();
    await waitFor(() => expect(textarea).toHaveValue('Câu trả lời của tôi'));
  });

  it('displays error badge and model answer heading when score is 0', async () => {
    const failedFirst = makeQuestion(101, 1, 'TECH', {
      answer: 'v',
      score: 0,
      feedback: 'Đúng: 0/10 · Đủ: 0/10 · Rõ ràng: 0/10. Câu trả lời sai (0 điểm).',
      suggestion: 'Đáp án đúng tham khảo: Thiết kế REST API chuẩn với JWT và RBAC.',
    });
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/api/v1/me/interview-practices/10') && (init?.method ?? 'GET') === 'GET') {
        return Promise.resolve(jsonResponse(makePractice()));
      }
      if (url.endsWith('/api/v1/me/interview-practices/10/questions/101/answer')) {
        return Promise.resolve(jsonResponse(failedFirst));
      }
      return Promise.resolve(jsonResponse({}, 404));
    });
    vi.stubGlobal('fetch', fetchMock);
    renderSession();

    const textarea = await screen.findByLabelText('Câu trả lời của bạn');
    fireEvent.change(textarea, { target: { value: 'v' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi câu trả lời/i }));

    const badge = await screen.findByText('0/10');
    expect(badge).toHaveClass('rj-badge-error');
    expect(screen.getByText(/Đáp án tham khảo đúng & Gợi ý sửa:/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Đáp án đúng tham khảo: Thiết kế REST API chuẩn/i),
    ).toBeInTheDocument();
  });
});
