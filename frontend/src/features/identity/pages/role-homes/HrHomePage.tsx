import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CompanyAvatar } from '../../../../shared/components/Avatar';
import { Icon } from '../../../../shared/components/Icon';
import { formatDisplayValue, getCompanyStatusLabel } from '../../../../shared/i18n/enumLabels';
import {
  hasPlayedMotionOnce,
  markMotionPlayed,
  navigateWithTransition,
} from '../../../../shared/utils/motion';
import { preloadRouteForPath } from '../../../../shared/utils/routeLazy';
import { getMyCompany } from '../../../company/api/companyProfile';
import type { CompanyProfile } from '../../../company/types/company.types';
import {
  formatApplicationDate,
  recruitmentApi,
  TruncatedCellText,
  type HrJobSummaryResponse,
  type PageResponse,
} from '../../../recruitment';
import '../../../recruitment/styles/recruitment.css';
import { useAuth } from '../../context/useAuth';
import { RoleHomeLayout } from './RoleHomeLayout';

function isValidCompanyProfile(data: unknown): data is CompanyProfile {
  return (
    Boolean(data) &&
    typeof data === 'object' &&
    typeof (data as CompanyProfile).id === 'number' &&
    typeof (data as CompanyProfile).name === 'string' &&
    (data as CompanyProfile).name.trim().length > 0
  );
}

function isValidHrJobsPage(data: unknown): data is PageResponse<HrJobSummaryResponse> {
  return (
    Boolean(data) &&
    typeof data === 'object' &&
    Array.isArray((data as PageResponse<HrJobSummaryResponse>).items) &&
    typeof (data as PageResponse<HrJobSummaryResponse>).totalItems === 'number'
  );
}

function getJobStatusLabel(job: HrJobSummaryResponse): {
  readonly label: string;
  readonly className: string;
} {
  if (job.expired) {
    return { label: 'Đã hết hạn', className: 'rec-status-badge rec-status-badge--rejected' };
  }
  if (job.status === 'APPROVED' || job.status === 'OPEN') {
    return { label: 'Đang mở', className: 'rec-status-badge rec-status-badge--hired' };
  }
  if (job.status === 'CLOSED') {
    return { label: 'Đã đóng', className: 'rec-status-badge rec-status-badge--withdrawn' };
  }
  return { label: 'Bản nháp', className: 'rec-status-badge rec-status-badge--submitted' };
}

export const HrHomePage: React.FC = () => {
  const { user, accessToken } = useAuth();
  const navigate = useNavigate();

  const [playEntrance] = useState<boolean>(() => !hasPlayedMotionOnce('hr-home-entrance'));
  useEffect(() => {
    markMotionPlayed('hr-home-entrance');
  }, []);

  const canFetchLiveData = Boolean(
    accessToken && accessToken !== 'dev-preview-token' && user?.role === 'HR',
  );

  const [isLoading, setIsLoading] = useState<boolean>(canFetchLiveData);
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [companyError, setCompanyError] = useState<string | null>(null);
  const [jobsPage, setJobsPage] = useState<PageResponse<HrJobSummaryResponse> | null>(null);

  useEffect(() => {
    if (!canFetchLiveData) {
      return undefined;
    }

    let cancelled = false;
    const controller = new AbortController();

    const loadDashboardData = async () => {
      try {
        const data = await getMyCompany(controller.signal);
        if (cancelled || controller.signal.aborted) {
          return;
        }
        setCompany(isValidCompanyProfile(data) ? data : null);
        setCompanyError(null);
      } catch {
        if (cancelled || controller.signal.aborted) {
          return;
        }
        setCompany(null);
        setCompanyError('Không thể tải hồ sơ doanh nghiệp lúc này.');
      } finally {
        if (!cancelled && !controller.signal.aborted) {
          setIsLoading(false);
        }
      }

      if (cancelled || controller.signal.aborted) {
        return;
      }

      try {
        const jobsData = await recruitmentApi.listHrJobs({ page: 1, size: 5 }, controller.signal);
        if (!cancelled && !controller.signal.aborted) {
          setJobsPage(isValidHrJobsPage(jobsData) ? jobsData : null);
        }
      } catch {
        if (!cancelled && !controller.signal.aborted) {
          setJobsPage(null);
        }
      }
    };

    void loadDashboardData();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [canFetchLiveData]);

  const missingFieldsCount = useMemo(() => {
    if (!company) {
      return 0;
    }
    const fields = [
      company.industry,
      company.size,
      company.website,
      company.address,
      company.city,
      company.description,
    ];
    return fields.filter((val) => !val || val.trim().length === 0).length;
  }, [company]);

  const profileCompletionPct = useMemo(() => {
    if (!company) {
      return null;
    }
    const checklist = [
      Boolean(company.logoUrl),
      Boolean(company.industry && company.industry.trim().length > 0),
      Boolean(company.size && company.size.trim().length > 0),
      Boolean(company.website && company.website.trim().length > 0),
      Boolean(company.address && company.address.trim().length > 0),
      Boolean(company.city && company.city.trim().length > 0),
      Boolean(company.description && company.description.trim().length > 0),
    ];
    const done = checklist.filter(Boolean).length;
    return Math.round((done / checklist.length) * 100);
  }, [company]);

  const nextAction = useMemo(() => {
    if (!company) {
      return {
        title: 'Quản lý thông tin giới thiệu và logo doanh nghiệp',
        detail:
          'Mở trang hồ sơ công ty để kiểm tra thông tin pháp lý và cập nhật dữ liệu hiển thị tới ứng viên.',
      };
    }
    if (!company.logoUrl) {
      return {
        title: `Tải lên logo cho ${company.name}`,
        detail:
          'Doanh nghiệp chưa có logo hiển thị. Hãy tải lên ảnh JPG hoặc PNG (tối đa 2 MB) để ứng viên dễ nhận diện.',
      };
    }
    if (missingFieldsCount > 0) {
      return {
        title: `Hoàn thiện ${missingFieldsCount} mục giới thiệu của ${company.name}`,
        detail:
          'Bổ sung đầy đủ ngành nghề, quy mô, trang web và mô tả giúp học viên hiểu rõ môi trường làm việc.',
      };
    }
    return {
      title: `Hồ sơ ${company.name} đã sẵn sàng hiển thị tới ứng viên`,
      detail:
        'Thông tin doanh nghiệp và logo đã đầy đủ. Bạn có thể rà soát lại bất cứ lúc nào khi có thay đổi.',
    };
  }, [company, missingFieldsCount]);

  const handleRouteLink = (event: React.MouseEvent<HTMLAnchorElement>, to: string) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    void navigateWithTransition(
      () => navigate(to),
      () => preloadRouteForPath(to),
    );
  };

  return (
    <RoleHomeLayout
      roleTitle="HR"
      roleBadgeClass="rj-role-hr"
      roleIcon="building"
      description="Quản lý hồ sơ doanh nghiệp, sàng lọc ứng viên và điều phối quy trình tuyển dụng trên Rikkei Jobs."
      density="dense"
      isLoading={isLoading}
    >
      <div className={`rj-role-home rj-stack-md${playEntrance ? ' is-entering' : ''}`}>
        <header className="rj-cmd-header" aria-labelledby="hr-hero-heading">
          <div className="rj-row rj-flex-1 rj-min-w-0">
            {company && (
              <CompanyAvatar name={company.name} logoUrl={company.logoUrl ?? undefined} size="lg" />
            )}
            <div className="rj-cmd-header-main">
              <div className="rj-cmd-kicker">
                <span className="rj-role-badge rj-role-hr">
                  <Icon name="building" size={14} />
                  <span>Không gian doanh nghiệp</span>
                </span>
                {company && <span>{getCompanyStatusLabel(company.status)}</span>}
              </div>
              <h1 id="hr-hero-heading" className="rj-cmd-title">
                {company ? company.name : 'Điều phối tuyển dụng doanh nghiệp'}
              </h1>
              <p className="rj-cmd-sub">
                {user?.fullName || 'Người dùng'} • Quản lý hồ sơ doanh nghiệp, sàng lọc ứng viên và
                điều phối quy trình tuyển dụng trên Rikkei Jobs.
              </p>
            </div>
          </div>

          <div className="rj-cmd-actions">
            <Link
              to="/hr/company"
              className="rj-btn rj-btn-primary"
              onMouseEnter={() => {
                void preloadRouteForPath('/hr/company');
              }}
              onFocus={() => {
                void preloadRouteForPath('/hr/company');
              }}
              onClick={(e) => handleRouteLink(e, '/hr/company')}
            >
              <Icon name="building" size={18} />
              <span>Mở hồ sơ công ty</span>
            </Link>

            <Link
              to="/hr/recruitment"
              className="rj-btn rj-btn-secondary"
              onMouseEnter={() => {
                void preloadRouteForPath('/hr/recruitment');
              }}
              onFocus={() => {
                void preloadRouteForPath('/hr/recruitment');
              }}
              onClick={(e) => handleRouteLink(e, '/hr/recruitment')}
            >
              <Icon name="user-check" size={18} />
              <span>Mở tuyển dụng</span>
            </Link>

            <Link
              to="/hr/interviews"
              className="rj-btn rj-btn-secondary"
              onMouseEnter={() => {
                void preloadRouteForPath('/hr/interviews');
              }}
              onFocus={() => {
                void preloadRouteForPath('/hr/interviews');
              }}
              onClick={(e) => handleRouteLink(e, '/hr/interviews')}
            >
              <Icon name="calendar" size={18} />
              <span>Lịch phỏng vấn</span>
            </Link>
            <Link
              to="/hr/board"
              className="rj-btn rj-btn-secondary"
              onMouseEnter={() => {
                void preloadRouteForPath('/hr/board');
              }}
              onFocus={() => {
                void preloadRouteForPath('/hr/board');
              }}
              onClick={(e) => handleRouteLink(e, '/hr/board')}
            >
              <Icon name="sliders" size={18} />
              <span>Bảng Kanban</span>
            </Link>
          </div>
        </header>

        <section className="rj-kpi-ribbon" aria-label="Chỉ số doanh nghiệp">
          <div className="rj-kpi-cell">
            <span className="rj-kpi-label">Tin tuyển dụng</span>
            <strong className="rj-kpi-val rj-tabular-nums">
              {jobsPage ? jobsPage.totalItems : '—'}
            </strong>
            <span className="rj-kpi-meta">Tổng tin của doanh nghiệp</span>
          </div>
          <div className="rj-kpi-cell">
            <span className="rj-kpi-label">
              {jobsPage && jobsPage.totalItems > jobsPage.items.length
                ? 'Tin đang mở (trang 1)'
                : 'Tin đang mở'}
            </span>
            <strong className="rj-kpi-val rj-tabular-nums">
              {jobsPage
                ? jobsPage.items.filter(
                    (job) => !job.expired && (job.status === 'APPROVED' || job.status === 'OPEN'),
                  ).length
                : '—'}
            </strong>
            <span className="rj-kpi-meta">Đã duyệt &amp; còn hạn nộp</span>
          </div>
          <div className="rj-kpi-cell">
            <span className="rj-kpi-label">Hồ sơ hoàn thiện</span>
            <strong className="rj-kpi-val rj-tabular-nums">
              {profileCompletionPct !== null ? `${profileCompletionPct}%` : '—'}
            </strong>
            {profileCompletionPct !== null && (
              <div className="rec-hr-progress-track" aria-hidden="true">
                <div
                  className="rec-hr-progress-fill"
                  style={{ width: `${profileCompletionPct}%` }}
                />
              </div>
            )}
          </div>
          <div className="rj-kpi-cell">
            <span className="rj-kpi-label">Mục cần bổ sung</span>
            <strong className="rj-kpi-val rj-tabular-nums">
              {company ? (missingFieldsCount > 0 ? `${missingFieldsCount} mục` : 'Đầy đủ') : '—'}
            </strong>
            <span className="rj-kpi-meta">
              {company ? (company.logoUrl ? 'Đã có logo' : 'Chưa tải lên logo') : 'Đang đồng bộ'}
            </span>
          </div>
        </section>

        <div className="rj-split-console rj-split-65-35 rec-hr-home-grid">
          <section className="rj-docked-panel" aria-labelledby="hr-recent-jobs-heading">
            <div className="rj-docked-panel-head">
              <div>
                <h2 id="hr-recent-jobs-heading" className="rj-docked-panel-title">
                  Tin tuyển dụng gần đây
                </h2>
                <p className="rj-cmd-sub">
                  Theo dõi trạng thái và hạn nộp hồ sơ của các vị trí thuộc doanh nghiệp.
                </p>
              </div>
            </div>

            <div className="rj-docked-panel-body">
              {jobsPage && jobsPage.items.length > 0 ? (
                <div className="rec-table-scroll">
                  <table className="rec-dense-table">
                    <thead>
                      <tr>
                        <th>Vị trí tuyển dụng</th>
                        <th>Trạng thái</th>
                        <th>Hạn nộp</th>
                        <th>Cập nhật</th>
                        <th>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {jobsPage.items.map((job) => {
                        const jobBadge = getJobStatusLabel(job);
                        return (
                          <tr key={job.id}>
                            <td className="rec-cell-two-line">
                              <TruncatedCellText
                                text={job.title}
                                className="rec-cell-ellipsis rec-cell-clamp-2"
                              />
                            </td>
                            <td>
                              <span className={jobBadge.className}>{jobBadge.label}</span>
                            </td>
                            <td className="rj-tabular-nums">
                              {job.deadline ? formatApplicationDate(job.deadline) : '—'}
                            </td>
                            <td className="rj-tabular-nums">
                              {formatApplicationDate(job.updatedAt)}
                            </td>
                            <td>
                              <Link
                                to={`/hr/jobs/${job.id}/applications`}
                                className="rj-link"
                                onClick={(e) =>
                                  handleRouteLink(e, `/hr/jobs/${job.id}/applications`)
                                }
                              >
                                Xem hồ sơ
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rj-empty-state">
                  <Icon name="briefcase" size={24} />
                  <p>
                    {jobsPage
                      ? 'Chưa có tin tuyển dụng nào thuộc doanh nghiệp.'
                      : 'Chưa có dữ liệu tin tuyển dụng gần đây.'}
                  </p>
                </div>
              )}
            </div>
          </section>

          <aside className="rj-stack-md">
            <section className="rj-docked-panel" aria-labelledby="hr-company-summary-heading">
              <div className="rj-docked-panel-head">
                <div>
                  <h2 id="hr-company-summary-heading" className="rj-docked-panel-title">
                    Thông số doanh nghiệp
                  </h2>
                  <p className="rj-cmd-sub">
                    Thông tin doanh nghiệp hiển thị tới ứng viên Rikkei Education.
                  </p>
                </div>
                <Link
                  to="/hr/company"
                  className="rj-btn rj-btn-secondary rj-btn-sm"
                  onMouseEnter={() => {
                    void preloadRouteForPath('/hr/company');
                  }}
                  onFocus={() => {
                    void preloadRouteForPath('/hr/company');
                  }}
                  onClick={(e) => handleRouteLink(e, '/hr/company')}
                >
                  <Icon name="building" size={16} />
                  <span>Hồ sơ công ty</span>
                </Link>
              </div>

              <div className="rj-docked-panel-body rj-role-async-slot rj-hr-company-slot rj-stack-sm">
                {isLoading ? (
                  <div
                    className="rj-stack-sm rj-role-slot-skeleton"
                    role="status"
                    aria-label="Đang tải hồ sơ doanh nghiệp"
                  >
                    <div className="rj-skeleton rj-skeleton-card" />
                    <div className="rj-skeleton rj-skeleton-card" />
                  </div>
                ) : companyError ? (
                  <div className="rj-empty-state" role="status">
                    <Icon name="alert-circle" size={24} />
                    <p>{companyError}</p>
                  </div>
                ) : company ? (
                  <>
                    <div
                      className={`rj-alert ${company.logoUrl && missingFieldsCount === 0 ? 'rj-alert-success' : 'rj-alert-warning'}`}
                    >
                      <Icon
                        name={
                          company.logoUrl && missingFieldsCount === 0
                            ? 'check-circle'
                            : 'alert-circle'
                        }
                        size={18}
                      />
                      <div className="rj-stack-xs">
                        <strong>{nextAction.title}</strong>
                        <span>{nextAction.detail}</span>
                      </div>
                    </div>

                    <table className="rj-info-table rj-density-dense">
                      <tbody>
                        <tr>
                          <th>Mã số thuế</th>
                          <td className="rj-tabular-nums">{formatDisplayValue(company.taxCode)}</td>
                        </tr>
                        <tr>
                          <th>Trạng thái</th>
                          <td>{getCompanyStatusLabel(company.status)}</td>
                        </tr>
                        <tr>
                          <th>Logo doanh nghiệp</th>
                          <td>{company.logoUrl ? 'Đã có logo' : 'Chưa có logo'}</td>
                        </tr>
                        <tr>
                          <th>Ngành nghề &amp; quy mô</th>
                          <td>
                            {formatDisplayValue(company.industry)} •{' '}
                            {formatDisplayValue(company.size)}
                          </td>
                        </tr>
                        <tr>
                          <th>Địa điểm</th>
                          <td>{formatDisplayValue(company.city || company.address)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </>
                ) : (
                  <div className="rj-empty-state">
                    <Icon name="building" size={24} />
                    <p>
                      Mở trang Hồ sơ công ty để xem thông tin pháp lý và cập nhật giới thiệu doanh
                      nghiệp.
                    </p>
                  </div>
                )}
              </div>
            </section>

            <section className="rj-docked-panel" aria-labelledby="hr-roadmap-heading">
              <div className="rj-docked-panel-head">
                <h2 id="hr-roadmap-heading" className="rj-docked-panel-title">
                  Tính năng sắp ra mắt
                </h2>
              </div>
              <div className="rj-docked-panel-body">
                <ul className="rj-list-reset rj-stack-sm">
                  <li className="rj-cand-tile rj-row-between">
                    <div>
                      <strong className="rj-cand-skill">Đăng tin tuyển dụng</strong>
                      <p className="rj-cand-meta">
                        Tạo và quản lý tin tuyển dụng kết nối với học viên Rikkei.
                      </p>
                    </div>
                    <Link to="/hr/jobs" className="rj-btn rj-btn-secondary rj-btn-sm">
                      Quản lý JD
                    </Link>
                  </li>
                  <li className="rj-cand-tile rj-row-between">
                    <div>
                      <strong className="rj-cand-skill">Thực tập sinh IOC</strong>
                      <p className="rj-cand-meta">
                        Theo dõi đợt thực tập và tiếp nhận thực tập sinh từ Rikkei Education.
                      </p>
                    </div>
                    <span className="rj-card-soon-badge">Sắp ra mắt</span>
                  </li>
                </ul>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </RoleHomeLayout>
  );
};

export default HrHomePage;
