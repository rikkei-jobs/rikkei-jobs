import React, { useEffect, useState } from 'react';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { fetchCandidateInternshipDetail } from '../api/candidateInternships';
import type { InternshipDetail } from '../types';

interface InternshipDetailPanelProps {
  readonly userId: number;
  readonly internshipId: number;
  readonly onClose: () => void;
}

const formatScore = (value: number | null): string =>
  value == null || !Number.isFinite(value) ? '—' : `${value.toFixed(2)}/10`;

const formatDate = (value: string | null): string => {
  if (!value) return '—';

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: 'Asia/Ho_Chi_Minh',
      }).format(date);
};

export const InternshipDetailPanel: React.FC<InternshipDetailPanelProps> = ({
  userId,
  internshipId,
  onClose,
}) => {
  const [detail, setDetail] = useState<InternshipDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const load = async () => {
      try {
        const result = await fetchCandidateInternshipDetail(
          userId,
          internshipId,
          controller.signal,
        );

        if (!controller.signal.aborted) {
          setDetail(result);
          setError(null);
        }
      } catch (cause: unknown) {
        if (!controller.signal.aborted) {
          const message =
            cause instanceof ApiError || cause instanceof Error
              ? cause.message
              : 'Không thể tải chi tiết đợt thực tập.';

          setError(message);
        }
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
    <section
      className="ci-detail-panel rj-surface-card rj-stack-md"
      aria-labelledby="ci-detail-title"
    >
      <div className="rj-row-between">
        <h3 id="ci-detail-title" className="ci-detail-title">
          Danh sách task đã nghiệm thu
        </h3>

        <button
          type="button"
          className="rj-btn rj-btn-ghost"
          onClick={onClose}
        >
          Đóng
        </button>
      </div>

      {loading ? (
        <p role="status" aria-live="polite">
          Đang tải chi tiết đợt thực tập...
        </p>
      ) : error ? (
        <div className="rj-alert rj-alert-danger" role="alert">
          <span>{error}</span>

          <button
            type="button"
            className="rj-btn rj-btn-secondary"
            onClick={() => {
              setLoading(true);
              setRetryKey((key) => key + 1);
            }}
          >
            <Icon name="refresh" size={16} />
            Thử lại
          </button>
        </div>
      ) : detail ? (
        <>
          <dl className="ci-detail-summary">
            <div>
              <dt>Task nghiệm thu</dt>
              <dd>{detail.acceptedTaskCount}</dd>
            </div>

            <div>
              <dt>Điểm trung bình task</dt>
              <dd>{formatScore(detail.averageAcceptedScore)}</dd>
            </div>

            <div>
              <dt>Điểm cuối kỳ</dt>
              <dd>
                {detail.finalScore == null
                  ? 'Đang thực tập'
                  : formatScore(detail.finalScore)}
              </dd>
            </div>
          </dl>

          {detail.acceptedTasks.length === 0 ? (
            <p className="ci-detail-empty">
              Chưa có task được nghiệm thu.
            </p>
          ) : (
            <div className="ip-table-wrap">
              <table className="ip-table">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Điểm</th>
                    <th>Ngày nghiệm thu</th>
                  </tr>
                </thead>

                <tbody>
                  {detail.acceptedTasks.map((task) => (
                    <tr key={task.id}>
                      <td>{task.title}</td>
                      <td>{formatScore(task.acceptedScore)}</td>
                      <td>{formatDate(task.acceptedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="ci-mentor-comment">
            <h4>Nhận xét mentor</h4>

            {detail.mentorComment?.overallComment?.trim() ? (
              <>
                <p>{detail.mentorComment.overallComment}</p>
                <small>
                  Gửi ngày {formatDate(detail.mentorComment.submittedAt)}
                </small>
              </>
            ) : (
              <p>Chưa có nhận xét mentor được gửi.</p>
            )}
          </div>
        </>
      ) : null}
    </section>
  );
};

export default InternshipDetailPanel;