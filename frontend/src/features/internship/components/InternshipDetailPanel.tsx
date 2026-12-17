import React, { useEffect, useId, useState } from 'react';
import { ApiError } from '../../../shared/api/auth';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { formatDisplayDate } from '../../../shared/utils/dateFormat';
import { fetchCandidateInternshipDetail } from '../api/candidateInternships';
import type {
  InternshipDetail,
  InternshipMentorComment,
  InternshipTask,
  WeeklyAcceptedTask,
} from '../types';
import { WeeklyTasksChart } from './WeeklyTasksChart';

export interface InternshipDetailContentData {
  readonly acceptedTaskCount: number;
  readonly averageAcceptedScore: number | null;
  readonly finalScore: number | null;
  readonly inProgress: boolean;
  readonly weeklyAcceptedTasks: readonly WeeklyAcceptedTask[];
  readonly tasks: readonly InternshipTask[];
  readonly mentorComments: readonly InternshipMentorComment[];
}

export interface InternshipDetailContentProps {
  readonly detail: InternshipDetailContentData;
  readonly subHeadingLevel?: 3 | 4;
  readonly showSummaryMetrics?: boolean;
  readonly nestedInWell?: boolean;
}

export interface InternshipDetailPanelProps {
  readonly userId: number;
  readonly internshipId: number;
  readonly headingLevel?: 3 | 4;
  readonly onClose: () => void;
}

const formatScore = (value: number | null | undefined): string =>
  value == null || !Number.isFinite(value) ? '—' : `${value.toFixed(2)}/10`;

const formatTaskScore = (value: number | null | undefined): string =>
  value == null || !Number.isFinite(value) ? 'Chưa chấm' : `${value.toFixed(1)}/10`;

export const InternshipDetailContent: React.FC<InternshipDetailContentProps> = ({
  detail,
  subHeadingLevel = 4,
  showSummaryMetrics = true,
  nestedInWell = false,
}) => {
  const SubHeadingTag = subHeadingLevel === 3 ? 'h3' : 'h4';
  const isInProgress = detail.inProgress || detail.finalScore == null;
  const tasks = Array.isArray(detail.tasks) ? detail.tasks : [];
  const weeklyTasks = Array.isArray(detail.weeklyAcceptedTasks) ? detail.weeklyAcceptedTasks : [];
  const mentorComments = Array.isArray(detail.mentorComments) ? detail.mentorComments : [];

  return (
    <div className="rj-stack-md">
      {showSummaryMetrics &&
        (nestedInWell ? (
          <dl className="rj-spec-dl">
            <div className="rj-spec-row">
              <dt>Task nghiệm thu</dt>
              <dd className="rj-mono rj-tabular-nums">{detail.acceptedTaskCount}</dd>
            </div>
            <div className="rj-spec-row">
              <dt>Điểm trung bình task</dt>
              <dd className="rj-mono rj-tabular-nums">
                {formatScore(detail.averageAcceptedScore)}
              </dd>
            </div>
            <div className="rj-spec-row">
              <dt>Điểm cuối kỳ</dt>
              <dd className="rj-mono rj-tabular-nums">
                {isInProgress ? 'Đang thực tập' : formatScore(detail.finalScore)}
              </dd>
            </div>
          </dl>
        ) : (
          <dl className="rj-metrics-strip rj-mb-0">
            <div className="rj-fact-box">
              <Icon name="check-circle" size={18} className="rj-fact-icon" />
              <div>
                <dt className="rj-fact-label">Task nghiệm thu</dt>
                <dd className="rj-fact-value rj-mono rj-tabular-nums">
                  {detail.acceptedTaskCount}
                </dd>
              </div>
            </div>

            <div className="rj-fact-box">
              <Icon name="award" size={18} className="rj-fact-icon" />
              <div>
                <dt className="rj-fact-label">Điểm trung bình task</dt>
                <dd className="rj-fact-value rj-mono rj-tabular-nums">
                  {formatScore(detail.averageAcceptedScore)}
                </dd>
              </div>
            </div>

            <div className="rj-fact-box">
              <Icon name="badge-check" size={18} className="rj-fact-icon" />
              <div>
                <dt className="rj-fact-label">Điểm cuối kỳ</dt>
                <dd className="rj-fact-value rj-mono rj-tabular-nums">
                  {isInProgress ? (
                    <span className="rj-badge rj-badge-info">Đang thực tập</span>
                  ) : (
                    formatScore(detail.finalScore)
                  )}
                </dd>
              </div>
            </div>
          </dl>
        ))}

      <WeeklyTasksChart
        weeks={weeklyTasks}
        headingLevel={subHeadingLevel}
        nestedInWell={nestedInWell}
      />

      <section className="rj-stack-xs">
        <SubHeadingTag className="rj-role-card-title">Danh sách task đã nghiệm thu</SubHeadingTag>

        {tasks.length === 0 ? (
          <EmptyState
            compact
            icon="file-check"
            headingLevel="none"
            title="Chưa có task được nghiệm thu"
            description="Các task được nghiệm thu từ hệ thống đào tạo sẽ hiển thị tại đây."
          />
        ) : (
          <div className="rj-table-wrap">
            <table className="rj-data-table rj-data-table--compact">
              <thead>
                <tr>
                  <th scope="col">Task</th>
                  <th scope="col" className="is-numeric">
                    Điểm
                  </th>
                  <th scope="col">Ngày nghiệm thu</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((task) => {
                  const hasScore =
                    task.acceptedScore !== null &&
                    task.acceptedScore !== undefined &&
                    Number.isFinite(task.acceptedScore);
                  const passed = hasScore && task.acceptedScore! >= 5;
                  return (
                    <tr key={task.id}>
                      <td>{task.title}</td>
                      <td className="is-numeric">
                        <span
                          className={`rj-badge rj-tabular-nums ${hasScore ? (passed ? 'rj-badge-success' : 'rj-badge-warning') : 'rj-badge-neutral'}`}
                        >
                          {formatTaskScore(task.acceptedScore)}
                        </span>
                      </td>
                      <td className="rj-tabular-nums">
                        {formatDisplayDate(task.acceptedAt, 'Chưa nghiệm thu')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rj-divider-top rj-stack-xs">
        <SubHeadingTag className="rj-role-card-title">Nhận xét mentor</SubHeadingTag>

        {mentorComments.length === 0 ? (
          <p className="rj-role-card-desc rj-mb-0">Chưa có nhận xét mentor được gửi.</p>
        ) : (
          <ul className="rj-list-reset rj-stack-2">
            {mentorComments.map((comment) => (
              <li
                key={comment.evaluationId}
                className={`${nestedInWell ? 'rj-divider-top' : 'rj-surface-card--inset'} rj-stack-xs`}
              >
                <div className="rj-row-between">
                  <strong>{comment.mentorName || `Mentor #${comment.mentorId}`}</strong>
                  {comment.submittedAt && (
                    <span className="rj-fact-label rj-tabular-nums">
                      Gửi ngày {formatDisplayDate(comment.submittedAt)}
                    </span>
                  )}
                </div>
                <p className="rj-cmd-sub rj-mb-0">
                  {comment.overallComment?.trim() || 'Không có nhận xét chi tiết.'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export const InternshipDetailPanel: React.FC<InternshipDetailPanelProps> = ({
  userId,
  internshipId,
  headingLevel = 3,
  onClose,
}) => {
  const titleId = useId();
  const [detail, setDetail] = useState<InternshipDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const HeadingTag = headingLevel === 4 ? 'h4' : 'h3';
  const subHeadingLevel = 4;

  useEffect(() => {
    const controller = new AbortController();

    const load = async () => {
      try {
        setLoading(true);
        setError(null);
        const result = await fetchCandidateInternshipDetail(
          userId,
          internshipId,
          controller.signal,
        );

        if (!controller.signal.aborted) {
          setDetail(result);
        }
      } catch (cause: unknown) {
        if (controller.signal.aborted || (cause instanceof Error && cause.name === 'AbortError')) {
          return;
        }
        const message =
          cause instanceof ApiError || cause instanceof Error
            ? cause.message
            : 'Không thể tải chi tiết đợt thực tập.';
        setError(message.replace(/^Lỗi:\s*/i, ''));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => controller.abort();
  }, [userId, internshipId, retryKey]);

  return (
    <section className="rj-surface-card rj-stack-md" aria-labelledby={titleId}>
      <div className="rj-row-between rj-items-start">
        <div className="rj-stack-xs rj-min-w-0">
          <div className="rj-row">
            <span className="rj-badge rj-badge-success">
              <Icon name="badge-check" size={14} />
              <span>Đã xác thực từ lms-pm</span>
            </span>
            {detail && (detail.inProgress || detail.finalScore == null) && (
              <span className="rj-badge rj-badge-info">Đang thực tập</span>
            )}
          </div>
          <HeadingTag id={titleId} className="rj-section-title-heading">
            {detail?.batchName || detail?.batchId || 'Chi tiết kết quả thực tập IOC'}
          </HeadingTag>
        </div>

        <button
          type="button"
          className="rj-btn rj-btn-ghost rj-btn-sm"
          onClick={onClose}
          aria-label="Đóng chi tiết đợt thực tập"
        >
          <Icon name="x" size={16} />
          <span>Đóng</span>
        </button>
      </div>

      {loading ? (
        <ListSkeleton variant="card" count={2} label="Đang tải chi tiết đợt thực tập..." />
      ) : error ? (
        <ErrorState
          headingLevel="none"
          message={error}
          onRetry={() => setRetryKey((key) => key + 1)}
        />
      ) : detail ? (
        <InternshipDetailContent detail={detail} subHeadingLevel={subHeadingLevel} />
      ) : null}
    </section>
  );
};

export default InternshipDetailPanel;
