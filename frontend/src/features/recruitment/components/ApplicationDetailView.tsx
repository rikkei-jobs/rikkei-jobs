import React, { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CompanyAvatar } from '../../../shared/components/Avatar';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import {
  formatApplicationDateTime,
  getStatusMeta,
  isAbortError,
  isWithdrawableStatus,
  mapRecruitmentError,
  recruitmentApi,
} from '../api/recruitmentApi';
import type { ApplicationDetailResponse } from '../types';
import { ApplicationProgressStepper } from './ApplicationProgressStepper';
import { ApplicationStatusBadge } from './ApplicationStatusBadge';
import { WithdrawDialog } from './WithdrawDialog';

export interface ApplicationDetailViewProps {
  readonly applicationId: number;
}

export const ApplicationDetailView: React.FC<ApplicationDetailViewProps> = ({ applicationId }) => {
  const withdrawBlockedId = useId();

  const [detail, setDetail] = useState<ApplicationDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const [downloadingCv, setDownloadingCv] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawSuccess, setWithdrawSuccess] = useState<string | null>(null);
  const withdrawBannerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (withdrawSuccess && withdrawBannerRef.current) {
      withdrawBannerRef.current.focus();
    }
  }, [withdrawSuccess]);

  useEffect(() => {
    const controller = new AbortController();

    const loadDetail = async () => {
      try {
        setLoading(true);
        setError(null);
        setDownloadError(null);
        setWithdrawSuccess(null);
        const result = await recruitmentApi.getMyApplicationDetail(
          applicationId,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setDetail(result);
        }
      } catch (err: unknown) {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setError(mapRecruitmentError(err, 'detail'));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void loadDetail();

    return () => controller.abort();
  }, [applicationId, retryCount]);

  const handleDownloadCv = async () => {
    if (!detail || downloadingCv) {
      return;
    }

    setDownloadingCv(true);
    setDownloadError(null);

    try {
      const { blob, filename } = await recruitmentApi.downloadMyApplicationCvSnapshot(detail.id);
      const objectUrl = URL.createObjectURL(blob);
      try {
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = filename || `cv-don-ung-tuyen-${detail.id}.pdf`;
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch (err: unknown) {
      if (isAbortError(err)) {
        return;
      }
      setDownloadError(mapRecruitmentError(err, 'download'));
    } finally {
      setDownloadingCv(false);
    }
  };

  if (loading) {
    return (
      <section className="rj-stack-lg rj-page" aria-labelledby="rec-detail-heading">
        <Link to="/candidate/applications" className="rj-btn rj-btn-ghost rec-back-btn">
          <Icon name="arrow-left" size={16} />
          <span>Quay lại danh sách ứng tuyển</span>
        </Link>

        <h1 id="rec-detail-heading" className="rec-detail-title">
          Chi tiết hồ sơ ứng tuyển
        </h1>

        <div
          className="rj-stack-md"
          role="status"
          aria-live="polite"
          aria-label="Đang tải chi tiết hồ sơ ứng tuyển"
        >
          <span className="rj-sr-only">Đang tải chi tiết hồ sơ ứng tuyển...</span>
          <div aria-hidden="true">
            <ListSkeleton variant="card" count={2} />
          </div>
        </div>
      </section>
    );
  }

  if (error || !detail) {
    return (
      <section className="rj-stack-lg rj-page" aria-labelledby="rec-detail-heading">
        <Link to="/candidate/applications" className="rj-btn rj-btn-ghost rec-back-btn">
          <Icon name="arrow-left" size={16} />
          <span>Quay lại danh sách ứng tuyển</span>
        </Link>

        <div className="rj-error-state" role="alert">
          <div className="rj-error-state-body">
            <Icon name="alert-circle" size={20} className="rj-error-state-icon" />
            <div className="rj-error-state-content">
              <h1 id="rec-detail-heading" className="rj-error-state-title">
                Không thể tải chi tiết hồ sơ ứng tuyển
              </h1>
              <p className="rj-error-state-message">
                <span className="rj-error-state-prefix">Lỗi:</span>{' '}
                {error || 'Không tìm thấy thông tin hồ sơ ứng tuyển yêu cầu.'}
              </p>
            </div>
          </div>
          <div className="rj-error-state-actions">
            <button
              type="button"
              className="rj-btn rj-btn-secondary rj-btn-sm"
              onClick={() => setRetryCount((count) => count + 1)}
            >
              <Icon name="refresh" size={16} />
              <span>Thử lại</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  const sortedHistories = [...detail.histories].sort((a, b) => {
    const timeDiff = Date.parse(a.createdAt) - Date.parse(b.createdAt);
    return Number.isNaN(timeDiff) || timeDiff === 0 ? a.id - b.id : timeDiff;
  });

  const canWithdraw = detail.canWithdraw && isWithdrawableStatus(detail.status);

  return (
    <section className="rj-stack-md rj-page" aria-labelledby="rec-detail-heading">
      <header className="rj-cmd-header rec-cand-dossier-header">
        <div className="rj-row-start rj-flex-1 rec-detail-cmd-left">
          <CompanyAvatar name={detail.companyName} size="lg" />
          <div className="rj-cmd-header-main">
            <div className="rj-cmd-kicker">
              Hồ sơ ứng tuyển #{detail.id} • {detail.companyName}
            </div>
            <h1 id="rec-detail-heading" className="rj-cmd-title rec-detail-title">
              {detail.jobTitle}
            </h1>
            <div className="rj-row rec-cand-dossier-meta">
              <ApplicationStatusBadge status={detail.status} />
              <span className="rec-total-summary rj-tabular-nums">
                Ngày nộp: {formatApplicationDateTime(detail.createdAt)}
              </span>
            </div>
          </div>
        </div>

        <div className="rj-cmd-actions">
          <Link to="/candidate/applications" className="rj-btn rj-btn-secondary rec-back-btn">
            <Icon name="arrow-left" size={16} />
            <span>Quay lại danh sách ứng tuyển</span>
          </Link>
          <button
            type="button"
            className="rj-btn rj-btn-secondary"
            onClick={handleDownloadCv}
            disabled={downloadingCv}
          >
            {downloadingCv ? (
              <>
                <Icon name="spinner" size={16} className="rj-spin" />
                <span>Đang tải tệp...</span>
              </>
            ) : (
              <>
                <Icon name="download" size={16} />
                <span>Tải bản CV đã nộp</span>
              </>
            )}
          </button>
          <button
            type="button"
            className="rj-btn rj-btn-destructive"
            disabled={!canWithdraw}
            aria-describedby={!canWithdraw ? withdrawBlockedId : undefined}
            onClick={() => setWithdrawOpen(true)}
          >
            <Icon name="trash" size={16} />
            <span>Rút hồ sơ ứng tuyển</span>
          </button>
        </div>
      </header>

      <p id={!canWithdraw ? withdrawBlockedId : undefined} className="rec-withdraw-note">
        {canWithdraw
          ? 'Nếu không còn nhu cầu ứng tuyển, bạn có thể rút hồ sơ trước khi bước vào giai đoạn đề nghị nhận việc.'
          : 'Không thể rút hồ sơ ở giai đoạn đề nghị nhận việc trở đi hoặc khi hồ sơ đã kết thúc.'}
      </p>

      {withdrawSuccess && (
        <div
          ref={withdrawBannerRef}
          className="rj-alert rj-alert-success"
          role="status"
          aria-live="polite"
          tabIndex={-1}
        >
          <Icon name="check-circle" size={20} />
          <span>{withdrawSuccess}</span>
        </div>
      )}

      {downloadError && (
        <div className="rj-alert rj-alert-danger" role="alert">
          <Icon name="alert-circle" size={18} />
          <span>{downloadError}</span>
        </div>
      )}

      <section
        className="rj-docked-panel rj-docked-panel-body rec-detail-stage-band"
        aria-label="Tiến trình ứng tuyển"
      >
        <ApplicationProgressStepper
          applicationId={detail.id}
          status={detail.status}
          histories={sortedHistories}
        />
      </section>

      <div className="rj-split-console rj-split-62-38">
        <article className="rj-docked-panel rec-detail-primary">
          <div className="rj-docked-panel-head">
            <h2 className="rj-docked-panel-title">Bản CV và thư giới thiệu đã nộp</h2>
            <span className="rj-badge rj-badge-neutral rj-mono rj-tabular-nums">
              CV #{detail.cvId}
            </span>
          </div>
          <div className="rj-docked-panel-body rj-stack-md">
            <div className="rj-stack-xs">
              <h3 className="rj-label">Thư giới thiệu</h3>
              <p className="rj-surface-card--inset rec-cover-letter-box">
                {detail.coverLetter && detail.coverLetter.trim().length > 0
                  ? detail.coverLetter
                  : 'Không có thư giới thiệu kèm theo hồ sơ này.'}
              </p>
            </div>

            <dl className="rj-spec-dl rec-cand-spec-dl">
              <div className="rj-spec-row">
                <dt>Vị trí tuyển dụng</dt>
                <dd>
                  <Link
                    to={`/candidate/jobs/${detail.jobId}`}
                    className="rj-link rj-recruitment-detail-job-link"
                  >
                    {detail.jobTitle}
                  </Link>
                </dd>
              </div>
              <div className="rj-spec-row">
                <dt>Doanh nghiệp</dt>
                <dd>{detail.companyName}</dd>
              </div>
              <div className="rj-spec-row">
                <dt>Trạng thái hiện tại</dt>
                <dd>{getStatusMeta(detail.status).label}</dd>
              </div>
              <div className="rj-spec-row">
                <dt>Thời gian nộp</dt>
                <dd className="rj-tabular-nums">{formatApplicationDateTime(detail.createdAt)}</dd>
              </div>
              <div className="rj-spec-row">
                <dt>Cập nhật gần nhất</dt>
                <dd className="rj-tabular-nums">{formatApplicationDateTime(detail.updatedAt)}</dd>
              </div>
            </dl>
          </div>
        </article>

        <aside className="rj-docked-panel rec-detail-aside" aria-label="Lịch sử trạng thái">
          <div className="rj-docked-panel-head">
            <h2 className="rj-docked-panel-title">Lịch sử trạng thái</h2>
          </div>
          <div className="rj-docked-panel-body">
            {sortedHistories.length === 0 ? (
              <p className="rj-role-card-desc">Chưa có cập nhật trạng thái nào.</p>
            ) : (
              <ol className="rj-list-reset rj-stack-sm">
                {sortedHistories.map((entry) => {
                  const toLabel = getStatusMeta(entry.toStatus).label;
                  const fromLabel = entry.fromStatus ? getStatusMeta(entry.fromStatus).label : null;

                  return (
                    <li key={entry.id} className="rec-timeline-item">
                      <span className="rec-timeline-dot" aria-hidden="true" />
                      <div className="rj-row-between">
                        <span className="rec-timeline-transition">
                          {fromLabel ? `${fromLabel} → ${toLabel}` : toLabel}
                        </span>
                        <time
                          className="rec-timeline-time rj-tabular-nums"
                          dateTime={entry.createdAt}
                        >
                          {formatApplicationDateTime(entry.createdAt)}
                        </time>
                      </div>
                      {entry.note && <p className="rec-timeline-note">{entry.note}</p>}
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </aside>
      </div>

      <WithdrawDialog
        isOpen={withdrawOpen}
        applicationId={detail.id}
        jobTitle={detail.jobTitle}
        onClose={() => setWithdrawOpen(false)}
        onWithdrawn={(updated) => {
          setDetail(updated);
          setWithdrawOpen(false);
          setWithdrawSuccess('Hồ sơ ứng tuyển của bạn đã được rút thành công.');
        }}
      />
    </section>
  );
};
