import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../../../identity/context/AuthContext';
import type { UserDto } from '../../../identity/types';
import { AiCareerAssistantPage } from '../AiCareerAssistantPage';
import * as chatApi from '../api';
import * as publicJobsApi from '../../../publicJobs';
import type { AiQuotaStatus, ChatConversation, ChatMessage } from '../types';

vi.mock('../api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api')>();
  return {
    ...actual,
    listConversations: vi.fn(),
    createConversation: vi.fn(),
    getConversationMessages: vi.fn(),
    streamConversationMessage: vi.fn(),
  };
});

vi.mock('../../../publicJobs', () => ({
  searchPublicJobs: vi.fn(),
}));

const candidateUser: UserDto = {
  id: 10,
  email: 'candidate@rikkei.vn',
  fullName: 'Nguyen Van An',
  role: 'CANDIDATE',
  companyId: null,
  status: 'ACTIVE',
  mustChangePassword: false,
};

function makeQuota(overrides: Partial<AiQuotaStatus> = {}): AiQuotaStatus {
  return {
    usedToday: 5,
    dailyLimit: 30,
    remainingToday: 25,
    resetAt: '2026-12-24T00:00:00Z',
    aiEnabled: true,
    provider: 'mock',
    ...overrides,
  };
}

function makeConversation(overrides: Partial<ChatConversation> = {}): ChatConversation {
  const quota = overrides.quota ?? makeQuota();
  return {
    id: 1,
    title: 'Định hướng Java Backend',
    mode: 'CAREER',
    jobId: null,
    jobTitle: null,
    companyName: null,
    practiceId: null,
    practiceStatus: null,
    overallScore: null,
    answeredCount: null,
    totalQuestions: null,
    createdAt: '2026-12-23T09:00:00Z',
    updatedAt: '2026-12-23T09:00:00Z',
    ...overrides,
    quota,
  };
}

function renderPage() {
  return render(
    <AuthProvider initialToken="jwt-token" initialUser={candidateUser}>
      <MemoryRouter initialEntries={['/candidate/ai']}>
        <AiCareerAssistantPage />
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('AiCareerAssistantPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays dynamic quota read from backend (not hardcoded 30) and empty state', async () => {
    vi.mocked(chatApi.listConversations).mockResolvedValue({
      items: [],
      quota: makeQuota({ usedToday: 5, dailyLimit: 15, remainingToday: 10 }),
    });

    renderPage();

    expect(await screen.findByText('Bạn còn 10/15 lượt sử dụng hôm nay')).toBeInTheDocument();
    expect(screen.getByText('Chưa có cuộc hội thoại nào')).toBeInTheDocument();
  });

  it('starts a CAREER conversation from starter prompt, streams SSE markdown chunks, and supports stopping', async () => {
    const emptyQuota = makeQuota({ usedToday: 0, dailyLimit: 30, remainingToday: 30 });
    const updatedQuota = makeQuota({ usedToday: 1, dailyLimit: 30, remainingToday: 29 });
    const createdConversation = makeConversation({
      id: 42,
      title: 'Cuộc hội thoại mới',
      quota: emptyQuota,
    });

    vi.mocked(chatApi.listConversations).mockResolvedValue({ items: [], quota: emptyQuota });
    vi.mocked(chatApi.createConversation).mockResolvedValue(createdConversation);
    vi.mocked(chatApi.getConversationMessages).mockResolvedValue({
      conversation: createdConversation,
      messages: [],
      practice: null,
      quota: emptyQuota,
    });

    let resolveStream!: (val: null) => void;
    vi.mocked(chatApi.streamConversationMessage).mockImplementation(
      async (_conversationId, content, callbacks) => {
        const userMsg: ChatMessage = {
          id: 101,
          conversationId: 42,
          role: 'USER',
          content,
          tokens: 12,
          createdAt: '2026-12-23T09:05:00Z',
        };
        callbacks?.onUserMessage?.(userMsg);
        callbacks?.onDelta?.('## Lộ trình Java Backend\n\n- **Spring Boot**\n\n');
        callbacks?.onDelta?.('| Kỹ năng | Mức độ |\n|---|---|\n| Java | Cốt lõi |');

        return new Promise((resolve) => {
          resolveStream = resolve;
          callbacks?.signal?.addEventListener('abort', () => {
            resolve(null);
          });
        });
      },
    );

    renderPage();

    const starterBtn = await screen.findByRole('button', {
      name: 'Mình nên học gì để làm Java Backend Developer?',
    });
    fireEvent.click(starterBtn);

    await waitFor(() => {
      expect(chatApi.createConversation).toHaveBeenCalledWith({ mode: 'CAREER' });
    });
    expect(await screen.findByTestId('ai-streaming-bubble')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 4, name: 'Lộ trình Java Backend' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();

    // The running stream owns this history: no competing fetch, and no switching away from it.
    expect(chatApi.getConversationMessages).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { current: true })).toBeDisabled();

    const stopBtn = screen.getByRole('button', { name: 'Dừng trả lời' });
    fireEvent.click(stopBtn);
    expect(
      await screen.findByText('Đã dừng tạo câu trả lời theo yêu cầu của bạn.'),
    ).toBeInTheDocument();

    // Complete second message normally and update quota dynamically
    vi.mocked(chatApi.streamConversationMessage).mockImplementationOnce(
      async (_conversationId, content, callbacks) => {
        const userMsg: ChatMessage = {
          id: 102,
          conversationId: 42,
          role: 'USER',
          content,
          tokens: 10,
          createdAt: '2026-12-23T09:06:00Z',
        };
        const assistantMsg: ChatMessage = {
          id: 103,
          conversationId: 42,
          role: 'ASSISTANT',
          content: '```java\nSystem.out.println("Hello");\n```',
          tokens: 20,
          createdAt: '2026-12-23T09:06:05Z',
        };
        const payload = {
          userMessage: userMsg,
          assistantMessage: assistantMsg,
          conversation: { ...createdConversation, quota: updatedQuota },
          practice: null,
          quota: updatedQuota,
        };
        callbacks?.onDone?.(payload);
        return payload;
      },
    );

    const textarea = screen.getByLabelText('Nội dung câu hỏi');
    fireEvent.change(textarea, { target: { value: 'Ví dụ Java' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi tin nhắn' }));

    expect(await screen.findByText('Bạn còn 29/30 lượt sử dụng hôm nay')).toBeInTheDocument();
    resolveStream?.(null);
  });

  it('allows switching to INTERVIEW tab, picking a JD, and starting AI-03 practice conversation', async () => {
    const quota = makeQuota();
    vi.mocked(chatApi.listConversations).mockResolvedValue({ items: [], quota });
    vi.mocked(publicJobsApi.searchPublicJobs).mockResolvedValue({
      items: [
        {
          id: 77,
          title: 'Java Backend Intern',
          companyId: 5,
          companyName: 'Rikkei Soft',
          companyLogoUrl: null,
          location: 'Hà Nội',
          salaryRange: '6 - 8 triệu',
          deadline: '2026-12-31',
          createdAt: '2026-12-20T00:00:00Z',
          requiredSkills: [],
        },
      ],
      page: 1,
      size: 50,
      totalItems: 1,
      totalPages: 1,
    });

    const interviewConversation = makeConversation({
      id: 88,
      title: 'Phỏng vấn thử: Java Backend Intern',
      mode: 'INTERVIEW',
      jobId: 77,
      jobTitle: 'Java Backend Intern',
      companyName: 'Rikkei Soft',
      practiceId: 901,
      practiceStatus: 'IN_PROGRESS',
      answeredCount: 0,
      totalQuestions: 5,
      quota,
    });
    vi.mocked(chatApi.createConversation).mockResolvedValue(interviewConversation);
    vi.mocked(chatApi.getConversationMessages).mockResolvedValue({
      conversation: interviewConversation,
      messages: [
        {
          id: 201,
          conversationId: 88,
          role: 'ASSISTANT',
          content: 'Câu hỏi 1/5: Hãy giới thiệu về Spring Boot.',
          tokens: 0,
          createdAt: '2026-12-23T10:00:00Z',
        },
      ],
      practice: null,
      quota,
    });

    renderPage();

    fireEvent.click(await screen.findByRole('tab', { name: /Luyện phỏng vấn/i }));
    const jobMatches = await screen.findAllByText('Java Backend Intern — Rikkei Soft');
    expect(jobMatches.length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu luyện phỏng vấn/i }));

    await waitFor(() => {
      expect(chatApi.createConversation).toHaveBeenCalledWith({ mode: 'INTERVIEW', jobId: 77 });
    });
    expect(
      await screen.findByText('Câu hỏi 1/5: Hãy giới thiệu về Spring Boot.'),
    ).toBeInTheDocument();
  });

  it('disables composer and shows reset time when daily quota is exhausted', async () => {
    const exhaustedQuota = makeQuota({
      usedToday: 30,
      dailyLimit: 30,
      remainingToday: 0,
      resetAt: '2026-12-24T00:00:00Z',
    });
    vi.mocked(chatApi.listConversations).mockResolvedValue({
      items: [makeConversation({ quota: exhaustedQuota })],
      quota: exhaustedQuota,
    });
    vi.mocked(chatApi.getConversationMessages).mockResolvedValue({
      conversation: makeConversation({ quota: exhaustedQuota }),
      messages: [],
      practice: null,
      quota: exhaustedQuota,
    });

    renderPage();

    expect(await screen.findByText('Bạn còn 0/30 lượt sử dụng hôm nay')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('30/30');
    expect(screen.getByLabelText('Nội dung câu hỏi')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Gửi tin nhắn' })).toBeDisabled();
  });
});
