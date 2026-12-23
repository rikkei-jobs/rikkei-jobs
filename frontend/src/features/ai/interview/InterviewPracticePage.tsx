import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { PageHeader } from '../../../shared/components/PageHeader';
import { Pagination } from '../../../shared/components/Pagination';
import { SectionTitle } from '../../../shared/components/SectionTitle';
import { searchPublicJobs, type PublicJobSummary } from '../../publicJobs';
import {
  createInterviewPractice,
  fetchInterviewPractices,
  mapInterviewPracticeError,
} from './api';
import type { InterviewPracticePage as InterviewPracticeHistoryPage } from './types';

type JobsState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'ready'; readonly jobs: readonly PublicJobSummary[] };

type HistoryState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'ready'; readonly page: InterviewPracticeHistoryPage };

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

function formatScore(value: number): string {
  return String(Number(value.toFixed(2)));
}

export const InterviewPracticePage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedJobId = searchParams.get('jobId') ?? '';

  const [jobsState, setJobsState] = useState<JobsState>({ kind: 'loading' });
  const [historyState, setHistoryState] = useState<HistoryState>({ kind: 'loading' });
  const [jobsReloadSeq, setJobsReloadSeq] = useState(0);
  const [historyReloadSeq, setHistoryReloadSeq] = useState(0);
  const [historyPage, setHistoryPage] = useState(1);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [creating, setCreating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      setJobsState({ kind: 'loading' });
      try {
        const result = await searchPublicJobs(
          { page: 1, size: 50, sort: 'newest' },
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setJobsState({ kind: 'ready', jobs: result.items });
        }
      } catch (err: unknown) {
        if (controller.signal.aborted) {
          return;
        }
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        setJobsState({
          kind: 'error',
          message: 'Không thể tải danh sách JD đang mở. Vui lòng thử lại.',
        });
      }
    };
    void run();
    return () => controller.abort();
  }, [jobsReloadSeq]);

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      setHistoryState({ kind: 'loading' });
      try {
        const page = await fetchInterviewPractices(historyPage, 10, controller.signal);
        if (!controller.signal.aborted) {
          setHistoryState({ kind: 'ready', page });
        }
      } catch (err: unknown) {
        if (controller.signal.aborted) {
          return;
        }
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        setHistoryState({
          kind: 'error',
          message: 'Không thể tải lịch sử luyện phỏng vấn. Vui lòng thử lại.',
        });
      }
    };
    void run();
    return () => controller.abort();
  }, [historyPage, historyReloadSeq]);

  const jobs = useMemo(
    () => (jobsState.kind === 'ready' ? jobsState.jobs : []),
    [jobsState],
  );

  const effectiveSelectedJobId = useMemo(() => {
    if (selectedJobId && jobs.some((job) => String(job.id) === selectedJobId)) {
      return selectedJobId;
    }
    if (requestedJobId && jobs.some((job) => String(job.id) === requestedJobId)) {
      return requestedJobId;
    }
    return jobs.length > 0 ? String(jobs[0].id) : '';
  }, [jobs, requestedJobId, selectedJobId]);

  const selectedJob = useMemo(
    () => jobs.find((job) => String(job.id) === effectiveSelectedJobId) ?? null,
    [jobs, effectiveSelectedJobId],
  );

  const handleStart = useCallback(async () => {
    const jobId = Number(effectiveSelectedJobId);
    if (!Number.isInteger(jobId) || jobId <= 0) {
      setActionError('Vui lòng chọn một JD để bắt đầu luyện phỏng vấn.');
      return;
    }
    setCreating(true);
    setActionError(null);
    try {
      const created = await createInterviewPractice(jobId);
      navigate(`/candidate/interview-practice/${created.id}`);
    } catch (err: unknown) {
      setActionError(
        mapInterviewPracticeError(err) || 'Không thể tạo bài luyện phỏng vấn. Vui lòng thử lại.',
      );
    } finally {
      setCreating(false);
    }
  }, [effectiveSelectedJobId, navigate]);

  return (
    <section className="rj-page rj-stack-lg" aria-label="Luyện phỏng vấn với AI theo JD">
      <PageHeader
        headingLevel={1}
        title="Luyện phỏng vấn với AI theo JD"
        subtitle="Chọn một JD đang tuyển, trả lời 5 câu hỏi do AI gợi ý và nhận điểm, nhận xét, gợi ý câu trả lời tốt hơn."
      />

      {actionError && (
        <div className="rj-alert rj-alert-danger" role="alert">
          <Icon name="alert-circle" size={16} aria-hidden />
          <span>
            <strong className="rj-error-state-prefix">Lỗi:</strong> {actionError}
          </span>
        </div>
      )}

      <section className="rj-surface-card rj-stack-md" aria-labelledby="interview-practice-start-heading">
        <SectionTitle
          id="interview-practice-start-heading"
          title="Chọn JD để bắt đầu"
          subtitle="AI sẽ tạo 3 câu hỏi kỹ thuật theo kỹ năng của JD và 2 câu hỏi hành vi."
        />

        {jobsState.kind === 'loading' && (
          <ListSkeleton variant="card" count={2} label="Đang tải danh sách JD đang mở" />
        )}
        {jobsState.kind === 'error' && (
          <ErrorState
            headingLevel={3}
            message={jobsState.message}
            onRetry={() => setJobsReloadSeq((seq) => seq + 1)}
          />
        )}
        {jobsState.kind === 'ready' && jobs.length === 0 && (
          <EmptyState
            headingLevel={3}
            icon="briefcase"
            title="Chưa có JD đang mở"
            description="Hiện chưa có JD nào đang nhận ứng viên để luyện phỏng vấn. Vui lòng thử lại sau."
          />
        )}
        {jobsState.kind === 'ready' && jobs.length > 0 && (
          <div className="rj-stack-sm">
            <div className="rj-form-group">
              <label htmlFor="interview-practice-job-select" className="rj-label">
                Chọn JD (vị trí đang tuyển)
              </label>
              <select
                id="interview-practice-job-select"
                className="rj-input"
                value={effectiveSelectedJobId}
                onChange={(event) => {
                  setSelectedJobId(event.target.value);
                  setActionError(null);
                }}
                disabled={creating}
              >
                <option value="">-- Chọn JD --</option>
                {jobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.title} — {job.companyName}
                  </option>
                ))}
              </select>
            </div>

            {selectedJob && (
              <div className="rj-stack-xs">
                <div className="rj-row rj-min-w-0">
                  <span className="rj-badge rj-badge-neutral">
                    <Icon name="building" size={14} aria-hidden />
                    <span>{selectedJob.companyName}</span>
                  </span>
                  {selectedJob.location && (
                    <span className="rj-badge rj-badge-neutral">
                      <Icon name="map-pin" size={14} aria-hidden />
                      <span>{selectedJob.location}</span>
                    </span>
                  )}
                </div>
                {selectedJob.requiredSkills.length > 0 && (
                  <div className="rj-row rj-min-w-0">
                    {selectedJob.requiredSkills.slice(0, 6).map((skill) => (
                      <span key={skill.skillCode} className="rj-badge rj-badge-brand">
                        {skill.skillName}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="rj-row">
              <button
                type="button"
                className="rj-btn rj-btn-primary"
                onClick={() => void handleStart()}
                disabled={creating || !effectiveSelectedJobId}
              >
                <Icon
                  name={creating ? 'spinner' : 'sparkles'}
                  size={16}
                  className={creating ? 'rj-spin' : undefined}
                  aria-hidden
                />
                <span>{creating ? 'Đang tạo câu hỏi...' : 'Bắt đầu luyện phỏng vấn'}</span>
              </button>
            </div>
          </div>
        )}
      </section>

      <section
        className="rj-surface-card rj-stack-md"
        aria-labelledby="interview-practice-history-heading"
      >
        <SectionTitle
          id="interview-practice-history-heading"
          title="Lịch sử luyện phỏng vấn"
          subtitle="Mở lại bài đã làm để xem đủ câu hỏi, câu trả lời, điểm, nhận xét và gợi ý."
        />

        {historyState.kind === 'loading' && (
          <ListSkeleton variant="card" count={2} label="Đang tải lịch sử luyện phỏng vấn" />
        )}
        {historyState.kind === 'error' && (
          <ErrorState
            headingLevel={3}
            message={historyState.message}
            onRetry={() => setHistoryReloadSeq((seq) => seq + 1)}
          />
        )}
        {historyState.kind === 'ready' && historyState.page.items.length === 0 && (
          <EmptyState
            headingLevel={3}
            icon="sparkles"
            title="Bạn chưa luyện phỏng vấn lần nào"
            description="Chọn một JD ở phía trên để bắt đầu bài luyện phỏng vấn đầu tiên."
          />
        )}
        {historyState.kind === 'ready' && historyState.page.items.length > 0 && (
          <>
            <ul className="rj-list-reset rj-stack-sm">
              {historyState.page.items.map((item) => (
                <li key={item.id} className="rj-surface-card--inset rj-stack-xs">
                  <div className="rj-row-between">
                    <div className="rj-min-w-0">
                      <strong>{item.jobTitle}</strong>
                      <p className="rj-form-hint">
                        {item.companyName ? `${item.companyName} · ` : ''}
                        {formatDateTime(item.createdAt)}
                      </p>
                    </div>
                    <span
                      className={
                        item.status === 'DONE'
                          ? 'rj-badge rj-badge-success'
                          : 'rj-badge rj-badge-warning'
                      }
                    >
                      <Icon
                        name={item.status === 'DONE' ? 'check-circle' : 'clock'}
                        size={14}
                        aria-hidden
                      />
                      <span>{item.status === 'DONE' ? 'Hoàn thành' : 'Đang làm'}</span>
                    </span>
                  </div>
                  <div className="rj-row-between">
                    <div className="rj-row">
                      <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                        {item.answeredCount}/{item.totalQuestions} câu
                      </span>
                      {item.overallScore !== null && (
                        <span className="rj-badge rj-badge-success rj-tabular-nums">
                          Điểm: {formatScore(item.overallScore)}/10
                        </span>
                      )}
                    </div>
                    <Link
                      to={`/candidate/interview-practice/${item.id}`}
                      className="rj-btn rj-btn-secondary rj-btn-sm"
                    >
                      <span>{item.status === 'DONE' ? 'Xem lại' : 'Tiếp tục'}</span>
                      <Icon name="arrow-right" size={16} aria-hidden />
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
            <Pagination
              currentPage={historyState.page.page}
              totalPages={historyState.page.totalPages}
              totalItems={historyState.page.totalItems}
              onPageChange={setHistoryPage}
              ariaLabel="Phân trang lịch sử luyện phỏng vấn"
            />
          </>
        )}
      </section>
    </section>
  );
};

export default InterviewPracticePage;
