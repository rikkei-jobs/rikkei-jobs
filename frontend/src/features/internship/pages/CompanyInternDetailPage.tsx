import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { formatDisplayDate } from '../../../shared/utils/dateFormat';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  fetchCompanyInternDetail,
  type CompanyInternBatchDetail,
  type CompanyInternDetail,
} from '../api/internshipPlacementApi';
import { InternshipDetailContent } from '../components/InternshipDetailPanel';

const formatScore = (value: number | null | undefined): string =>
  value == null || !Number.isFinite(value) ? '—' : `${value.toFixed(2)}/10`;

const stripErrorPrefix = (message: string): string => message.replace(/^Lỗi:\s*/i, '');

const BatchDetailSection: React.FC<{ readonly batch: CompanyInternBatchDetail }> = ({ batch }) => {
  const isInProgress = batch.inProgress || batch.finalScore == null;
  const hasSyncedData = batch.internshipId !== null;

  return (
    <section
      className="rj-docked-panel"
      aria-labelledby={`company-intern-batch-${batch.placementId}`}
    >
      <div className="rj-docked-panel-head">
        <div className="rj-stack-xs rj-min-w-0">
          <div className="rj-row">
            <h2 id={`company-intern-batch-${batch.placementId}`} className="rj-docked-panel-title">
              {batch.batchName || batch.batchId}
            </h2>
            <span className="rj-badge rj-badge-neutral rj-mono rj-tabular-nums">
              {batch.batchId}
            </span>
          </div>
          <p className="rj-cmd-sub">
            {batch.jobTitle || `Vị trí #${batch.jobId}`} · Ngày ghép:{' '}
            <span className="rj-tabular-nums">
              {formatDisplayDate(batch.placedAt, 'Chưa cập nhật')}
            </span>
          </p>
        </div>

        <div className="rj-row">
          <span className="rj-badge rj-badge-success">
            <Icon name="badge-check" size={14} />
            <span>Đã xác thực từ lms-pm</span>
          </span>
          <span className={`rj-badge ${isInProgress ? 'rj-badge-info' : 'rj-badge-success'}`}>
            {isInProgress ? 'Đang thực tập' : `Điểm cuối kỳ: ${formatScore(batch.finalScore)}`}
          </span>
        </div>
      </div>

      <div className="rj-docked-panel-body rj-stack-md">
        <div className="rj-facts-grid">
          <div className="rj-fact-box">
            <Icon name="file-check" size={18} className="rj-fact-icon" />
            <div className="rj-min-w-0">
              <span className="rj-fact-label">Đề tài thực tập</span>
              <strong className="rj-fact-value">{batch.topicName || 'Chưa cập nhật'}</strong>
            </div>
          </div>

          <div className="rj-fact-box">
            <Icon name="user" size={18} className="rj-fact-icon" />
            <div className="rj-min-w-0">
              <span className="rj-fact-label">Nhóm & Mentor</span>
              <strong className="rj-fact-value">
                {batch.groupName || 'Chưa phân nhóm'} · {batch.mentorEmail || 'Chưa phân công'}
              </strong>
            </div>
          </div>

          <div className="rj-fact-box">
            <Icon name="calendar" size={18} className="rj-fact-icon" />
            <div className="rj-min-w-0">
              <span className="rj-fact-label">Thời gian đợt IOC</span>
              <strong className="rj-fact-value rj-tabular-nums">
                {batch.startDate || batch.endDate
                  ? `${formatDisplayDate(batch.startDate, '—')} – ${formatDisplayDate(batch.endDate, '—')}`
                  : 'Chưa cập nhật'}
              </strong>
            </div>
          </div>
        </div>

        {!hasSyncedData ? (
          <EmptyState
            compact
            icon="clock"
            headingLevel={3}
            title="Đang thực tập — chờ đồng bộ dữ liệu chi tiết"
            description="Đợt thực tập chưa có điểm cuối kỳ và đang chờ đồng bộ danh sách task từ hệ thống đào tạo."
          />
        ) : (
          <InternshipDetailContent detail={batch} subHeadingLevel={3} />
        )}
      </div>
    </section>
  );
};

export const CompanyInternDetailPage: React.FC = () => {
  const { userId: rawUserId } = useParams<{ userId: string }>();
  const userId = Number(rawUserId);
  const invalidUserId = !Number.isSafeInteger(userId) || userId <= 0;

  const [detail, setDetail] = useState<CompanyInternDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(() => !invalidUserId);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    setRetryKey((key) => key + 1);
  };

  useEffect(() => {
    if (invalidUserId) {
      return;
    }

    const controller = new AbortController();

    const load = async () => {
      try {
        setLoading(true);
        setError(null);
        const result = await fetchCompanyInternDetail(userId, controller.signal);

        if (!controller.signal.aborted) {
          setDetail(result);
        }
      } catch (cause: unknown) {
        if (controller.signal.aborted || (cause instanceof Error && cause.name === 'AbortError')) {
          return;
        }
        const message =
          cause instanceof Error ? cause.message : 'Không thể tải chi tiết thực tập sinh.';
        setError(stripErrorPrefix(message));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => controller.abort();
  }, [invalidUserId, userId, retryKey]);

  return (
    <RoleHomeLayout
      roleTitle="HR"
      roleBadgeClass="rj-role-hr"
      roleIcon="building"
      density="dense"
      hideAccountCard
    >
      <div className="rj-page rj-stack-md">
        <header className="rj-cmd-header">
          <div className="rj-cmd-header-main">
            <span className="rj-cmd-kicker">Thực tập sinh IOC</span>
            <h1 className="rj-cmd-title">
              {detail?.fullName ||
                (invalidUserId ? 'Chi tiết thực tập sinh' : `Thực tập sinh #${userId}`)}
            </h1>
            <p className="rj-cmd-sub">
              {detail?.email ||
                'Theo dõi biểu đồ tiến độ tuần, task nghiệm thu và nhận xét mentor.'}
            </p>
          </div>

          <div className="rj-cmd-actions">
            <Link to="/hr/interns" className="rj-btn rj-btn-ghost rj-btn-sm">
              <Icon name="arrow-left" size={16} />
              <span>Quay lại danh sách</span>
            </Link>
            {!invalidUserId && (
              <button
                type="button"
                className="rj-btn rj-btn-secondary rj-btn-sm"
                onClick={handleRetry}
                disabled={loading}
              >
                <Icon name="refresh" size={16} />
                <span>Làm mới</span>
              </button>
            )}
          </div>
        </header>

        {invalidUserId ? (
          <ErrorState
            headingLevel={2}
            title="Mã thực tập sinh không hợp lệ"
            message="Không thể mở chi tiết thực tập sinh với mã định danh hiện tại."
          />
        ) : loading ? (
          <ListSkeleton variant="card" count={2} label="Đang tải chi tiết thực tập sinh..." />
        ) : error ? (
          <ErrorState headingLevel={2} message={error} onRetry={handleRetry} />
        ) : detail && detail.batches.length > 0 ? (
          <div className="rj-stack-md">
            {detail.batches.map((batch) => (
              <BatchDetailSection key={batch.placementId} batch={batch} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon="graduation-cap"
            headingLevel={2}
            title="Chưa có dữ liệu thực tập"
            description="Thực tập sinh này chưa có đợt thực tập đang hoạt động tại doanh nghiệp."
          />
        )}
      </div>
    </RoleHomeLayout>
  );
};

export default CompanyInternDetailPage;
