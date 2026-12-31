import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { Select } from '../../../shared/components/Select';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import { searchPublicJobs, type PublicJobSummary } from '../../publicJobs';
import {
  createConversation,
  getConversationMessages,
  listConversations,
  mapAiChatError,
  streamConversationMessage,
} from './api';
import './aiChat.css';
import { ChatMarkdownRenderer } from './ChatMarkdownRenderer';
import type { AiQuotaStatus, ChatConversation, ChatConversationMode, ChatMessage } from './types';

const SUGGESTED_QUESTIONS: readonly string[] = [
  'Mình nên học gì để làm Java Backend Developer?',
  'Lộ trình học Spring Boot cho người mới bắt đầu như thế nào?',
  'Những kỹ năng cần có của một Backend Developer là gì?',
  'Mình nên chuẩn bị gì để ứng tuyển vị trí Fresher?',
  'Làm thế nào để viết CV cho vị trí thực tập sinh IT?',
  'Mình nên học những kiến thức gì để trở thành Software Engineer?',
];

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatResetTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function sortConversationsNewest(items: readonly ChatConversation[]): ChatConversation[] {
  return [...items].sort((a, b) => {
    const timeDiff = new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    if (!Number.isNaN(timeDiff) && timeDiff !== 0) {
      return timeDiff;
    }
    return b.id - a.id;
  });
}

function upsertConversation(
  list: readonly ChatConversation[],
  updated: ChatConversation,
): ChatConversation[] {
  const filtered = list.filter((item) => item.id !== updated.id);
  return sortConversationsNewest([updated, ...filtered]);
}

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

export const AiCareerAssistantPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ChatConversationMode>('CAREER');
  const [conversations, setConversations] = useState<readonly ChatConversation[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<readonly ChatMessage[]>([]);
  const [quota, setQuota] = useState<AiQuotaStatus | null>(null);

  const [loadingConversations, setLoadingConversations] = useState(true);
  const [conversationsError, setConversationsError] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);

  const [jobs, setJobs] = useState<readonly PublicJobSummary[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<string>('');

  const [creatingConversation, setCreatingConversation] = useState(false);
  const [inputText, setInputText] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const [streaming, setStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [conversationsReloadSeq, setConversationsReloadSeq] = useState(0);

  const streamAbortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const selectSeqRef = useRef(0);
  const nextTempIdRef = useRef(-1);
  // Conversation created by the composer itself: its history is owned by the running stream.
  const skipHistoryLoadRef = useRef<number | null>(null);

  const selectedConversation = useMemo(
    () => conversations.find((c) => c.id === selectedConversationId) ?? null,
    [conversations, selectedConversationId],
  );

  const selectedJob = useMemo(
    () => jobs.find((j) => String(j.id) === selectedJobId) ?? null,
    [jobs, selectedJobId],
  );

  // Initial load of conversation history + AI-05 quota
  useEffect(() => {
    const controller = new AbortController();
    listConversations(controller.signal)
      .then((res) => {
        if (controller.signal.aborted) {
          return;
        }
        const sorted = sortConversationsNewest(res.items);
        setConversations(sorted);
        setQuota(res.quota);
        setConversationsError(null);
        setLoadingConversations(false);
        if (sorted.length > 0) {
          setSelectedConversationId((prev) => prev ?? sorted[0].id);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setConversationsError(mapAiChatError(err));
        setLoadingConversations(false);
      });
    return () => controller.abort();
  }, [conversationsReloadSeq]);

  // Load messages when active conversation changes
  useEffect(() => {
    if (!selectedConversationId) {
      return;
    }
    if (skipHistoryLoadRef.current === selectedConversationId) {
      skipHistoryLoadRef.current = null;
      return;
    }
    const controller = new AbortController();
    const seq = ++selectSeqRef.current;

    getConversationMessages(selectedConversationId, controller.signal)
      .then((res) => {
        if (controller.signal.aborted || seq !== selectSeqRef.current) {
          return;
        }
        setMessages(res.messages);
        setQuota(res.quota);
        setConversations((prev) => upsertConversation(prev, res.conversation));
        setMessagesError(null);
        setLoadingMessages(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err) || seq !== selectSeqRef.current) {
          return;
        }
        setMessagesError(mapAiChatError(err));
        setLoadingMessages(false);
      });
    return () => controller.abort();
  }, [selectedConversationId]);

  // Load open JDs when user enters Luyện phỏng vấn tab
  useEffect(() => {
    if (activeTab !== 'INTERVIEW' || jobs.length > 0) {
      return;
    }
    const controller = new AbortController();
    searchPublicJobs({ page: 1, size: 50, sort: 'newest' }, controller.signal)
      .then((page) => {
        if (controller.signal.aborted) {
          return;
        }
        setJobs(page.items);
        if (page.items.length > 0) {
          setSelectedJobId((prev) => prev || String(page.items[0].id));
        }
        setJobsError(null);
        setLoadingJobs(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setJobsError('Không thể tải danh sách tin tuyển dụng đang mở.');
        setLoadingJobs(false);
      });
    return () => controller.abort();
  }, [activeTab, jobs.length]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages.length, streamingContent]);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
    };
  }, []);

  const quotaExhausted = quota !== null && quota.remainingToday <= 0;
  const aiDisabled = quota !== null && !quota.aiEnabled;
  const isInterviewDone =
    selectedConversation?.mode === 'INTERVIEW' && selectedConversation.practiceStatus === 'DONE';
  const lowQuotaWarning = quota !== null && !quotaExhausted && quota.remainingToday <= 5;

  const handleCreateCareerConversation = async () => {
    if (creatingConversation || streaming) {
      return;
    }
    setCreatingConversation(true);
    setActionError(null);
    try {
      const created = await createConversation({ mode: 'CAREER' });
      setQuota(created.quota);
      setConversations((prev) => upsertConversation(prev, created));
      setSelectedConversationId(created.id);
      setMessages([]);
      setActiveTab('CAREER');
    } catch (err: unknown) {
      setActionError(mapAiChatError(err));
    } finally {
      setCreatingConversation(false);
    }
  };

  const handleStartInterviewConversation = async () => {
    if (creatingConversation || streaming) {
      return;
    }
    const parsedJobId = Number(selectedJobId);
    if (!Number.isInteger(parsedJobId) || parsedJobId <= 0) {
      setActionError('Vui lòng chọn một tin tuyển dụng trước khi bắt đầu luyện phỏng vấn.');
      return;
    }
    setCreatingConversation(true);
    setActionError(null);
    try {
      const created = await createConversation({ mode: 'INTERVIEW', jobId: parsedJobId });
      setQuota(created.quota);
      setConversations((prev) => upsertConversation(prev, created));
      setSelectedConversationId(created.id);
    } catch (err: unknown) {
      setActionError(mapAiChatError(err));
    } finally {
      setCreatingConversation(false);
    }
  };

  const handleStopStreaming = () => {
    if (!streaming || !streamAbortRef.current) {
      return;
    }
    streamAbortRef.current.abort();
    streamAbortRef.current = null;
    setStreaming(false);
    setStreamingContent('');
    setActionError('Đã dừng tạo câu trả lời theo yêu cầu của bạn.');
  };

  const dispatchMessage = async (rawContent: string) => {
    const trimmed = rawContent.trim();
    if (!trimmed) {
      setActionError('Vui lòng nhập nội dung câu hỏi trước khi gửi.');
      return;
    }
    if (streaming || creatingConversation) {
      return;
    }
    if (quotaExhausted) {
      setActionError(
        `Bạn đã hết lượt sử dụng hôm nay (${quota.dailyLimit}/${quota.dailyLimit}). Hạn mức sẽ làm mới lúc ${formatResetTime(quota.resetAt)}.`,
      );
      return;
    }
    if (aiDisabled) {
      setActionError('Trợ lý AI đang tạm tắt bởi quản trị viên. Vui lòng thử lại sau.');
      return;
    }

    setActionError(null);
    let targetConversation = selectedConversation;

    if (!targetConversation) {
      if (activeTab === 'INTERVIEW') {
        setActionError('Vui lòng chọn JD và nhấn Bắt đầu luyện phỏng vấn trước.');
        return;
      }
      setCreatingConversation(true);
      try {
        targetConversation = await createConversation({ mode: 'CAREER' });
        setQuota(targetConversation.quota);
        setConversations((prev) => upsertConversation(prev, targetConversation!));
        // A history fetch racing the stream could wipe the optimistic message, so skip it.
        skipHistoryLoadRef.current = targetConversation.id;
        setSelectedConversationId(targetConversation.id);
      } catch (err: unknown) {
        setActionError(mapAiChatError(err));
        setCreatingConversation(false);
        return;
      } finally {
        setCreatingConversation(false);
      }
    }

    if (targetConversation.mode === 'INTERVIEW' && targetConversation.practiceStatus === 'DONE') {
      setActionError(
        'Buổi luyện phỏng vấn này đã hoàn thành. Hãy chọn JD để tạo cuộc hội thoại luyện tập mới.',
      );
      return;
    }

    const tempUserId = nextTempIdRef.current;
    nextTempIdRef.current -= 1;
    const optimisticUserMessage: ChatMessage = {
      id: tempUserId,
      conversationId: targetConversation.id,
      role: 'USER',
      content: trimmed,
      tokens: null,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticUserMessage]);
    setInputText('');
    setStreaming(true);
    setStreamingContent('');

    const controller = new AbortController();
    streamAbortRef.current = controller;

    try {
      const donePayload = await streamConversationMessage(targetConversation.id, trimmed, {
        signal: controller.signal,
        onUserMessage: (savedUser) => {
          setMessages((prev) => prev.map((m) => (m.id === tempUserId ? savedUser : m)));
        },
        onDelta: (delta) => {
          setStreamingContent((prev) => prev + delta);
        },
      });

      if (donePayload) {
        setMessages((prev) => {
          const withoutTemp = prev.filter(
            (m) => m.id !== tempUserId && m.id !== donePayload.userMessage.id,
          );
          return [...withoutTemp, donePayload.userMessage, donePayload.assistantMessage];
        });
        setConversations((prev) => upsertConversation(prev, donePayload.conversation));
        setQuota(donePayload.quota);
      }
      setStreamingContent('');
    } catch (err: unknown) {
      if (isAbortError(err)) {
        return;
      }
      setStreamingContent('');
      setActionError(mapAiChatError(err));
      // Refresh quota if 429 occurred
      if (
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        (err as { status?: number }).status === 429
      ) {
        setQuota((prev) =>
          prev ? { ...prev, remainingToday: 0, usedToday: prev.dailyLimit } : prev,
        );
      }
    } finally {
      if (streamAbortRef.current === controller) {
        streamAbortRef.current = null;
      }
      setStreaming(false);
    }
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void dispatchMessage(inputText);
  };

  const handleComposerKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void dispatchMessage(inputText);
    }
  };

  return (
    <RoleHomeLayout
      roleTitle="Ứng viên"
      roleBadgeClass="rj-role-candidate"
      roleIcon="user"
      description="Trò chuyện định hướng nghề nghiệp IT, nhận tư vấn kỹ năng và luyện phỏng vấn thực tế theo JD."
      hideAccountCard
    >
      <div className="ai-chat-page rj-stack-md">
        <div className="ai-chat-header-row">
          <div className="rj-stack-2xs">
            <h1 className="rj-page-title">Trợ lý AI nghề nghiệp</h1>
            <p className="rj-cmd-sub">
              Hỏi đáp lộ trình học tập, viết CV và luyện phỏng vấn theo vị trí tuyển dụng.
            </p>
          </div>

          <div
            data-testid="ai-quota-banner"
            className={[
              'ai-chat-quota-pill',
              quotaExhausted ? 'is-exhausted' : lowQuotaWarning ? 'is-warning' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <Icon name="clock" size={16} />
            <span>
              {quota
                ? `Bạn còn ${quota.remainingToday}/${quota.dailyLimit} lượt sử dụng hôm nay`
                : 'Đang tải hạn mức AI...'}
            </span>
          </div>
        </div>

        <div className="rj-row rj-wrap" role="tablist" aria-label="Chế độ trợ lý AI">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'CAREER'}
            className={`rj-btn rj-btn-sm ${activeTab === 'CAREER' ? 'rj-btn-primary' : 'rj-btn-secondary'}`}
            onClick={() => setActiveTab('CAREER')}
          >
            <Icon name="sparkles" size={15} />
            <span>Hỏi đáp nghề nghiệp</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'INTERVIEW'}
            className={`rj-btn rj-btn-sm ${activeTab === 'INTERVIEW' ? 'rj-btn-primary' : 'rj-btn-secondary'}`}
            onClick={() => {
              if (jobs.length === 0) {
                setLoadingJobs(true);
                setJobsError(null);
              }
              setActiveTab('INTERVIEW');
            }}
          >
            <Icon name="briefcase" size={15} />
            <span>Luyện phỏng vấn</span>
          </button>
        </div>

        {activeTab === 'INTERVIEW' && (
          <section className="rj-surface-card rj-stack-sm" aria-label="Chọn JD luyện phỏng vấn">
            <div className="rj-row-between rj-wrap">
              <div>
                <h2 className="rj-docked-panel-title">Bắt đầu phỏng vấn thử theo tin tuyển dụng</h2>
                <p className="rj-cmd-sub">
                  Sử dụng bộ câu hỏi và cơ chế chấm điểm 3 tiêu chí từ bài luyện phỏng vấn AI-03.
                </p>
              </div>
              <Link to="/candidate/interview-practice" className="rj-link">
                Xem chi tiết AI-03
              </Link>
            </div>

            {loadingJobs ? (
              <ListSkeleton variant="card" count={1} label="Đang tải danh sách tin tuyển dụng..." />
            ) : jobsError ? (
              <ErrorState title="Không thể tải JD" message={jobsError} />
            ) : jobs.length === 0 ? (
              <EmptyState
                compact
                icon="briefcase"
                title="Chưa có tin tuyển dụng đang mở"
                description="Hiện chưa có JD nào đang tuyển để luyện phỏng vấn."
              />
            ) : (
              <div className="rj-stack-sm">
                <div className="rj-row rj-wrap">
                  <div className="rj-field" style={{ flex: '1 1 20rem' }}>
                    <label htmlFor="ai-chat-jd-select" className="rj-label">
                      Chọn vị trí tuyển dụng (JD)
                    </label>
                    <Select
                      id="ai-chat-jd-select"
                      value={selectedJobId}
                      onChange={(e) => setSelectedJobId(e.target.value)}
                    >
                      {jobs.map((job) => (
                        <option key={job.id} value={String(job.id)}>
                          {job.title} — {job.companyName}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <button
                    type="button"
                    className="rj-btn rj-btn-primary"
                    disabled={creatingConversation || streaming || quotaExhausted || aiDisabled}
                    onClick={() => void handleStartInterviewConversation()}
                  >
                    <Icon name="play" size={16} />
                    <span>
                      {creatingConversation ? 'Đang tạo câu hỏi...' : 'Bắt đầu luyện phỏng vấn'}
                    </span>
                  </button>
                </div>

                {selectedJob && (
                  <div className="rj-surface-card--inset rj-stack-2xs">
                    <div className="rj-row-between rj-wrap">
                      <strong>{selectedJob.title}</strong>
                      <span className="rj-badge rj-badge-neutral">{selectedJob.companyName}</span>
                    </div>
                    <p className="rj-cmd-sub">
                      {selectedJob.location || 'Toàn quốc'} ·{' '}
                      {selectedJob.salaryRange || 'Thỏa thuận'}
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {quotaExhausted && quota && (
          <div className="rj-alert rj-alert-danger" role="alert">
            <Icon name="alert-circle" size={16} />
            <span>
              Bạn đã hết lượt sử dụng trợ lý AI hôm nay ({quota.usedToday}/{quota.dailyLimit}). Hạn
              mức sẽ được làm mới lúc {formatResetTime(quota.resetAt)}.
            </span>
          </div>
        )}

        {aiDisabled && (
          <div className="rj-alert rj-alert-warning" role="alert">
            <Icon name="alert-circle" size={16} />
            <span>Trợ lý AI hiện đang được quản trị viên tạm tắt.</span>
          </div>
        )}

        {actionError && (
          <div className="rj-alert rj-alert-danger" role="alert">
            <Icon name="alert-circle" size={16} />
            <span>{actionError}</span>
          </div>
        )}

        <div className="ai-chat-shell">
          <aside className="ai-chat-sidebar" aria-label="Danh sách cuộc hội thoại">
            <div className="ai-chat-sidebar-head">
              <button
                type="button"
                className="rj-btn rj-btn-primary rj-btn-block"
                disabled={creatingConversation || streaming}
                onClick={() => void handleCreateCareerConversation()}
              >
                <Icon name="plus" size={16} />
                <span>Cuộc hội thoại mới</span>
              </button>
            </div>

            <div className="ai-chat-sidebar-list">
              {loadingConversations ? (
                <ListSkeleton variant="card" count={3} label="Đang tải hội thoại..." />
              ) : conversationsError ? (
                <ErrorState
                  title="Lỗi tải danh sách"
                  message={conversationsError}
                  onRetry={() => {
                    setLoadingConversations(true);
                    setConversationsError(null);
                    setConversationsReloadSeq((prev) => prev + 1);
                  }}
                />
              ) : conversations.length === 0 ? (
                <EmptyState
                  compact
                  icon="sparkles"
                  title="Chưa có cuộc hội thoại nào"
                  description="Tạo cuộc hội thoại mới hoặc chọn một câu hỏi gợi ý bên phải để bắt đầu."
                />
              ) : (
                conversations.map((conversation) => {
                  const isActive = conversation.id === selectedConversationId;
                  return (
                    <button
                      key={conversation.id}
                      type="button"
                      className={`rj-btn ai-chat-thread-btn${isActive ? ' is-active' : ''}`}
                      aria-current={isActive ? 'true' : undefined}
                      // Switching mid-stream would render this reply inside another conversation.
                      disabled={streaming}
                      onClick={() => {
                        setActionError(null);
                        if (conversation.id !== selectedConversationId) {
                          setLoadingMessages(true);
                          setMessagesError(null);
                        }
                        setSelectedConversationId(conversation.id);
                      }}
                    >
                      <span className="ai-chat-thread-title">{conversation.title}</span>
                      <div className="rj-row-between rj-wrap" style={{ width: '100%' }}>
                        <span
                          className={`rj-badge ${conversation.mode === 'INTERVIEW' ? 'rj-badge-info' : 'rj-badge-neutral'}`}
                        >
                          {conversation.mode === 'INTERVIEW' ? 'Luyện phỏng vấn' : 'Hỏi đáp'}
                        </span>
                        <span className="rj-cmd-sub rj-tabular-nums">
                          {formatDateTime(conversation.updatedAt)}
                        </span>
                      </div>
                      {conversation.mode === 'INTERVIEW' && conversation.jobTitle && (
                        <span className="rj-cmd-sub">{conversation.jobTitle}</span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          <section className="ai-chat-main" aria-label="Khu vực trò chuyện với AI">
            <div className="ai-chat-main-head">
              {selectedConversation ? (
                <>
                  <div className="rj-stack-2xs">
                    <h2 className="rj-docked-panel-title">{selectedConversation.title}</h2>
                    <span className="rj-cmd-sub">
                      {selectedConversation.mode === 'INTERVIEW'
                        ? `Chế độ: Luyện phỏng vấn (${selectedConversation.jobTitle ?? `JD #${selectedConversation.jobId}`})`
                        : 'Chế độ: Hỏi đáp nghề nghiệp & lộ trình học tập'}
                    </span>
                  </div>
                  <div className="rj-row">
                    <span
                      className={`rj-badge ${selectedConversation.mode === 'INTERVIEW' ? 'rj-badge-info' : 'rj-badge-success'}`}
                    >
                      {selectedConversation.mode === 'INTERVIEW' ? 'Luyện phỏng vấn' : 'Hỏi đáp'}
                    </span>
                    {selectedConversation.mode === 'INTERVIEW' &&
                      selectedConversation.practiceStatus && (
                        <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                          {selectedConversation.answeredCount ?? 0}/
                          {selectedConversation.totalQuestions ?? 5} câu
                          {selectedConversation.overallScore !== null
                            ? ` · ${selectedConversation.overallScore}/10`
                            : ''}
                        </span>
                      )}
                  </div>
                </>
              ) : (
                <div className="rj-stack-2xs">
                  <h2 className="rj-docked-panel-title">Bắt đầu trò chuyện cùng Trợ lý AI</h2>
                  <span className="rj-cmd-sub">
                    Chọn câu hỏi gợi ý bên dưới hoặc tạo cuộc hội thoại mới.
                  </span>
                </div>
              )}
            </div>

            <div
              className="ai-chat-messages"
              data-testid="ai-chat-messages"
              role="log"
              aria-label="Nội dung trò chuyện"
            >
              {loadingMessages ? (
                <ListSkeleton variant="card" count={2} label="Đang tải lịch sử tin nhắn..." />
              ) : messagesError ? (
                <ErrorState title="Không thể tải tin nhắn" message={messagesError} />
              ) : (
                <>
                  {messages.length === 0 && !streaming && (
                    <div className="rj-stack-md">
                      <EmptyState
                        compact
                        icon="sparkles"
                        title="Hỏi đáp nghề nghiệp với AI Career Assistant"
                        description="Mình chỉ hỗ trợ các chủ đề nghề nghiệp, học tập, CV và phỏng vấn dựa trên hồ sơ năng lực của bạn."
                      />

                      <div className="rj-stack-xs">
                        <span className="rj-label">Câu hỏi gợi ý nhanh:</span>
                        <div className="ai-chat-starter-grid">
                          {SUGGESTED_QUESTIONS.map((question) => (
                            <button
                              key={question}
                              type="button"
                              className="rj-btn rj-btn-secondary rj-btn-sm ai-chat-starter-chip"
                              disabled={streaming || quotaExhausted || aiDisabled}
                              onClick={() => void dispatchMessage(question)}
                            >
                              {question}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {messages.map((msg) => {
                    const isUser = msg.role === 'USER';
                    return (
                      <article
                        key={msg.id}
                        className={`ai-chat-bubble ${isUser ? 'ai-chat-bubble--user' : 'ai-chat-bubble--assistant'}`}
                      >
                        <div className="ai-chat-bubble-meta">
                          <strong>{isUser ? 'Bạn' : 'Trợ lý AI nghề nghiệp'}</strong>
                          <span className="rj-tabular-nums">{formatDateTime(msg.createdAt)}</span>
                        </div>
                        {isUser ? (
                          <p className="ai-chat-paragraph">{msg.content}</p>
                        ) : (
                          <ChatMarkdownRenderer content={msg.content} />
                        )}
                      </article>
                    );
                  })}

                  {streaming && (
                    <article
                      className="ai-chat-bubble ai-chat-bubble--assistant"
                      data-testid="ai-streaming-bubble"
                    >
                      <div className="ai-chat-bubble-meta">
                        <strong>Trợ lý AI nghề nghiệp</strong>
                        <span>AI đang suy nghĩ và trả lời...</span>
                      </div>
                      {streamingContent ? (
                        <ChatMarkdownRenderer content={streamingContent} />
                      ) : (
                        <p className="rj-cmd-sub">Đang tạo câu trả lời...</p>
                      )}
                    </article>
                  )}
                </>
              )}
              <div ref={messagesEndRef} />
            </div>

            <form className="ai-chat-composer" onSubmit={handleSubmit} noValidate>
              {selectedConversation?.mode === 'CAREER' && messages.length > 0 && !streaming && (
                <div className="ai-chat-starter-grid">
                  {SUGGESTED_QUESTIONS.slice(0, 3).map((q) => (
                    <button
                      key={`quick-${q}`}
                      type="button"
                      className="rj-btn rj-btn-ghost rj-btn-sm ai-chat-starter-chip"
                      disabled={quotaExhausted || aiDisabled}
                      onClick={() => void dispatchMessage(q)}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}

              <div className="ai-chat-composer-row">
                <textarea
                  aria-label="Nội dung câu hỏi"
                  className="rj-input ai-chat-composer-input"
                  placeholder={
                    quotaExhausted
                      ? 'Bạn đã hết lượt sử dụng AI hôm nay...'
                      : selectedConversation?.mode === 'INTERVIEW'
                        ? 'Nhập câu trả lời phỏng vấn của bạn (Shift+Enter để xuống dòng)...'
                        : 'Đặt câu hỏi về nghề nghiệp, lộ trình học tập hoặc CV...'
                  }
                  value={inputText}
                  disabled={streaming || quotaExhausted || aiDisabled || isInterviewDone}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                />

                {streaming ? (
                  <button
                    type="button"
                    className="rj-btn rj-btn-danger"
                    onClick={handleStopStreaming}
                  >
                    <Icon name="pause" size={16} />
                    <span>Dừng trả lời</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="rj-btn rj-btn-primary"
                    disabled={
                      creatingConversation ||
                      quotaExhausted ||
                      aiDisabled ||
                      isInterviewDone ||
                      !inputText.trim()
                    }
                  >
                    <Icon name="send" size={16} />
                    <span>Gửi tin nhắn</span>
                  </button>
                )}
              </div>
            </form>
          </section>
        </div>
      </div>
    </RoleHomeLayout>
  );
};

export default AiCareerAssistantPage;
