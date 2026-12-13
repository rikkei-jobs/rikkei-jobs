import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  fetchCompanyInternDetail,
  type CompanyInternDetail,
  type CompanyInternshipDetail,
} from '../api/internshipPlacementApi';
import '../styles/internshipPlacement.css';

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

const InternshipProgress: React.FC<{
  readonly item: CompanyInternshipDetail;
}> = ({ item }) => {
  const detail = item.internship;

  if (!detail) {
    return (
      <section className="ip-detail-internship ip-panel">
        <header className="ip-detail-section-header">
          <div>
            <h2>{item.batchId}</h2>
            <p>{item.jobTitle}</p>
          </div>

          <span className="ip-status-progress">Đang thực tập</span>
        </header>

        <p className="ip-state">
          Đợt thực tập chưa có điểm cuối kỳ và đang chờ đồng bộ dữ liệu từ
          LMS-PM. Tiến độ, task và điểm sẽ hiển thị sau khi có dữ liệu.
        </p>
      </section>
    );
  }

  const maxWeeklyTasks = Math.max(
    1,
    ...detail.weeklyAcceptedTasks.map((week) => week.taskCount),
  );

  return (
    <section className="ip-detail-internship ip-panel">
      <header className="ip-detail-section-header">
        <div>
          <h2>{detail.batchName || detail.batchId}</h2>
          <p>{item.jobTitle}</p>
        </div>

        <span
          className={
            detail.finalScore == null
              ? 'ip-status-progress'
              : 'ip-status-complete'
          }
        >
          {detail.finalScore == null
            ? 'Đang thực tập'
            : `Điểm cuối kỳ ${formatScore(detail.finalScore)}`}
        </span>
      </header>

      <dl className="ip-detail-meta">
        <div>
          <dt>Mã đợt</dt>
          <dd>{detail.batchId}</dd>
        </div>

        <div>
          <dt>Đề tài</dt>
          <dd>{detail.topicName || 'Chưa cập nhật'}</dd>
        </div>

        <div>
          <dt>Nhóm</dt>
          <dd>{detail.groupName || 'Chưa phân nhóm'}</dd>
        </div>

        <div>
          <dt>Mentor</dt>
          <dd>{detail.mentorEmail || 'Chưa phân công'}</dd>
        </div>

        <div>
          <dt>Thời gian</dt>
          <dd>
            {formatDate(detail.startDate)} – {formatDate(detail.endDate)}
          </dd>
        </div>

        <div>
          <dt>Điểm trung bình task</dt>
          <dd>{formatScore(detail.averageAcceptedScore)}</dd>
        </div>

        <div>
          <dt>Task nghiệm thu</dt>
          <dd>{detail.acceptedTaskCount}</dd>
        </div>
      </dl>

      <section
        className="ip-weekly-chart"
        aria-labelledby={`ip-weekly-${detail.id}`}
      >
        <h3 id={`ip-weekly-${detail.id}`}>
          Số task nghiệm thu theo tuần
        </h3>

        {detail.weeklyAcceptedTasks.length === 0 ? (
          <p className="ip-state">
            Chưa có task được nghiệm thu theo tuần.
          </p>
        ) : (
          <div className="ip-weekly-bars">
            {detail.weeklyAcceptedTasks.map((week) => (
              <div className="ip-week-row" key={week.weekStart}>
                <time dateTime={week.weekStart}>
                  {formatDate(week.weekStart)}
                </time>

                <div
                  className="ip-week-track"
                  role="img"
                  aria-label={`${week.taskCount} task nghiệm thu trong tuần bắt đầu ${formatDate(week.weekStart)}`}
                >
                  <span
                    className="ip-week-bar"
                    style={{
                      width: `${(week.taskCount / maxWeeklyTasks) * 100}%`,
                    }}
                  />
                </div>

                <strong>{week.taskCount}</strong>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="ip-detail-tasks">
        <h3>Danh sách task đã nghiệm thu</h3>

        {detail.acceptedTasks.length === 0 ? (
          <p className="ip-state">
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
      </section>

      <section className="ip-mentor-comment">
        <h3>Nhận xét mentor</h3>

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
      </section>
    </section>
  );
};

export const CompanyInternDetailPage: React.FC = () => {
  const { userId: rawUserId } = useParams<{ userId: string }>();
  const userId = Number(rawUserId);

  const [detail, setDetail] = useState<CompanyInternDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const invalidUserId = !Number.isSafeInteger(userId) || userId <= 0;

  useEffect(() => {
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return;
    }

    const controller = new AbortController();

    const load = async () => {
      try {
        const result = await fetchCompanyInternDetail(
          userId,
          controller.signal,
        );

        if (!controller.signal.aborted) {
          setDetail(result);
          setError(null);
        }
      } catch (cause: unknown) {
        if (!controller.signal.aborted) {
          setError(
            cause instanceof Error
              ? cause.message
              : 'Không thể tải chi tiết thực tập sinh.',
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => controller.abort();
  }, [userId, retryKey]);

  return (
    <RoleHomeLayout
      roleTitle="HR"
      roleBadgeClass="rj-role-hr"
      roleIcon="building"
      density="dense"
      hideAccountCard
    >
      <main className="ip-page">
        <Link to="/hr/interns" className="rj-btn rj-btn-ghost">
          Quay lại danh sách thực tập sinh
        </Link>

        <header className="ip-page-header">
          <div>
            <h1 className="rj-page-title">
              {detail?.fullName || `Thực tập sinh #${userId}`}
            </h1>

            <p className="rj-page-subtitle">
              {detail?.email || 'Chi tiết tiến độ thực tập IOC'}
            </p>
          </div>
        </header>

        {invalidUserId ? (
          <div className="rj-alert rj-alert-danger" role="alert">
            Mã thực tập sinh không hợp lệ.
          </div>
        ) : loading ? (
          <div className="ip-state" role="status" aria-live="polite">
            Đang tải chi tiết thực tập sinh...
          </div>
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
              Thử lại
            </button>
          </div>
        ) : detail?.internships.length ? (
          <div className="ip-detail-list">
            {detail.internships.map((item) => (
              <InternshipProgress
                key={item.placementId}
                item={item}
              />
            ))}
          </div>
        ) : (
          <div className="ip-state">Chưa có dữ liệu thực tập.</div>
        )}
      </main>
    </RoleHomeLayout>
  );
};

export default CompanyInternDetailPage;