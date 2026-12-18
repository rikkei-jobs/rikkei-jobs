import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { Pagination } from '../../../shared/components/Pagination';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { ApiError } from '../../../shared/api/auth';
import { handleDialogTabTrap } from '../../../shared/utils/dialogFocusUtils';
import { closeHrJob, submitHrJob } from '../api/hrJobsApi';
import { fetchHrJobsSummary } from '../../recruitment/api/jobCandidatesApi';
import { JobStatusBadge } from '../components/JobStatusBadge';
import {
  HR_JOB_STATUS_TABS,
  formatJobLevelLabel,
  formatJobTypeLabel,
  formatWorkModeLabel,
  getEffectiveJobStatus,
  type HrJobApplicationSummary,
  type HrJobStatusFilter,
} from '../types/hrJob.types';

const PAGE_SIZE = 10;

interface HrJobsLocationState {
  readonly notice?: string;
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function formatDeadlineDate(iso: string | null | undefined): string {
  if (!iso) {
    return '—';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

function extractApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.message.trim().length > 0) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

export const HrJobsPage: React.FC = () => {
  const location = useLocation();
  const routeNotice = (location.state as HrJobsLocationState | null)?.notice ?? null;

  const [statusFilter, setStatusFilter] = useState<HrJobStatusFilter>('ALL');
  const [page, setPage] = useState<number>(1);
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const currentQueryKey = `${statusFilter}:${page}:${reloadNonce}`;

  const [jobs, setJobs] = useState<readonly HrJobApplicationSummary[]>([]);
  const [totalItems, setTotalItems] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [loadedQueryKey, setLoadedQueryKey] = useState<string>('');
  const [errorState, setErrorState] = useState<{
    readonly key: string;
    readonly message: string;
  } | null>(null);

  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [submittingJobId, setSubmittingJobId] = useState<number | null>(null);

  const [closingJob, setClosingJob] = useState<HrJobApplicationSummary | null>(null);
  const [isClosing, setIsClosing] = useState<boolean>(false);
  const [closeDialogError, setCloseDialogError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const restoreFocusRef = useRef<HTMLButtonElement | null>(null);

  useScrollLock(Boolean(closingJob));

  const loading = loadedQueryKey !== currentQueryKey && errorState?.key !== currentQueryKey;
  const loadError = errorState?.key === currentQueryKey ? errorState.message : null;
  const displayedNotice = actionError ? null : (actionNotice ?? routeNotice);

  useEffect(() => {
    const controller = new AbortController();

    fetchHrJobsSummary({ status: statusFilter, page, size: PAGE_SIZE }, controller.signal)
      .then((res) => {
        setJobs(res.items);
        setTotalItems(res.totalItems);
        setTotalPages(Math.max(1, res.totalPages));
        setErrorState(null);
        setLoadedQueryKey(currentQueryKey);
      })
      .catch((error: unknown) => {
        if (isAbortError(error)) {
          return;
        }
        setErrorState({
          key: currentQueryKey,
          message: extractApiErrorMessage(error, 'Không thể tải danh sách tin tuyển dụng.'),
        });
      });

    return () => {
      controller.abort();
    };
  }, [statusFilter, page, currentQueryKey]);

  useEffect(() => {
    if (!closingJob) {
      return;
    }
    const timer = window.setTimeout(() => {
      dialogRef.current?.focus();
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [closingJob]);

  const dismissCloseDialog = useCallback(() => {
    setClosingJob(null);
    setCloseDialogError(null);
    const trigger = restoreFocusRef.current;
    restoreFocusRef.current = null;
    if (trigger && trigger.isConnected) {
      window.setTimeout(() => {
        trigger.focus();
      }, 0);
    }
  }, []);

  const handleOpenCloseDialog = (
    job: HrJobApplicationSummary,
    event: React.MouseEvent<HTMLButtonElement>,
  ) => {
    restoreFocusRef.current = event.currentTarget;
    setCloseDialogError(null);
    setClosingJob(job);
  };

  const handleConfirmCloseJob = async () => {
    if (!closingJob || isClosing) {
      return;
    }
    setIsClosing(true);
    setCloseDialogError(null);
    try {
      await closeHrJob(closingJob.id);
      const closedTitle = closingJob.title;
      setIsClosing(false);
      dismissCloseDialog();
      setActionError(null);
      setActionNotice(`Đã đóng tin tuyển dụng "${closedTitle}".`);
      setReloadNonce((n) => n + 1);
    } catch (error: unknown) {
      setIsClosing(false);
      setCloseDialogError(extractApiErrorMessage(error, 'Không thể đóng tin tuyển dụng.'));
    }
  };

  const handleSubmitJob = async (job: HrJobApplicationSummary) => {
    if (submittingJobId !== null) {
      return;
    }
    setSubmittingJobId(job.id);
    setActionError(null);
    setActionNotice(null);
    try {
      await submitHrJob(job.id);
      setActionNotice(`Đã gửi duyệt JD "${job.title}".`);
      setReloadNonce((n) => n + 1);
    } catch (error: unknown) {
      setActionError(extractApiErrorMessage(error, 'Không thể gửi duyệt tin tuyển dụng.'));
    } finally {
      setSubmittingJobId(null);
    }
  };

  const handleTabSelect = (nextStatus: HrJobStatusFilter) => {
    setStatusFilter(nextStatus);
    setPage(1);
    setActionError(null);
  };

  const closeModalContent = closingJob
    ? createPortal(
        <div
          className="rj-dialog-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isClosing) {
              dismissCloseDialog();
            }
          }}
        >
          <div
            ref={dialogRef}
            className="rj-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="close-job-dialog-title"
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !isClosing) {
                event.preventDefault();
                dismissCloseDialog();
                return;
              }
              handleDialogTabTrap(event, dialogRef.current);
            }}
          >
            <div className="rj-dialog-header">
              <div className="rj-dialog-header-main">
                <h2 id="close-job-dialog-title" className="rj-dialog-title">
                  Xác nhận đóng tin tuyển dụng
                </h2>
                <p className="rj-dialog-subtitle">{closingJob.title}</p>
              </div>
              <button
                type="button"
                className="rj-btn rj-btn-ghost rj-btn-sm rj-dialog-close"
                aria-label="Đóng hộp thoại"
                disabled={isClosing}
                onClick={dismissCloseDialog}
              >
                <Icon name="x" size={16} />
              </button>
            </div>
            <div className="rj-dialog-body">
              <p>
                Tin tuyển dụng sẽ chuyển sang trạng thái Đã đóng và không thể tiếp nhận thêm hồ sơ
                mới. Bạn có chắc chắn muốn tiếp tục?
              </p>
              {closeDialogError && (
                <div className="rj-alert rj-alert-danger" role="alert">
                  <Icon name="alert-circle" size={16} />
                  <span>{closeDialogError}</span>
                </div>
              )}
            </div>
            <div className="rj-dialog-actions">
              <button
                type="button"
                className="rj-btn rj-btn-secondary"
                disabled={isClosing}
                onClick={dismissCloseDialog}
              >
                Hủy
              </button>
              <button
                type="button"
                className="rj-btn rj-btn-destructive"
                disabled={isClosing}
                onClick={handleConfirmCloseJob}
              >
                {isClosing ? 'Đang đóng...' : 'Xác nhận đóng JD'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )
    : null;

  return (
    <section className="rj-stack-md">
      <header className="rj-cmd-header">
        <div className="rj-cmd-header-main">
          <span className="rj-cmd-kicker">Doanh nghiệp · Quản lý JD</span>
          <h1 className="rj-cmd-title">Quản lý tin tuyển dụng</h1>
          <p className="rj-cmd-sub">
            Tạo mới, chỉnh sửa, gắn kỹ năng yêu cầu và theo dõi trạng thái duyệt JD của doanh
            nghiệp.
          </p>
        </div>
        <div className="rj-cmd-actions">
          <Link to="/hr/jobs/new" className="rj-btn rj-btn-primary">
            <Icon name="plus" size={16} />
            Tạo JD mới
          </Link>
        </div>
      </header>

      {displayedNotice && (
        <div className="rj-alert rj-alert-success" role="status">
          <Icon name="check-circle" size={16} />
          <span>{displayedNotice}</span>
        </div>
      )}

      {actionError && (
        <div className="rj-alert rj-alert-danger" role="alert">
          <Icon name="alert-circle" size={16} />
          <span>{actionError}</span>
        </div>
      )}

      <div className="rj-docked-panel">
        <div
          className="rj-docked-tabs"
          role="tablist"
          aria-label="Lọc tin tuyển dụng theo trạng thái"
        >
          {HR_JOB_STATUS_TABS.map((tab) => {
            const isSelected = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={isSelected ? 'rj-docked-tab is-active' : 'rj-docked-tab'}
                onClick={() => handleTabSelect(tab.value)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="rj-docked-panel-head">
          <h2 className="rj-docked-panel-title">Danh sách tin tuyển dụng</h2>
          {!loading && !loadError && (
            <span className="rj-badge rj-badge-neutral rj-tabular-nums">{totalItems} JD</span>
          )}
        </div>

        <div className="rj-docked-panel-body">
          {loading ? (
            <ListSkeleton
              variant="table-row"
              count={5}
              columns={7}
              label="Đang tải danh sách tin tuyển dụng..."
            />
          ) : loadError ? (
            <ErrorState
              headingLevel={2}
              title="Không thể tải danh sách tin tuyển dụng"
              message={loadError}
              onRetry={() => setReloadNonce((n) => n + 1)}
            />
          ) : jobs.length === 0 ? (
            <EmptyState
              headingLevel={2}
              icon="briefcase"
              title={
                statusFilter === 'ALL'
                  ? 'Chưa có tin tuyển dụng nào'
                  : 'Không có tin tuyển dụng ở trạng thái này'
              }
              description={
                statusFilter === 'ALL'
                  ? 'Tạo tin tuyển dụng đầu tiên để kết nối với ứng viên và học viên Rikkei.'
                  : 'Hãy chuyển sang tab trạng thái khác hoặc tạo tin tuyển dụng mới.'
              }
              action={
                <Link to="/hr/jobs/new" className="rj-btn rj-btn-primary">
                  <Icon name="plus" size={16} />
                  Tạo JD mới
                </Link>
              }
            />
          ) : (
            <div className="rj-stack-md">
              <div className="rj-table-wrap">
                <table className="rj-data-table">
                  <thead>
                    <tr>
                      <th scope="col">Tin tuyển dụng</th>
                      <th scope="col">Loại hình</th>
                      <th scope="col">Cấp bậc · Hình thức</th>
                      <th scope="col">Ứng viên theo trạng thái</th>
                      <th scope="col">Hạn nộp</th>
                      <th scope="col">Trạng thái</th>
                      <th scope="col">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jobs.map((job) => {
                      const effectiveStatus = getEffectiveJobStatus(job);
                      const isLocked =
                        effectiveStatus === 'PENDING' || effectiveStatus === 'CLOSED';
                      const canSubmit =
                        effectiveStatus === 'DRAFT' || effectiveStatus === 'REJECTED';
                      const canClose = effectiveStatus !== 'CLOSED';
                      const isInternship = job.type === 'INTERNSHIP';
                      const showRejectionReason =
                        effectiveStatus === 'REJECTED' && Boolean(job.rejectionReason?.trim());
                      const counts = job.statusCounts;

                      return (
                        <tr key={job.id}>
                          <td>
                            <div className="rj-stack-xs">
                              <strong>{job.title}</strong>
                              <span className="rj-cand-meta">
                                {[job.position, job.city ?? job.location]
                                  .filter(Boolean)
                                  .join(' · ') || 'Chưa cập nhật vị trí'}
                              </span>
                              {showRejectionReason && (
                                <div className="rj-alert rj-alert-danger" role="note">
                                  <Icon name="alert-circle" size={15} />
                                  <span>Lý do trả lại: {job.rejectionReason}</span>
                                </div>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className="rj-stack-xs">
                              <span className="rj-badge rj-badge-info">
                                {formatJobTypeLabel(job.type)}
                              </span>
                              {isInternship && (
                                <span className="rj-cand-meta">
                                  {[
                                    job.preferredBatch ? `Đợt: ${job.preferredBatch}` : null,
                                    job.durationWeeks ? `${job.durationWeeks} tuần` : null,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className="rj-stack-xs">
                              <span>
                                {formatJobLevelLabel(job.level)} ·{' '}
                                {formatWorkModeLabel(job.workMode)}
                              </span>
                              <span className="rj-cand-meta rj-tabular-nums">
                                Số lượng: {job.quantity}
                              </span>
                            </div>
                          </td>
                          <td>
                            <div className="rj-stack-xs">
                              <span className="rj-cand-meta rj-tabular-nums">
                                <strong>Tổng: {job.totalApplications}</strong> · Quan tâm:{' '}
                                {job.shortlistCount}
                              </span>
                              <div
                                className="rj-row"
                                style={{ flexWrap: 'wrap', gap: 'var(--rj-space-1)' }}
                              >
                                <span className="rj-badge rj-badge-info rj-tabular-nums">
                                  Mới nộp: {counts.submitted}
                                </span>
                                <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                                  Sàng lọc: {counts.screening}
                                </span>
                                <span className="rj-badge rj-badge-brand rj-tabular-nums">
                                  Phỏng vấn: {counts.interview}
                                </span>
                                <span className="rj-badge rj-badge-warning rj-tabular-nums">
                                  Offer: {counts.offer}
                                </span>
                                <span className="rj-badge rj-badge-success rj-tabular-nums">
                                  Trúng tuyển: {counts.hired}
                                </span>
                                <span className="rj-badge rj-badge-error rj-tabular-nums">
                                  Từ chối: {counts.rejected}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="rj-tabular-nums">{formatDeadlineDate(job.deadline)}</td>
                          <td>
                            <JobStatusBadge status={effectiveStatus} />
                          </td>
                          <td>
                            <div className="rj-row" style={{ flexWrap: 'wrap' }}>
                              <Link
                                to={`/hr/jobs/${job.id}/candidates`}
                                className="rj-btn rj-btn-secondary rj-btn-sm"
                              >
                                <Icon name="user-check" size={14} />
                                Tìm ứng viên
                              </Link>
                              {job.totalApplications > 0 && (
                                <Link
                                  to={`/hr/jobs/${job.id}/applications`}
                                  className="rj-btn rj-btn-ghost rj-btn-sm"
                                >
                                  <Icon name="file-check" size={14} />
                                  Hồ sơ ({job.totalApplications})
                                </Link>
                              )}
                              <Link
                                to={`/hr/jobs/${job.id}/edit`}
                                className="rj-btn rj-btn-secondary rj-btn-sm"
                              >
                                <Icon name={isLocked ? 'eye' : 'pencil'} size={14} />
                                {isLocked ? 'Xem' : 'Sửa'}
                              </Link>
                              {canSubmit && (
                                <button
                                  type="button"
                                  className="rj-btn rj-btn-primary rj-btn-sm"
                                  disabled={submittingJobId === job.id}
                                  onClick={() => handleSubmitJob(job)}
                                >
                                  <Icon name="send" size={14} />
                                  {submittingJobId === job.id ? 'Đang gửi...' : 'Gửi duyệt'}
                                </button>
                              )}
                              {canClose && (
                                <button
                                  type="button"
                                  className="rj-btn rj-btn-ghost rj-btn-sm"
                                  onClick={(event) => handleOpenCloseDialog(job, event)}
                                >
                                  <Icon name="lock" size={14} />
                                  Đóng JD
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <Pagination
                currentPage={page}
                totalPages={totalPages}
                totalItems={totalItems}
                onPageChange={setPage}
                ariaLabel="Phân trang danh sách tin tuyển dụng"
              />
            </div>
          )}
        </div>
      </div>

      {closeModalContent}
    </section>
  );
};

export default HrJobsPage;
