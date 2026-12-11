import React, { useEffect, useId, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon, type IconName } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { Pagination } from '../../../shared/components/Pagination';
import { Select } from '../../../shared/components/Select';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  APPLICATION_STATUS_META,
  APPLICATION_STATUS_ORDER,
  formatApplicationDate,
  formatApplicationDateTime,
  formatApplicationTime,
  isAbortError,
  mapRecruitmentError,
  recruitmentApi,
} from '../api/recruitmentApi';
import { ApplicationStatusBadge } from '../components/ApplicationStatusBadge';
import { TruncatedCellText } from '../components/TruncatedCellText';
import type {
  ApplicationStatus,
  HrApplicationSummaryResponse,
  HrJobSummaryResponse,
  PageResponse,
} from '../types';
import '../styles/recruitment.css';

const PAGE_SIZE = 20;

const HR_STATUS_TABS: readonly {
  readonly value: ApplicationStatus | '';
  readonly label: string;
}[] = [
  { value: '', label: 'Tất cả' },
  ...APPLICATION_STATUS_ORDER.map((status) => ({
    value: status,
    label: APPLICATION_STATUS_META[status].label,
  })),
];

interface JobStatusMeta {
  readonly label: string;
  readonly icon: IconName;
  readonly toneClass: string;
}

function getJobStatusMeta(status: string, expired: boolean): JobStatusMeta {
  const normalized = (status ?? '').trim().toUpperCase();
  if (normalized === 'REJECTED') {
    return {
      label: 'Đã từ chối',
      icon: 'x',
      toneClass: 'rec-round-badge--fail',
    };
  }
  if (expired || normalized === 'EXPIRED') {
    return {
      label: 'Hết hạn',
      icon: 'clock',
      toneClass: 'rec-round-badge--fail',
    };
  }
  if (normalized === 'APPROVED' || normalized === 'OPEN') {
    return {
      label: 'Đang mở tuyển',
      icon: 'check-circle',
      toneClass: 'rec-round-badge--pass',
    };
  }
  if (normalized === 'CLOSED') {
    return {
      label: 'Đã đóng',
      icon: 'x',
      toneClass: 'rec-status-badge--withdrawn',
    };
  }
  if (normalized === 'DRAFT') {
    return {
      label: 'Bản nháp',
      icon: 'file-text',
      toneClass: 'rec-status-badge--submitted',
    };
  }
  if (normalized === 'PENDING') {
    return {
      label: 'Chờ duyệt',
      icon: 'alert-circle',
      toneClass: 'rec-round-badge--pending',
    };
  }
  return {
    label: 'Không xác định',
    icon: 'alert-circle',
    toneClass: 'rec-status-badge--submitted',
  };
}

function summarizeCoverLetter(coverLetter: string | null): string {
  if (!coverLetter || coverLetter.trim().length === 0) {
    return 'Không có thư giới thiệu';
  }
  const trimmed = coverLetter.trim();
  return trimmed.length > 80 ? `${trimmed.slice(0, 77)}...` : trimmed;
}

export const HrRecruitmentPage: React.FC = () => {
  const { jobId: jobIdParam } = useParams<{ jobId?: string }>();
  const navigate = useNavigate();
  const statusFilterId = useId();
  const tablistId = useId();

  const hasRouteJobId = jobIdParam !== undefined;
  const parsedRouteJobId = hasRouteJobId ? Number(jobIdParam) : null;
  const isRouteJobIdValid =
    parsedRouteJobId === null || (Number.isInteger(parsedRouteJobId) && parsedRouteJobId > 0);

  const [jobsPage, setJobsPage] = useState<number>(1);
  const [jobsData, setJobsData] = useState<PageResponse<HrJobSummaryResponse> | null>(null);
  const [jobsLoading, setJobsLoading] = useState<boolean>(isRouteJobIdValid);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [jobsReloadCount, setJobsReloadCount] = useState<number>(0);

  const [userSelectedJobId, setUserSelectedJobId] = useState<number | null>(null);
  const selectedJobId = hasRouteJobId
    ? isRouteJobIdValid
      ? parsedRouteJobId
      : null
    : (userSelectedJobId ?? jobsData?.items[0]?.id ?? null);

  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | ''>('');
  const [prevJobIdParam, setPrevJobIdParam] = useState<string | undefined>(jobIdParam);
  const [appsPage, setAppsPage] = useState<number>(1);
  if (jobIdParam !== prevJobIdParam) {
    setPrevJobIdParam(jobIdParam);
    setAppsPage(1);
  }
  const [appsData, setAppsData] = useState<PageResponse<HrApplicationSummaryResponse> | null>(null);
  const [appsLoading, setAppsLoading] = useState<boolean>(false);
  const [appsError, setAppsError] = useState<string | null>(null);
  const [appsReloadCount, setAppsReloadCount] = useState<number>(0);

  useEffect(() => {
    if (!isRouteJobIdValid) {
      return undefined;
    }

    const controller = new AbortController();

    const loadJobs = async () => {
      try {
        setJobsLoading(true);
        setJobsError(null);
        const result = await recruitmentApi.listHrJobs(
          { page: jobsPage, size: PAGE_SIZE },
          controller.signal,
        );
        if (controller.signal.aborted) {
          return;
        }
        setJobsData(result);
      } catch (err: unknown) {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setJobsError(mapRecruitmentError(err, 'jobs'));
      } finally {
        if (!controller.signal.aborted) {
          setJobsLoading(false);
        }
      }
    };

    void loadJobs();

    return () => controller.abort();
  }, [isRouteJobIdValid, jobsPage, jobsReloadCount]);

  useEffect(() => {
    if (!isRouteJobIdValid || selectedJobId === null) {
      return undefined;
    }

    const controller = new AbortController();

    const loadApplications = async () => {
      try {
        setAppsLoading(true);
        setAppsError(null);
        const result = await recruitmentApi.listHrJobApplications(
          selectedJobId,
          {
            status: statusFilter,
            page: appsPage,
            size: PAGE_SIZE,
          },
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setAppsData(result);
        }
      } catch (err: unknown) {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setAppsError(mapRecruitmentError(err, 'list'));
      } finally {
        if (!controller.signal.aborted) {
          setAppsLoading(false);
        }
      }
    };

    void loadApplications();

    return () => controller.abort();
  }, [isRouteJobIdValid, selectedJobId, statusFilter, appsPage, appsReloadCount]);

  if (!isRouteJobIdValid) {
    return (
      <RoleHomeLayout
        roleTitle="HR"
        roleBadgeClass="rj-role-hr"
        roleIcon="building"
        density="dense"
        hideAccountCard
      >
        <section className="rj-stack-lg rj-page" aria-labelledby="rec-hr-heading">
          <div className="rj-error-state" role="alert">
            <div className="rj-error-state-body">
              <Icon name="alert-circle" size={20} className="rj-error-state-icon" />
              <div className="rj-error-state-content rj-stack-xs">
                <h1 id="rec-hr-heading" className="rj-error-state-title">
                  Mã vị trí tuyển dụng không hợp lệ
                </h1>
                <p className="rj-error-state-message">
                  <span className="rj-error-state-prefix">Lỗi:</span> Vui lòng chọn lại vị trí tuyển
                  dụng từ danh sách của doanh nghiệp.
                </p>
              </div>
            </div>
            <div className="rj-error-state-actions">
              <Link to="/hr/recruitment" className="rj-btn rj-btn-primary">
                <span>Về trang tuyển dụng</span>
              </Link>
            </div>
          </div>
        </section>
      </RoleHomeLayout>
    );
  }

  const jobs = jobsData?.items ?? [];
  const jobsTotalPages = Math.max(jobsData?.totalPages ?? 1, 1);
  const selectedJob = jobs.find((item) => item.id === selectedJobId) ?? null;

  const applications = appsData?.items ?? [];
  const appsTotalItems = appsData?.totalItems ?? 0;
  const appsTotalPages = Math.max(appsData?.totalPages ?? 1, 1);
  const currentBackTo = selectedJobId
    ? `/hr/jobs/${selectedJobId}/applications`
    : '/hr/recruitment';

  const handleStatusChange = (nextStatus: ApplicationStatus | '') => {
    setStatusFilter(nextStatus);
    setAppsPage(1);
  };

  return (
    <RoleHomeLayout
      roleTitle="HR"
      roleBadgeClass="rj-role-hr"
      roleIcon="building"
      density="dense"
      hideAccountCard
    >
      <section className="rj-stack-md rj-page" aria-labelledby="rec-hr-heading">
        <header className="rj-cmd-header">
          <div className="rj-cmd-header-main">
            <div className="rj-cmd-kicker">Doanh nghiệp • Pipeline ứng tuyển</div>
            <h1 id="rec-hr-heading" className="rj-cmd-title">
              Quản lý quy trình tuyển dụng
            </h1>
            <p className="rj-cmd-sub">
              Chọn vị trí tuyển dụng trên dải ngang để sàng lọc hồ sơ, thiết lập vòng phỏng vấn và
              theo dõi tiến trình ứng viên.
            </p>
          </div>
          <div className="rj-cmd-actions">
            {hasRouteJobId && (
              <Link to="/hr/recruitment" className="rj-btn rj-btn-secondary">
                <Icon name="arrow-left" size={16} />
                <span>Tất cả vị trí</span>
              </Link>
            )}
            <Link to="/hr/company" className="rj-btn rj-btn-secondary">
              <Icon name="building" size={16} />
              <span>Hồ sơ công ty</span>
            </Link>
            <span className="rj-role-badge rj-role-hr">
              <Icon name="building" size={14} />
              <span>Không gian HR</span>
            </span>
          </div>
        </header>

        {hasRouteJobId && selectedJob && (
          <div
            className="rj-docked-panel rj-docked-panel-head rec-hr-context-strip"
            aria-label="Thông tin vị trí tuyển dụng đang chọn"
          >
            <div className="rj-row rj-min-w-0">
              <span className="rec-total-summary">{selectedJob.companyName}</span>
              <span aria-hidden="true" className="rec-total-summary">
                {' · '}
              </span>
              <strong className="rec-hr-context-title">{selectedJob.title}</strong>
            </div>
            <div className="rj-row">
              {(() => {
                const selectedJobStatusMeta = getJobStatusMeta(
                  selectedJob.status,
                  selectedJob.expired,
                );
                return (
                  <span className={`rec-round-badge ${selectedJobStatusMeta.toneClass}`}>
                    <Icon name={selectedJobStatusMeta.icon} size={13} />
                    <span>{selectedJobStatusMeta.label}</span>
                  </span>
                );
              })()}
              <span className="rec-total-summary rj-tabular-nums">
                Hạn nộp:{' '}
                {selectedJob.deadline
                  ? formatApplicationDate(selectedJob.deadline)
                  : 'Không giới hạn'}
              </span>
            </div>
          </div>
        )}

        <div className="rj-docked-panel rec-hr-apps-panel">
          <section className="rj-stack-sm rec-hr-jobs-bar" aria-labelledby="rec-hr-jobs-heading">
            <div className="rj-row-between">
              <h2 id="rec-hr-jobs-heading" className="rj-docked-panel-title">
                {hasRouteJobId ? 'Chuyển nhanh vị trí tuyển dụng' : 'Vị trí tuyển dụng'}
              </h2>
              {jobsData && (
                <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                  {jobsData.totalItems} tin
                </span>
              )}
            </div>

            {jobsLoading ? (
              <ListSkeleton variant="card" count={2} label="Đang tải danh sách vị trí tuyển dụng" />
            ) : jobsError ? (
              <ErrorState
                title="Không thể tải danh sách vị trí tuyển dụng"
                headingLevel={3}
                message={jobsError}
                onRetry={() => setJobsReloadCount((c) => c + 1)}
              />
            ) : jobs.length === 0 ? (
              <EmptyState
                icon="briefcase"
                compact
                headingLevel={3}
                title="Doanh nghiệp hiện chưa có vị trí tuyển dụng nào."
              />
            ) : (
              <>
                <ul className="rec-hr-job-strip">
                  {jobs.map((job) => {
                    const isSelected = job.id === selectedJobId;
                    const jobStatusMeta = getJobStatusMeta(job.status, job.expired);
                    return (
                      <li key={job.id}>
                        <button
                          type="button"
                          className={`rec-hr-job-item ${isSelected ? 'is-selected' : ''}`}
                          aria-pressed={isSelected}
                          onClick={() => {
                            if (job.id !== selectedJobId) {
                              if (hasRouteJobId) {
                                navigate(`/hr/jobs/${job.id}/applications`);
                              } else {
                                setAppsPage(1);
                                setUserSelectedJobId(job.id);
                              }
                            }
                          }}
                        >
                          <span className="rec-hr-job-title">{job.title}</span>
                          <span className="rec-hr-job-meta rj-tabular-nums">
                            <span className={`rec-round-badge ${jobStatusMeta.toneClass}`}>
                              <Icon name={jobStatusMeta.icon} size={13} />
                              <span>{jobStatusMeta.label}</span>
                            </span>
                            <span>
                              Hạn:{' '}
                              {job.deadline
                                ? formatApplicationDate(job.deadline)
                                : 'Không giới hạn'}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>

                <Pagination
                  currentPage={jobsPage}
                  totalPages={jobsTotalPages}
                  onPageChange={setJobsPage}
                  ariaLabel="Phân trang vị trí tuyển dụng"
                />
              </>
            )}
          </section>

          {selectedJobId !== null && (
            <div
              id={tablistId}
              role="tablist"
              aria-label="Lọc nhanh theo trạng thái hồ sơ"
              className="rj-tabs rj-docked-tabs"
            >
              {HR_STATUS_TABS.map((tab, tabIndex) => {
                const selected = statusFilter === tab.value;
                return (
                  <button
                    key={tab.value || 'ALL'}
                    type="button"
                    role="tab"
                    id={`${tablistId}-tab-${tab.value || 'all'}`}
                    aria-selected={selected}
                    tabIndex={selected ? 0 : -1}
                    className="rj-tab rj-docked-tab"
                    onClick={() => handleStatusChange(tab.value)}
                    onKeyDown={(event) => {
                      let nextIndex: number;
                      if (event.key === 'ArrowRight') {
                        nextIndex = (tabIndex + 1) % HR_STATUS_TABS.length;
                      } else if (event.key === 'ArrowLeft') {
                        nextIndex = (tabIndex - 1 + HR_STATUS_TABS.length) % HR_STATUS_TABS.length;
                      } else if (event.key === 'Home') {
                        nextIndex = 0;
                      } else if (event.key === 'End') {
                        nextIndex = HR_STATUS_TABS.length - 1;
                      } else {
                        return;
                      }
                      event.preventDefault();
                      const nextTab = HR_STATUS_TABS[nextIndex];
                      handleStatusChange(nextTab.value);
                      document
                        .getElementById(`${tablistId}-tab-${nextTab.value || 'all'}`)
                        ?.focus();
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="rj-docked-toolbar rec-toolbar">
            <div className="rj-stack-xs rec-hr-panel-summary">
              <h2 className="rec-section-heading">
                {selectedJob
                  ? `Hồ sơ ứng tuyển: ${selectedJob.title}`
                  : selectedJobId !== null
                    ? `Hồ sơ ứng tuyển vị trí #${selectedJobId}`
                    : 'Danh sách hồ sơ ứng tuyển'}
              </h2>
              {selectedJob &&
                !hasRouteJobId &&
                (() => {
                  const selectedJobStatusMeta = getJobStatusMeta(
                    selectedJob.status,
                    selectedJob.expired,
                  );
                  return (
                    <div className="rj-row">
                      <span className="rec-total-summary">{selectedJob.companyName}</span>
                      <span className={`rec-round-badge ${selectedJobStatusMeta.toneClass}`}>
                        <Icon name={selectedJobStatusMeta.icon} size={13} />
                        <span>{selectedJobStatusMeta.label}</span>
                      </span>
                      <span className="rec-total-summary rj-tabular-nums">
                        Hạn nộp:{' '}
                        {selectedJob.deadline
                          ? formatApplicationDate(selectedJob.deadline)
                          : 'Không giới hạn'}
                      </span>
                    </div>
                  );
                })()}
              {selectedJobId !== null && !appsLoading && !appsError && applications.length > 0 && (
                <p className="rec-total-summary rj-tabular-nums">
                  Hiển thị {applications.length} / {appsTotalItems} hồ sơ
                </p>
              )}
            </div>

            {selectedJobId !== null && (
              <div className="rec-filter-control">
                <Select
                  id={statusFilterId}
                  label="Lọc theo trạng thái"
                  value={statusFilter}
                  onChange={(event) => {
                    handleStatusChange(event.target.value as ApplicationStatus | '');
                  }}
                >
                  <option value="">Tất cả trạng thái</option>
                  {APPLICATION_STATUS_ORDER.map((status) => (
                    <option key={status} value={status}>
                      {APPLICATION_STATUS_META[status].label}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>

          {selectedJobId === null ? (
            <div className="rj-docked-panel-body">
              <EmptyState
                icon="file-text"
                compact
                headingLevel={3}
                title="Chọn một vị trí tuyển dụng để xem danh sách hồ sơ ứng tuyển."
              />
            </div>
          ) : appsLoading ? (
            <div className="rj-docked-panel-body">
              <ListSkeleton
                variant="table-row"
                count={5}
                columns={6}
                label="Đang tải danh sách hồ sơ ứng tuyển"
              />
            </div>
          ) : appsError ? (
            <div className="rj-docked-panel-body">
              <ErrorState
                title="Không thể tải danh sách hồ sơ ứng tuyển"
                headingLevel={3}
                message={appsError}
                onRetry={() => setAppsReloadCount((c) => c + 1)}
              />
            </div>
          ) : applications.length === 0 ? (
            <div className="rj-docked-panel-body">
              <EmptyState
                icon="file-check"
                headingLevel={3}
                title={
                  statusFilter ? 'Không có hồ sơ ở trạng thái này' : 'Chưa có ứng viên nào nộp đơn'
                }
                description={
                  statusFilter
                    ? 'Thử chọn trạng thái khác để xem toàn bộ ứng viên đã nộp đơn.'
                    : 'Các hồ sơ mới nộp vào vị trí này sẽ hiển thị tại đây.'
                }
                action={
                  statusFilter ? (
                    <button
                      type="button"
                      className="rj-btn rj-btn-secondary"
                      onClick={() => handleStatusChange('')}
                    >
                      Xem tất cả trạng thái
                    </button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <>
              <div className="rec-table-scroll">
                <table className="rec-dense-table rec-hr-apps-table">
                  <thead>
                    <tr>
                      <th scope="col">Mã đơn</th>
                      <th scope="col">Ứng viên</th>
                      <th scope="col">Trạng thái</th>
                      <th scope="col">Thư giới thiệu</th>
                      <th scope="col">Ngày nộp / Cập nhật</th>
                      <th scope="col">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {applications.map((app) => {
                      const detailUrl = `/hr/applications/${app.id}`;
                      return (
                        <tr
                          key={app.id}
                          className="rec-table-row-clickable"
                          onClick={(event) => {
                            const target = event.target as HTMLElement;
                            if (target.closest('a, button')) {
                              return;
                            }
                            navigate(detailUrl, { state: { backTo: currentBackTo } });
                          }}
                        >
                          <td className="rj-tabular-nums">
                            <Link
                              to={detailUrl}
                              state={{ backTo: currentBackTo }}
                              className="rj-link"
                            >
                              #{app.id}
                            </Link>
                          </td>
                          <td className="rj-tabular-nums rec-cell-two-line">
                            <span className="rec-hr-candidate-cell">
                              Ứng viên #{app.candidateUserId}
                            </span>
                          </td>
                          <td>
                            <ApplicationStatusBadge status={app.status} />
                          </td>
                          <td className="rec-cell-two-line">
                            <TruncatedCellText
                              text={
                                app.coverLetter?.trim()
                                  ? app.coverLetter
                                  : 'Không có thư giới thiệu'
                              }
                              displayText={summarizeCoverLetter(app.coverLetter)}
                              className="rec-cell-subtext rec-cell-ellipsis"
                            />
                          </td>
                          <td className="rj-tabular-nums rec-cell-two-line">
                            <div className="rj-stack-2xs">
                              <div className="rec-date-line">
                                <span className="rec-date-prefix">Nộp:</span>
                                {formatApplicationTime(app.createdAt) ? (
                                  <span className="rec-date-cell">
                                    <span className="rec-date-cell-time">
                                      {formatApplicationTime(app.createdAt)}
                                    </span>{' '}
                                    <span className="rec-date-cell-date">
                                      {formatApplicationDate(app.createdAt)}
                                    </span>
                                  </span>
                                ) : (
                                  <span>{formatApplicationDateTime(app.createdAt)}</span>
                                )}
                              </div>
                              <div className="rec-date-line">
                                <span className="rec-date-prefix">Sửa:</span>
                                {formatApplicationTime(app.updatedAt) ? (
                                  <span className="rec-date-cell">
                                    <span className="rec-date-cell-time">
                                      {formatApplicationTime(app.updatedAt)}
                                    </span>{' '}
                                    <span className="rec-date-cell-date">
                                      {formatApplicationDate(app.updatedAt)}
                                    </span>
                                  </span>
                                ) : (
                                  <span>{formatApplicationDateTime(app.updatedAt)}</span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td>
                            <Link
                              to={detailUrl}
                              state={{ backTo: currentBackTo }}
                              className="rj-btn rj-btn-secondary rec-table-action-btn"
                              aria-label={`Xem chi tiết hồ sơ #${app.id}`}
                            >
                              Xem chi tiết
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {appsTotalPages > 1 && (
                <div className="rj-docked-panel-body rec-table-pagination-wrap">
                  <Pagination
                    currentPage={appsPage}
                    totalPages={appsTotalPages}
                    onPageChange={setAppsPage}
                    ariaLabel="Phân trang danh sách ứng viên"
                  />
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </RoleHomeLayout>
  );
};

export default HrRecruitmentPage;
