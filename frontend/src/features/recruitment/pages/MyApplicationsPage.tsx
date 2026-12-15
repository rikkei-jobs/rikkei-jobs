import React, { useEffect, useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CompanyAvatar } from '../../../shared/components/Avatar';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { PageHeader } from '../../../shared/components/PageHeader';
import { Pagination } from '../../../shared/components/Pagination';
import {
  hasPlayedMotionOnce,
  markMotionPlayed,
  prefersReducedMotion,
  useCountUp,
} from '../../../shared/utils/motion';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  APPLICATION_STATUS_META,
  APPLICATION_STATUS_ORDER,
  formatApplicationDateTime,
  isAbortError,
  isOpenApplicationStatus,
  MAIN_PIPELINE_STATUSES,
  mapRecruitmentError,
  recruitmentApi,
} from '../api/recruitmentApi';
import { ApplicationDetailView } from '../components/ApplicationDetailView';
import { ApplicationStatusBadge } from '../components/ApplicationStatusBadge';
import type { ApplicationStatus, ApplicationSummaryResponse, PageResponse } from '../types';
import '../styles/recruitment.css';

const APPLICATIONS_MOTION_KEY = 'candidate-applications-entrance';
const PAGE_SIZE = 10;

const CARD_STEPPER_SHORT_LABELS: Record<ApplicationStatus, string> = {
  SUBMITTED: 'Đã gửi',
  SCREENING: 'Sàng lọc',
  INTERVIEW: 'Phỏng vấn',
  OFFER: 'Đề nghị',
  HIRED: 'Nhận việc',
  REJECTED: 'Không đạt',
  WITHDRAWN: 'Đã rút',
};

const APPLICATION_FILTER_TABS: readonly {
  readonly value: ApplicationStatus | '';
  readonly label: string;
}[] = [
  { value: '', label: 'Tất cả' },
  ...APPLICATION_STATUS_ORDER.map((status) => ({
    value: status,
    label: APPLICATION_STATUS_META[status].label,
  })),
];

function getCardStepperStates(status: ApplicationStatus): readonly {
  readonly key: ApplicationStatus;
  readonly label: string;
  readonly toneClass: string;
}[] {
  const isRejected = status === 'REJECTED';
  const isWithdrawn = status === 'WITHDRAWN';
  const activeIndex = MAIN_PIPELINE_STATUSES.indexOf(status);

  return MAIN_PIPELINE_STATUSES.map((stepStatus, idx) => {
    if (isRejected) {
      if (idx === 0) {
        return {
          key: stepStatus,
          label: CARD_STEPPER_SHORT_LABELS[stepStatus],
          toneClass: 'is-done',
        };
      }
      if (idx === 1) {
        return {
          key: 'REJECTED',
          label: CARD_STEPPER_SHORT_LABELS.REJECTED,
          toneClass: 'is-rejected',
        };
      }
      return { key: stepStatus, label: CARD_STEPPER_SHORT_LABELS[stepStatus], toneClass: '' };
    }

    if (isWithdrawn) {
      if (idx === 0) {
        return {
          key: stepStatus,
          label: CARD_STEPPER_SHORT_LABELS[stepStatus],
          toneClass: 'is-done',
        };
      }
      if (idx === 1) {
        return {
          key: 'WITHDRAWN',
          label: CARD_STEPPER_SHORT_LABELS.WITHDRAWN,
          toneClass: 'is-withdrawn',
        };
      }
      return { key: stepStatus, label: CARD_STEPPER_SHORT_LABELS[stepStatus], toneClass: '' };
    }

    if (status === 'HIRED') {
      return {
        key: stepStatus,
        label: CARD_STEPPER_SHORT_LABELS[stepStatus],
        toneClass: 'is-done',
      };
    }

    if (idx < activeIndex) {
      return {
        key: stepStatus,
        label: CARD_STEPPER_SHORT_LABELS[stepStatus],
        toneClass: 'is-done',
      };
    }
    if (idx === activeIndex) {
      return {
        key: stepStatus,
        label: CARD_STEPPER_SHORT_LABELS[stepStatus],
        toneClass: 'is-current',
      };
    }
    return { key: stepStatus, label: CARD_STEPPER_SHORT_LABELS[stepStatus], toneClass: '' };
  });
}

interface AnimatedMetricProps {
  readonly value: number;
  readonly active: boolean;
  readonly animate: boolean;
}

const AnimatedMetric: React.FC<AnimatedMetricProps> = ({ value, active, animate }) => {
  const counted = useCountUp(value, active && animate);
  const display = animate ? counted : value;

  return (
    <span className="rj-metric-slot rj-tabular-nums">
      <span className="rj-metric-slot-reserve" aria-hidden="true">
        {value}
      </span>
      <span className="rj-metric-slot-live">{display}</span>
    </span>
  );
};

export const MyApplicationsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const detailIdRaw = searchParams.get('id');

  const tablistId = useId();
  const [playEntrance, setPlayEntrance] = useState<boolean>(
    () => !prefersReducedMotion() && !hasPlayedMotionOnce(APPLICATIONS_MOTION_KEY),
  );

  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | ''>('');
  const [page, setPage] = useState<number>(1);
  const [retryCount, setRetryCount] = useState<number>(0);

  const [pageData, setPageData] = useState<PageResponse<ApplicationSummaryResponse> | null>(null);
  const [loading, setLoading] = useState<boolean>(() => detailIdRaw === null);
  const [error, setError] = useState<string | null>(null);

  const isListReady = detailIdRaw === null && !loading && !error && pageData !== null;

  useEffect(() => {
    if (isListReady) {
      markMotionPlayed(APPLICATIONS_MOTION_KEY);
    }
  }, [isListReady]);

  // Reset entrance once the user leaves the rendered list for a detail view so returning renders final values immediately
  if (detailIdRaw !== null && playEntrance && hasPlayedMotionOnce(APPLICATIONS_MOTION_KEY)) {
    setPlayEntrance(false);
  }

  useEffect(() => {
    if (detailIdRaw !== null) {
      return;
    }

    const controller = new AbortController();

    const loadApplications = async () => {
      try {
        setLoading(true);
        setError(null);
        const result = await recruitmentApi.listMyApplications(
          {
            status: statusFilter,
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
  }, [detailIdRaw, statusFilter, page, retryCount]);

  let pageBody: React.ReactNode;

  if (detailIdRaw !== null) {
    const parsedId = Number(detailIdRaw);
    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      pageBody = (
        <section className="rj-stack-lg rj-page" aria-labelledby="rec-invalid-id">
          <Link to="/candidate/applications" className="rj-btn rj-btn-ghost rec-back-btn">
            <Icon name="arrow-left" size={16} />
            <span>Quay lại danh sách ứng tuyển</span>
          </Link>
          <div className="rj-alert rj-alert-danger" role="alert">
            <Icon name="alert-circle" size={20} />
            <div className="rj-stack-xs">
              <h1 id="rec-invalid-id" className="rec-detail-title">
                Mã hồ sơ không hợp lệ
              </h1>
              <p>Không thể mở chi tiết hồ sơ ứng tuyển với đường dẫn hiện tại.</p>
            </div>
          </div>
        </section>
      );
    } else {
      pageBody = <ApplicationDetailView applicationId={parsedId} />;
    }
  } else {
    const items = pageData?.items ?? [];
    const totalItems = pageData?.totalItems ?? 0;
    const totalPages = Math.max(pageData?.totalPages ?? 1, 1);
    const activeCount = items.filter((item) => isOpenApplicationStatus(item.status)).length;
    const closedCount = items.filter((item) => !isOpenApplicationStatus(item.status)).length;
    // Prevent 1-frame empty-state flash when returning from ?id= before useEffect sets loading=true
    const isListLoading = loading || (detailIdRaw === null && pageData === null && !error);
    const isReady = !isListLoading && !error && pageData !== null;
    const isPaginated = totalPages > 1 || items.length < totalItems;
    const totalLabel = statusFilter !== '' ? 'Đơn phù hợp bộ lọc' : 'Tổng đơn đã nộp';
    const activeLabel = isPaginated ? 'Đang xử lý (trang này)' : 'Đang xử lý';
    const closedLabel = isPaginated ? 'Đã kết thúc (trang này)' : 'Đã kết thúc';

    pageBody = (
      <section className="rj-stack-lg rj-page" aria-label="Ứng tuyển của tôi">
        <PageHeader
          title="Ứng tuyển của tôi"
          subtitle="Theo dõi hồ sơ đã nộp, tiến độ tuyển dụng từng bước và lịch sử cập nhật từ doanh nghiệp."
          actions={
            <div className="rj-row">
              <Link to="/candidate/offers" className="rj-btn rj-btn-secondary">
                <Icon name="mail" size={16} />
                <span>Offer của tôi</span>
              </Link>
              <Link to="/jobs" className="rj-btn rj-btn-secondary">
                <Icon name="search" size={16} />
                <span>Tìm thêm việc làm</span>
              </Link>
            </div>
          }
        />

        {isReady && (
          <div className="rj-metrics-strip" aria-label="Thống kê hồ sơ ứng tuyển">
            <div className="rj-cand-tile rj-stack-xs">
              <span className="rj-page-header-kicker">{totalLabel}</span>
              <strong className="rj-cand-metric-val rec-metric-val rj-tabular-nums">
                <AnimatedMetric value={totalItems} active={isReady} animate={playEntrance} />
              </strong>
            </div>

            <div className="rj-cand-tile rj-stack-xs">
              <span className="rj-page-header-kicker">{activeLabel}</span>
              <strong className="rj-cand-metric-val rec-metric-val rj-tabular-nums">
                <AnimatedMetric value={activeCount} active={isReady} animate={playEntrance} />
              </strong>
            </div>

            <div className="rj-cand-tile rj-stack-xs">
              <span className="rj-page-header-kicker">{closedLabel}</span>
              <strong className="rj-cand-metric-val rec-metric-val rj-tabular-nums">
                <AnimatedMetric value={closedCount} active={isReady} animate={playEntrance} />
              </strong>
            </div>
          </div>
        )}

        <div className="rj-row-between rec-toolbar">
          <div
            id={tablistId}
            role="tablist"
            aria-label="Lọc theo trạng thái đơn ứng tuyển"
            className="rj-tabs"
          >
            {APPLICATION_FILTER_TABS.map((tab, tabIndex) => {
              const selected = statusFilter === tab.value;
              return (
                <button
                  key={tab.value || 'ALL'}
                  type="button"
                  role="tab"
                  id={`${tablistId}-tab-${tab.value || 'all'}`}
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  className="rj-tab"
                  onClick={() => {
                    setPlayEntrance(false);
                    setStatusFilter(tab.value);
                    setPage(1);
                  }}
                  onKeyDown={(event) => {
                    let nextIndex: number;
                    if (event.key === 'ArrowRight') {
                      nextIndex = (tabIndex + 1) % APPLICATION_FILTER_TABS.length;
                    } else if (event.key === 'ArrowLeft') {
                      nextIndex =
                        (tabIndex - 1 + APPLICATION_FILTER_TABS.length) %
                        APPLICATION_FILTER_TABS.length;
                    } else if (event.key === 'Home') {
                      nextIndex = 0;
                    } else if (event.key === 'End') {
                      nextIndex = APPLICATION_FILTER_TABS.length - 1;
                    } else {
                      return;
                    }
                    event.preventDefault();
                    const nextTab = APPLICATION_FILTER_TABS[nextIndex];
                    setPlayEntrance(false);
                    setStatusFilter(nextTab.value);
                    setPage(1);
                    const nextBtn = document.getElementById(
                      `${tablistId}-tab-${nextTab.value || 'all'}`,
                    );
                    nextBtn?.focus();
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {isReady && (
            <p className="rec-total-summary rj-tabular-nums">
              Hiển thị {items.length} / {totalItems} hồ sơ
            </p>
          )}
        </div>

        {isListLoading && (
          <div
            className="rj-stack-md"
            role="status"
            aria-live="polite"
            aria-label="Đang tải danh sách đơn ứng tuyển"
          >
            <span className="rj-sr-only">Đang tải danh sách đơn ứng tuyển...</span>
            <div aria-hidden="true">
              <ListSkeleton variant="card" count={2} />
            </div>
          </div>
        )}

        {!isListLoading && error && (
          <ErrorState
            title="Không thể tải danh sách ứng tuyển"
            message={error}
            onRetry={() => setRetryCount((count) => count + 1)}
          />
        )}

        {!isListLoading && !error && items.length === 0 && (
          <EmptyState
            icon="file-check"
            title={
              statusFilter ? 'Không có đơn ở trạng thái này' : 'Bạn chưa nộp đơn ứng tuyển nào'
            }
            description={
              statusFilter
                ? 'Thử chọn trạng thái khác để xem các hồ sơ ứng tuyển của bạn.'
                : 'Khám phá các vị trí việc làm gợi ý phù hợp với hồ sơ năng lực của bạn để bắt đầu ứng tuyển.'
            }
            action={
              statusFilter ? (
                <button
                  type="button"
                  className="rj-btn rj-btn-secondary"
                  onClick={() => {
                    setPlayEntrance(false);
                    setStatusFilter('');
                    setPage(1);
                  }}
                >
                  Xem tất cả trạng thái
                </button>
              ) : (
                <Link to="/candidate/jobs" className="rj-btn rj-btn-primary">
                  <span>Xem việc làm gợi ý</span>
                  <Icon name="arrow-right" size={16} />
                </Link>
              )
            }
          />
        )}

        {!isListLoading && !error && items.length > 0 && (
          <>
            <div className="rj-stack-md">
              {items.map((application, index) => {
                const cardClasses = [
                  'rj-surface-card',
                  'rj-surface-card--interactive',
                  'rj-stack-md',
                  'rec-card',
                  playEntrance ? 'rj-stagger-item is-staggered' : '',
                ]
                  .filter(Boolean)
                  .join(' ');
                const stepperSteps = getCardStepperStates(application.status);

                return (
                  <article
                    key={application.id}
                    className={cardClasses}
                    style={
                      playEntrance
                        ? ({ '--rec-index': String(index) } as React.CSSProperties)
                        : undefined
                    }
                  >
                    <div className="rj-row-between rec-card-header">
                      <div className="rj-row-start rj-flex-1">
                        <CompanyAvatar name={application.companyName} size="md" />
                        <div className="rj-min-w-0 rj-flex-1">
                          <h2 className="rec-card-title">{application.jobTitle}</h2>
                          <p className="rec-card-company">
                            <Icon name="building" size={16} />
                            <span>{application.companyName}</span>
                          </p>
                        </div>
                      </div>

                      <ApplicationStatusBadge status={application.status} />
                    </div>

                    <ol
                      className="rec-card-stepper"
                      aria-label={`Tiến độ xử lý: ${APPLICATION_STATUS_META[application.status].label}`}
                    >
                      {stepperSteps.map((step, stepIndex) => (
                        <li
                          key={`${application.id}-${step.key}-${stepIndex}`}
                          className={`rec-card-stepper-step${step.toneClass ? ` ${step.toneClass}` : ''}`}
                        >
                          <div className="rec-card-stepper-bar" aria-hidden="true" />
                          <div className="rj-row rec-card-stepper-meta">
                            <span className="rec-card-stepper-node" aria-hidden="true">
                              {step.toneClass === 'is-done' ? (
                                <Icon name="check" size={10} />
                              ) : step.toneClass === 'is-rejected' ? (
                                <Icon name="x" size={10} />
                              ) : (
                                stepIndex + 1
                              )}
                            </span>
                            <span className="rec-card-stepper-label">{step.label}</span>
                          </div>
                        </li>
                      ))}
                    </ol>

                    <div className="rj-row-between rec-card-footer">
                      <div className="rj-row rec-card-meta">
                        <span className="rec-meta-item">
                          <Icon name="calendar" size={14} />
                          <span>
                            Ngày nộp:{' '}
                            <span className="rj-tabular-nums">
                              {formatApplicationDateTime(application.createdAt)}
                            </span>
                          </span>
                        </span>
                        <span className="rec-meta-item">
                          <Icon name="clock" size={14} />
                          <span>
                            Cập nhật:{' '}
                            <span className="rj-tabular-nums">
                              {formatApplicationDateTime(application.updatedAt)}
                            </span>
                          </span>
                        </span>
                      </div>

                      <Link
                        to={`/candidate/applications?id=${application.id}`}
                        className="rj-btn rj-btn-secondary"
                      >
                        <span>Xem chi tiết</span>
                        <Icon name="arrow-right" size={16} />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>

            <Pagination
              currentPage={page}
              totalPages={totalPages}
              totalItems={totalItems}
              ariaLabel="Phân trang đơn ứng tuyển"
              onPageChange={(nextPage) => {
                setPlayEntrance(false);
                setPage(nextPage);
              }}
            />
          </>
        )}
      </section>
    );
  }

  return (
    <RoleHomeLayout
      roleTitle="Ứng viên"
      roleBadgeClass="rj-role-candidate"
      roleIcon="user"
      description="Theo dõi hồ sơ ứng tuyển đã nộp, tiến độ tuyển dụng từng bước và lịch sử cập nhật từ doanh nghiệp."
      hideAccountCard
    >
      {pageBody}
    </RoleHomeLayout>
  );
};

export default MyApplicationsPage;
