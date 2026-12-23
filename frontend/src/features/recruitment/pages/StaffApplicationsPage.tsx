import React, { useEffect, useId, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CompanyAvatar, UserAvatar } from '../../../shared/components/Avatar';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { Pagination } from '../../../shared/components/Pagination';
import { Select } from '../../../shared/components/Select';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  APPLICATION_STATUS_META,
  APPLICATION_STATUS_ORDER,
  formatApplicationDate,
  isAbortError,
  mapRecruitmentError,
  recruitmentApi,
} from '../api/recruitmentApi';
import { ApplicationStatusBadge } from '../components/ApplicationStatusBadge';
import { TruncatedCellText } from '../components/TruncatedCellText';
import type { ApplicationStatus, PageResponse, StaffApplicationSummaryResponse } from '../types';
import '../styles/recruitment.css';

const PAGE_SIZE = 20;
const MAX_POSTGRES_INT32 = 2147483647;

const STAFF_STATUS_TABS: readonly {
  readonly value: ApplicationStatus | '';
  readonly label: string;
}[] = [
  { value: '', label: 'Tất cả' },
  ...APPLICATION_STATUS_ORDER.map((status) => ({
    value: status,
    label: APPLICATION_STATUS_META[status].label,
  })),
];

interface AppliedStaffFilters {
  readonly companyId?: number;
  readonly jobId?: number;
  readonly status: ApplicationStatus | '';
}

function parseOptionalPositiveInt(
  rawValue: string,
  fieldLabel: string,
): { readonly value?: number; readonly error: string | null } {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { value: undefined, error: null };
  }
  if (!/^\d+$/.test(trimmed)) {
    return { value: undefined, error: `${fieldLabel} phải là số nguyên dương.` };
  }
  if (trimmed.length > 10) {
    return {
      value: undefined,
      error: `${fieldLabel} phải là số nguyên dương (tối đa 10 chữ số).`,
    };
  }
  const parsed = Number(trimmed);
  if (parsed <= 0) {
    return { value: undefined, error: `${fieldLabel} phải là số nguyên dương.` };
  }
  if (parsed > MAX_POSTGRES_INT32) {
    return { value: undefined, error: `${fieldLabel} không được vượt quá ${MAX_POSTGRES_INT32}.` };
  }
  return { value: parsed, error: null };
}

function getMatchBadgeTierClass(score: number): string {
  if (score >= 80) {
    return 'rj-match-badge--high';
  }
  if (score >= 60) {
    return 'rj-match-badge--medium';
  }
  return 'rj-match-badge--low';
}

export const StaffApplicationsPage: React.FC = () => {
  const navigate = useNavigate();

  const companyInputId = useId();
  const companyErrorId = useId();
  const jobInputId = useId();
  const jobErrorId = useId();
  const statusSelectId = useId();
  const tablistId = useId();

  const [companyIdInput, setCompanyIdInput] = useState<string>('');
  const [jobIdInput, setJobIdInput] = useState<string>('');
  const [statusInput, setStatusInput] = useState<ApplicationStatus | ''>('');

  const [companyIdError, setCompanyIdError] = useState<string | null>(null);
  const [jobIdError, setJobIdError] = useState<string | null>(null);

  const [appliedFilters, setAppliedFilters] = useState<AppliedStaffFilters>({
    companyId: undefined,
    jobId: undefined,
    status: '',
  });
  const [page, setPage] = useState<number>(1);
  const [reloadCount, setReloadCount] = useState<number>(0);

  const [pageData, setPageData] = useState<PageResponse<StaffApplicationSummaryResponse> | null>(
    null,
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    const loadApplications = async () => {
      try {
        setLoading(true);
        setError(null);
        const result = await recruitmentApi.listStaffApplications(
          {
            companyId: appliedFilters.companyId,
            jobId: appliedFilters.jobId,
            status: appliedFilters.status,
            page,
            size: PAGE_SIZE,
          },
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setPageData(result);
        }
      } catch (err: unknown) {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setError(mapRecruitmentError(err, 'list'));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void loadApplications();

    return () => controller.abort();
  }, [appliedFilters, page, reloadCount]);

  const handleFilterSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const parsedCompany = parseOptionalPositiveInt(companyIdInput, 'Mã doanh nghiệp');
    const parsedJob = parseOptionalPositiveInt(jobIdInput, 'Mã vị trí');

    setCompanyIdError(parsedCompany.error);
    setJobIdError(parsedJob.error);

    if (parsedCompany.error || parsedJob.error) {
      return;
    }

    setAppliedFilters({
      companyId: parsedCompany.value,
      jobId: parsedJob.value,
      status: statusInput,
    });
    setPage(1);
  };

  const handleResetFilters = () => {
    setCompanyIdInput('');
    setJobIdInput('');
    setStatusInput('');
    setCompanyIdError(null);
    setJobIdError(null);
    setAppliedFilters({
      companyId: undefined,
      jobId: undefined,
      status: '',
    });
    setPage(1);
  };

  const handleQuickTabSelect = (nextStatus: ApplicationStatus | '') => {
    setStatusInput(nextStatus);
    setAppliedFilters((prev) => ({
      ...prev,
      status: nextStatus,
    }));
    setPage(1);
  };

  const items = pageData?.items ?? [];
  const totalItems = pageData?.totalItems ?? 0;
  const totalPages = Math.max(pageData?.totalPages ?? 1, 1);
  const hasActiveFilters =
    appliedFilters.companyId !== undefined ||
    appliedFilters.jobId !== undefined ||
    appliedFilters.status !== '';

  return (
    <RoleHomeLayout
      roleTitle="Nhân viên"
      roleBadgeClass="rj-role-staff"
      roleIcon="briefcase"
      density="dense"
      hideAccountCard
    >
      <section className="rj-stack-md rj-page" aria-labelledby="rec-staff-heading">
        <header className="rj-cmd-header">
          <div className="rj-cmd-header-main">
            <div className="rj-cmd-kicker">Điều phối tuyển dụng</div>
            <h1 id="rec-staff-heading" className="rj-cmd-title">
              Theo dõi hồ sơ ứng tuyển
            </h1>
            <p className="rj-cmd-sub">
              Tra cứu toàn bộ hồ sơ ứng tuyển theo doanh nghiệp, vị trí tuyển dụng và trạng thái xử
              lý trên toàn hệ thống.
            </p>
          </div>
          <div className="rj-cmd-actions">
            <span className="rj-role-badge rj-role-staff">
              <Icon name="briefcase" size={14} />
              <span>Nhân viên • Chỉ đọc</span>
            </span>
            {pageData && (
              <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                Tổng thực từ API: {totalItems} hồ sơ
              </span>
            )}
          </div>
        </header>

        <section
          className="rj-docked-panel rec-table-card"
          aria-label="Bảng theo dõi hồ sơ ứng tuyển"
        >
          <div
            id={tablistId}
            role="tablist"
            aria-label="Lọc nhanh theo trạng thái hồ sơ"
            className="rj-tabs rj-docked-tabs"
          >
            {STAFF_STATUS_TABS.map((tab, tabIndex) => {
              const selected = appliedFilters.status === tab.value;
              return (
                <button
                  key={tab.value || 'ALL'}
                  type="button"
                  role="tab"
                  id={`${tablistId}-tab-${tab.value || 'all'}`}
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  className="rj-tab rj-docked-tab"
                  onClick={() => handleQuickTabSelect(tab.value)}
                  onKeyDown={(event) => {
                    let nextIndex: number;
                    if (event.key === 'ArrowRight') {
                      nextIndex = (tabIndex + 1) % STAFF_STATUS_TABS.length;
                    } else if (event.key === 'ArrowLeft') {
                      nextIndex =
                        (tabIndex - 1 + STAFF_STATUS_TABS.length) % STAFF_STATUS_TABS.length;
                    } else if (event.key === 'Home') {
                      nextIndex = 0;
                    } else if (event.key === 'End') {
                      nextIndex = STAFF_STATUS_TABS.length - 1;
                    } else {
                      return;
                    }
                    event.preventDefault();
                    const nextTab = STAFF_STATUS_TABS[nextIndex];
                    handleQuickTabSelect(nextTab.value);
                    document.getElementById(`${tablistId}-tab-${nextTab.value || 'all'}`)?.focus();
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <form
            className="rj-docked-toolbar rec-filter-card"
            onSubmit={handleFilterSubmit}
            noValidate
          >
            <div className="rec-filter-grid">
              <div className="rj-stack-xs rec-filter-field">
                <label htmlFor={companyInputId} className="rj-label">
                  Mã doanh nghiệp
                </label>
                <input
                  id={companyInputId}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  className="rj-input rj-tabular-nums"
                  value={companyIdInput}
                  onChange={(event) => {
                    setCompanyIdInput(event.target.value);
                    if (companyIdError) {
                      setCompanyIdError(null);
                    }
                  }}
                  placeholder="Ví dụ: 1"
                  aria-invalid={companyIdError ? 'true' : undefined}
                  aria-describedby={companyIdError ? companyErrorId : undefined}
                />
                <div className="rec-error-slot" aria-live="polite">
                  {companyIdError && (
                    <p id={companyErrorId} className="rj-field-error" role="alert">
                      <Icon name="alert-circle" size={14} />
                      <span className="rj-error-state-prefix">Lỗi:</span>{' '}
                      <span>{companyIdError}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="rj-stack-xs rec-filter-field">
                <label htmlFor={jobInputId} className="rj-label">
                  Mã vị trí
                </label>
                <input
                  id={jobInputId}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  className="rj-input rj-tabular-nums"
                  value={jobIdInput}
                  onChange={(event) => {
                    setJobIdInput(event.target.value);
                    if (jobIdError) {
                      setJobIdError(null);
                    }
                  }}
                  placeholder="Ví dụ: 101"
                  aria-invalid={jobIdError ? 'true' : undefined}
                  aria-describedby={jobIdError ? jobErrorId : undefined}
                />
                <div className="rec-error-slot" aria-live="polite">
                  {jobIdError && (
                    <p id={jobErrorId} className="rj-field-error" role="alert">
                      <Icon name="alert-circle" size={14} />
                      <span className="rj-error-state-prefix">Lỗi:</span> <span>{jobIdError}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="rec-filter-field">
                <Select
                  id={statusSelectId}
                  label="Trạng thái xử lý"
                  value={statusInput}
                  onChange={(event) => setStatusInput(event.target.value as ApplicationStatus | '')}
                >
                  <option value="">Tất cả trạng thái</option>
                  {APPLICATION_STATUS_ORDER.map((status) => (
                    <option key={status} value={status}>
                      {APPLICATION_STATUS_META[status].label}
                    </option>
                  ))}
                </Select>
                <div className="rec-error-slot" aria-hidden="true" />
              </div>

              <div className="rj-stack-xs rec-filter-actions-col">
                <div className="rj-row rec-filter-actions">
                  <button type="submit" className="rj-btn rj-btn-primary">
                    <Icon name="sliders" size={16} />
                    <span>Lọc</span>
                  </button>
                  <button
                    type="button"
                    className="rj-btn rj-btn-secondary"
                    onClick={handleResetFilters}
                  >
                    <span>Đặt lại</span>
                  </button>
                </div>
                <div className="rec-error-slot" aria-hidden="true" />
              </div>
            </div>
          </form>

          {loading ? (
            <div className="rj-docked-panel-body">
              <ListSkeleton
                variant="table-row"
                count={6}
                columns={8}
                label="Đang tải danh sách hồ sơ ứng tuyển"
              />
            </div>
          ) : error ? (
            <div className="rj-docked-panel-body">
              <ErrorState
                title="Không thể tải danh sách hồ sơ ứng tuyển"
                message={error}
                onRetry={() => setReloadCount((c) => c + 1)}
              />
            </div>
          ) : items.length === 0 ? (
            <div className="rj-docked-panel-body">
              <EmptyState
                icon="file-text"
                title={
                  hasActiveFilters ? 'Không có hồ sơ phù hợp bộ lọc' : 'Chưa có hồ sơ ứng tuyển nào'
                }
                description={
                  hasActiveFilters
                    ? 'Thử thay đổi điều kiện hoặc đặt lại bộ lọc để xem toàn bộ danh sách.'
                    : 'Các hồ sơ ứng tuyển mới trên hệ thống sẽ được cập nhật tại đây.'
                }
                action={
                  hasActiveFilters ? (
                    <button
                      type="button"
                      className="rj-btn rj-btn-secondary"
                      onClick={handleResetFilters}
                    >
                      Đặt lại bộ lọc
                    </button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <>
              <div className="rec-staff-table-summary">
                <p className="rec-total-summary rj-tabular-nums">
                  Hiển thị {items.length} / {totalItems} hồ sơ
                </p>
              </div>

              <div className="rec-table-scroll">
                <table className="rec-dense-table rec-staff-apps-table">
                  <thead>
                    <tr>
                      <th scope="col">Mã đơn</th>
                      <th scope="col">Ứng viên</th>
                      <th scope="col">Vị trí tuyển dụng</th>
                      <th scope="col">Doanh nghiệp</th>
                      <th scope="col">Độ phù hợp</th>
                      <th scope="col">Trạng thái</th>
                      <th scope="col">Tiến độ / Ngày nộp</th>
                      <th scope="col">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((app) => {
                      const detailUrl = `/staff/applications/${app.id}`;
                      const candidateDisplay =
                        app.candidateName || `Ứng viên #${app.candidateUserId}`;
                      return (
                        <tr
                          key={app.id}
                          className="rec-table-row-clickable"
                          onClick={(event) => {
                            const target = event.target as HTMLElement;
                            if (target.closest('a, button')) {
                              return;
                            }
                            navigate(detailUrl, { state: { backTo: '/staff/applications' } });
                          }}
                        >
                          <td className="rj-tabular-nums">
                            <Link
                              to={detailUrl}
                              state={{ backTo: '/staff/applications' }}
                              className="rj-link"
                            >
                              #{app.id}
                            </Link>
                          </td>
                          <td className="rec-cell-two-line">
                            <div className="rj-row">
                              <UserAvatar name={candidateDisplay} size="sm" />
                              <div className="rj-stack-2xs rj-min-w-0 rj-flex-1">
                                <TruncatedCellText
                                  text={candidateDisplay}
                                  className="rec-cell-ellipsis"
                                />
                                {app.candidateEmail && (
                                  <TruncatedCellText
                                    text={app.candidateEmail}
                                    className="rec-cell-subtext rec-cell-ellipsis"
                                  />
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="rec-cell-two-line">
                            <TruncatedCellText
                              text={app.jobTitle}
                              className="rec-cell-ellipsis rec-cell-clamp-2"
                            />
                          </td>
                          <td className="rec-cell-two-line">
                            <div className="rj-row rec-company-cell">
                              <CompanyAvatar name={app.companyName} size="sm" />
                              <TruncatedCellText
                                text={app.companyName}
                                className="rec-cell-ellipsis rec-cell-clamp-2"
                              />
                            </div>
                          </td>
                          <td className="rj-tabular-nums">
                            <span
                              className={`rj-match-badge ${getMatchBadgeTierClass(app.matchScore)}`}
                            >
                              <Icon name="award" size={14} />
                              <span>{app.matchScore}%</span>
                            </span>
                          </td>
                          <td>
                            <ApplicationStatusBadge status={app.status} />
                          </td>
                          <td className="rec-cell-two-line rj-tabular-nums">
                            <div className="rj-stack-2xs">
                              <span>{app.roundCount} vòng</span>
                              <span className="rec-cell-subtext">
                                {formatApplicationDate(app.createdAt)}
                              </span>
                            </div>
                          </td>
                          <td>
                            <Link
                              to={detailUrl}
                              state={{ backTo: '/staff/applications' }}
                              className="rj-btn rj-btn-secondary rec-table-action-btn"
                              aria-label={`Chi tiết hồ sơ #${app.id}`}
                            >
                              Chi tiết
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="rj-docked-panel-body rec-table-pagination-wrap">
                  <Pagination
                    currentPage={page}
                    totalPages={totalPages}
                    onPageChange={setPage}
                    ariaLabel="Phân trang hồ sơ ứng tuyển"
                  />
                </div>
              )}
            </>
          )}
        </section>
      </section>
    </RoleHomeLayout>
  );
};

export default StaffApplicationsPage;
