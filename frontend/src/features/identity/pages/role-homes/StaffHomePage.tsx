import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserAvatar } from '../../../../shared/components/Avatar';
import { EmptyState } from '../../../../shared/components/EmptyState';
import { ErrorState } from '../../../../shared/components/ErrorState';
import { Icon } from '../../../../shared/components/Icon';
import { ListSkeleton } from '../../../../shared/components/ListSkeleton';
import { formatDisplayValue } from '../../../../shared/i18n/enumLabels';
import {
  hasPlayedMotionOnce,
  markMotionPlayed,
  navigateWithTransition,
} from '../../../../shared/utils/motion';
import { preloadRouteForPath } from '../../../../shared/utils/routeLazy';
import {
  fetchTargetPositions,
  staffDataSyncApi,
  type DataSyncPageResponse,
  type SyncRunResponse,
  type TargetPosition,
} from '../../../candidate';
import {
  ApplicationStatusBadge,
  TruncatedCellText,
  formatApplicationDate,
  formatApplicationDateTime,
  recruitmentApi,
  type PageResponse,
  type StaffApplicationSummaryResponse,
} from '../../../recruitment';
import '../../../recruitment/styles/recruitment.css';
import { useAuth } from '../../context/useAuth';
import { RoleHomeLayout } from './RoleHomeLayout';

function isValidPageResponse<T>(data: unknown): data is PageResponse<T> {
  return (
    Boolean(data) &&
    typeof data === 'object' &&
    Array.isArray((data as PageResponse<T>).items) &&
    typeof (data as PageResponse<T>).totalItems === 'number'
  );
}

function getSyncStatusLabel(status: SyncRunResponse['status']): string {
  return status === 'SUCCESS' ? 'Thành công' : 'Thất bại';
}

export const StaffHomePage: React.FC = () => {
  const { user, accessToken } = useAuth();
  const navigate = useNavigate();

  const [playEntrance] = useState<boolean>(() => !hasPlayedMotionOnce('staff-home-entrance'));
  useEffect(() => {
    markMotionPlayed('staff-home-entrance');
  }, []);

  const canFetchLiveData = Boolean(
    accessToken && accessToken !== 'dev-preview-token' && user?.role === 'STAFF',
  );

  const [isPositionsLoading, setIsPositionsLoading] = useState<boolean>(canFetchLiveData);
  const [positionsLoaded, setPositionsLoaded] = useState<boolean>(false);
  const [positions, setPositions] = useState<readonly TargetPosition[]>([]);
  const [positionsError, setPositionsError] = useState<string | null>(null);

  const [isAppsLoading, setIsAppsLoading] = useState<boolean>(canFetchLiveData);
  const [applicationsPage, setApplicationsPage] =
    useState<PageResponse<StaffApplicationSummaryResponse> | null>(null);
  const [applicationsError, setApplicationsError] = useState<string | null>(null);

  const [isSyncRunsLoading, setIsSyncRunsLoading] = useState<boolean>(canFetchLiveData);
  const [syncRunsPage, setSyncRunsPage] = useState<DataSyncPageResponse<SyncRunResponse> | null>(
    null,
  );
  const [syncRunsError, setSyncRunsError] = useState<string | null>(null);

  const [reloadSeq, setReloadSeq] = useState(0);
  const reload = () => {
    setIsPositionsLoading(true);
    setIsAppsLoading(true);
    setIsSyncRunsLoading(true);
    setReloadSeq((seq) => seq + 1);
  };

  useEffect(() => {
    if (!canFetchLiveData) {
      return undefined;
    }

    let cancelled = false;
    const controller = new AbortController();

    const loadPositions = async () => {
      try {
        const data = await fetchTargetPositions(controller.signal);
        if (cancelled || controller.signal.aborted) {
          return;
        }
        setPositions(Array.isArray(data) ? data : []);
        setPositionsError(null);
        setPositionsLoaded(true);
      } catch {
        if (cancelled || controller.signal.aborted) {
          return;
        }
        setPositions([]);
        setPositionsError('Chưa thể tải danh mục vị trí mục tiêu lúc này.');
        setPositionsLoaded(false);
      } finally {
        if (!cancelled && !controller.signal.aborted) {
          setIsPositionsLoading(false);
        }
      }
    };

    const loadApplications = async () => {
      try {
        const data = await recruitmentApi.listStaffApplications(
          { page: 1, size: 5 },
          controller.signal,
        );
        if (cancelled || controller.signal.aborted) {
          return;
        }
        setApplicationsPage(
          isValidPageResponse<StaffApplicationSummaryResponse>(data) ? data : null,
        );
        setApplicationsError(null);
      } catch {
        if (cancelled || controller.signal.aborted) {
          return;
        }
        setApplicationsPage(null);
        setApplicationsError('Chưa thể tải danh sách hồ sơ ứng tuyển mới nhất lúc này.');
      } finally {
        if (!cancelled && !controller.signal.aborted) {
          setIsAppsLoading(false);
        }
      }
    };

    const loadSyncRuns = async () => {
      try {
        const data = await staffDataSyncApi.listSyncRuns({ page: 1, size: 5 }, controller.signal);
        if (cancelled || controller.signal.aborted) {
          return;
        }
        setSyncRunsPage(isValidPageResponse<SyncRunResponse>(data) ? data : null);
        setSyncRunsError(null);
      } catch {
        if (cancelled || controller.signal.aborted) {
          return;
        }
        setSyncRunsPage(null);
        setSyncRunsError('Chưa thể tải lịch sử đồng bộ dữ liệu lúc này.');
      } finally {
        if (!cancelled && !controller.signal.aborted) {
          setIsSyncRunsLoading(false);
        }
      }
    };

    void Promise.allSettled([loadPositions(), loadApplications(), loadSyncRuns()]);

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [canFetchLiveData, reloadSeq]);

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

  const recentApps = applicationsPage?.items ?? [];
  const latestSyncRun = syncRunsPage?.items[0] ?? null;
  const latestSyncKpiText = syncRunsPage
    ? latestSyncRun
      ? getSyncStatusLabel(latestSyncRun.status)
      : 'Chưa có'
    : '—';

  return (
    <RoleHomeLayout
      roleTitle="Nhân viên"
      roleBadgeClass="rj-role-staff"
      roleIcon="briefcase"
      description="Điều phối hồ sơ ứng tuyển toàn hệ thống, danh mục vị trí mục tiêu và đồng bộ dữ liệu ngoài."
      density="dense"
      isLoading={isPositionsLoading || isAppsLoading || isSyncRunsLoading}
    >
      <div className={`rj-role-home rj-stack-md${playEntrance ? ' is-entering' : ''}`}>
        <header className="rj-cmd-header" aria-labelledby="staff-hero-heading">
          <div className="rj-cmd-header-main">
            <div className="rj-cmd-kicker">
              <span className="rj-role-badge rj-role-staff">
                <Icon name="briefcase" size={14} />
                <span>Duyệt hồ sơ &amp; doanh nghiệp</span>
              </span>
            </div>
            <h1 id="staff-hero-heading" className="rj-cmd-title">
              Trung tâm điều phối vận hành
            </h1>
            <p className="rj-cmd-sub">
              {user?.fullName || 'Người dùng'} • Điều phối hồ sơ ứng tuyển toàn hệ thống, theo dõi
              vị trí mục tiêu chuẩn và kiểm tra đồng bộ dữ liệu ngoài.
            </p>
          </div>
          <div className="rj-cmd-actions">
            <Link
              to="/staff/applications"
              className="rj-btn rj-btn-primary"
              onMouseEnter={() => {
                void preloadRouteForPath('/staff/applications');
              }}
              onFocus={() => {
                void preloadRouteForPath('/staff/applications');
              }}
              onClick={(e) => handleRouteLink(e, '/staff/applications')}
            >
              <Icon name="file-text" size={18} />
              <span>Theo dõi hồ sơ ứng tuyển</span>
            </Link>

            <Link
              to="/staff/board"
              className="rj-btn rj-btn-secondary"
              onMouseEnter={() => {
                void preloadRouteForPath('/staff/board');
              }}
              onFocus={() => {
                void preloadRouteForPath('/staff/board');
              }}
              onClick={(e) => handleRouteLink(e, '/staff/board')}
            >
              <Icon name="sliders" size={18} />
              <span>Bảng Kanban</span>
            </Link>
          </div>
        </header>

        <section className="rj-kpi-ribbon" aria-label="Chỉ số vận hành nhân viên">
          <div className="rj-kpi-cell">
            <span className="rj-kpi-label">Tổng hồ sơ hệ thống</span>
            <strong className="rj-kpi-val rj-tabular-nums">
              {applicationsPage ? applicationsPage.totalItems : '—'}
            </strong>
            <span className="rj-kpi-meta">Hồ sơ ứng tuyển toàn hệ thống</span>
          </div>
          <div className="rj-kpi-cell">
            <span className="rj-kpi-label">Số lượt đồng bộ</span>
            <strong className="rj-kpi-val rj-tabular-nums">
              {syncRunsPage ? syncRunsPage.totalItems : '—'}
            </strong>
            <span className="rj-kpi-meta">Từ LMS, khảo thí &amp; thực tập</span>
          </div>
          <div className="rj-kpi-cell">
            <span className="rj-kpi-label">Vị trí mục tiêu chuẩn</span>
            <strong className="rj-kpi-val rj-tabular-nums">
              {positionsLoaded ? positions.length : '—'}
            </strong>
            <span className="rj-kpi-meta">Danh mục chuẩn năng lực</span>
          </div>
          <div className="rj-kpi-cell">
            <span className="rj-kpi-label">Trạng thái đồng bộ gần nhất</span>
            <strong className="rj-kpi-val">{latestSyncKpiText}</strong>
            <span className="rj-kpi-meta">
              {latestSyncRun
                ? formatApplicationDateTime(latestSyncRun.startedAt)
                : 'Chưa có lượt chạy'}
            </span>
          </div>
        </section>

        <div className="rj-split-console rj-split-65-35 rj-staff-grid">
          <section className="rj-docked-panel" aria-labelledby="staff-applications-heading">
            <div className="rj-docked-panel-head">
              <div>
                <h2 id="staff-applications-heading" className="rj-docked-panel-title">
                  Hồ sơ ứng tuyển mới nhất
                  {applicationsPage ? ` (${applicationsPage.totalItems})` : ''}
                </h2>
                <p className="rj-cmd-sub">
                  5 hồ sơ ứng tuyển mới nhất trên toàn hệ thống (chỉ đọc).
                </p>
              </div>
              <Link
                to="/staff/applications"
                className="rj-btn rj-btn-secondary rj-btn-sm"
                onMouseEnter={() => {
                  void preloadRouteForPath('/staff/applications');
                }}
                onFocus={() => {
                  void preloadRouteForPath('/staff/applications');
                }}
                onClick={(e) => handleRouteLink(e, '/staff/applications')}
              >
                <span>Mở danh sách đầy đủ</span>
                <Icon name="arrow-right" size={16} />
              </Link>
            </div>

            <div className="rj-docked-panel-body">
              {isAppsLoading ? (
                <ListSkeleton
                  variant="table-row"
                  count={5}
                  columns={5}
                  label="Đang tải danh sách hồ sơ ứng tuyển mới nhất"
                />
              ) : applicationsError ? (
                <ErrorState
                  title="Không thể tải hồ sơ ứng tuyển mới nhất"
                  headingLevel={3}
                  message={applicationsError}
                  onRetry={reload}
                />
              ) : recentApps.length === 0 ? (
                <EmptyState
                  compact
                  headingLevel={3}
                  icon="file-text"
                  title="Chưa có hồ sơ ứng tuyển nào"
                  description="Các hồ sơ ứng tuyển mới trên hệ thống sẽ được cập nhật tại đây."
                />
              ) : (
                <div className="rec-table-scroll">
                  <table className="rec-dense-table rec-staff-home-table">
                    <thead>
                      <tr>
                        <th scope="col">Ứng viên</th>
                        <th scope="col">Vị trí &amp; Doanh nghiệp</th>
                        <th scope="col">Trạng thái</th>
                        <th scope="col">Ngày nộp</th>
                        <th scope="col">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentApps.map((app) => {
                        const detailUrl = `/staff/applications/${app.id}`;
                        const candidateDisplay =
                          app.candidateName || `Ứng viên #${app.candidateUserId}`;
                        return (
                          <tr key={app.id}>
                            <td>
                              <div className="rj-row">
                                <UserAvatar name={candidateDisplay} size="sm" />
                                <TruncatedCellText
                                  text={candidateDisplay}
                                  className="rec-cell-ellipsis"
                                />
                              </div>
                            </td>
                            <td className="rec-cell-two-line">
                              <div className="rj-stack-2xs rec-staff-job-cell">
                                <TruncatedCellText
                                  text={app.jobTitle}
                                  className="rec-cell-ellipsis"
                                />
                                <TruncatedCellText
                                  text={app.companyName}
                                  className="rec-cell-subtext rec-cell-ellipsis"
                                />
                              </div>
                            </td>
                            <td>
                              <ApplicationStatusBadge status={app.status} />
                            </td>
                            <td className="rj-tabular-nums">
                              {formatApplicationDate(app.createdAt)}
                            </td>
                            <td>
                              <Link
                                to={detailUrl}
                                state={{ backTo: '/staff' }}
                                className="rj-link"
                                onClick={(e) => handleRouteLink(e, detailUrl)}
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
              )}
            </div>
          </section>

          <aside className="rj-stack-md" aria-label="Danh mục chuẩn và lối tắt đồng bộ">
            <section className="rj-docked-panel" aria-labelledby="staff-positions-heading">
              <div className="rj-docked-panel-head">
                <div>
                  <h2 id="staff-positions-heading" className="rj-docked-panel-title">
                    Danh mục vị trí mục tiêu hiện hành
                    {positionsLoaded ? ` (${positions.length})` : ''}
                  </h2>
                  <p className="rj-cmd-sub">
                    Các vị trí chuẩn dùng để đối chiếu mức độ sẵn sàng của học viên.
                  </p>
                </div>
              </div>

              <div className="rj-docked-panel-body rj-role-async-slot rj-staff-positions-slot">
                {isPositionsLoading ? (
                  <ListSkeleton
                    variant="card"
                    count={2}
                    label="Đang tải danh mục vị trí"
                    className="rj-role-slot-skeleton"
                  />
                ) : positionsError ? (
                  <ErrorState
                    title="Không thể tải vị trí mục tiêu"
                    headingLevel={3}
                    message={positionsError}
                    onRetry={reload}
                  />
                ) : positions.length === 0 ? (
                  <EmptyState
                    compact
                    headingLevel={3}
                    icon="briefcase"
                    title="Chưa có dữ liệu vị trí mục tiêu"
                    description="Danh mục vị trí chuẩn sẽ xuất hiện tại đây khi có dữ liệu."
                  />
                ) : (
                  <table className="rj-info-table rj-density-dense">
                    <tbody>
                      {positions.map((pos) => (
                        <tr key={pos.id}>
                          <th>{pos.name}</th>
                          <td>{formatDisplayValue(pos.description || pos.code)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>

            <section className="rj-docked-panel" aria-labelledby="staff-sync-shortcut-heading">
              <div className="rj-docked-panel-head">
                <div>
                  <h2 id="staff-sync-shortcut-heading" className="rj-docked-panel-title">
                    Đồng bộ dữ liệu ngoài
                  </h2>
                  <p className="rj-cmd-sub">
                    Theo dõi lượt chạy từ LMS, bài thi, thực tập PM và chỉnh sửa dữ liệu.
                  </p>
                </div>
                <Link
                  to="/staff/data-sync"
                  className="rj-btn rj-btn-secondary rj-btn-sm"
                  onMouseEnter={() => {
                    void preloadRouteForPath('/staff/data-sync');
                  }}
                  onFocus={() => {
                    void preloadRouteForPath('/staff/data-sync');
                  }}
                  onClick={(e) => handleRouteLink(e, '/staff/data-sync')}
                >
                  <Icon name="refresh" size={16} />
                  <span>Mở đồng bộ dữ liệu</span>
                </Link>
              </div>

              <div className="rj-docked-panel-body">
                {isSyncRunsLoading ? (
                  <ListSkeleton
                    variant="card"
                    count={1}
                    label="Đang tải trạng thái đồng bộ gần nhất"
                  />
                ) : syncRunsError ? (
                  <ErrorState
                    title="Không thể tải trạng thái đồng bộ"
                    headingLevel={3}
                    message={syncRunsError}
                    onRetry={reload}
                  />
                ) : latestSyncRun ? (
                  <div className="rj-cand-tile rj-stack-xs">
                    <div className="rj-row-between">
                      <span className="rj-kpi-label">Lượt chạy gần nhất</span>
                      <span
                        className={`rj-badge ${
                          latestSyncRun.status === 'SUCCESS' ? 'rj-badge-success' : 'rj-badge-error'
                        }`}
                      >
                        <Icon
                          name={
                            latestSyncRun.status === 'SUCCESS' ? 'check-circle' : 'alert-circle'
                          }
                          size={14}
                        />
                        <span>{getSyncStatusLabel(latestSyncRun.status)}</span>
                      </span>
                    </div>
                    <p className="rj-cand-meta rj-tabular-nums">
                      {latestSyncRun.candidateName || 'Toàn hệ thống'} •{' '}
                      {formatApplicationDateTime(latestSyncRun.startedAt)}
                    </p>
                  </div>
                ) : (
                  <EmptyState
                    compact
                    headingLevel={3}
                    icon="refresh"
                    title="Chưa ghi nhận lượt đồng bộ nào"
                    description="Mở trang Đồng bộ dữ liệu để tra cứu ứng viên và kích hoạt đồng bộ thủ công."
                  />
                )}
              </div>
            </section>
          </aside>
        </div>
      </div>
    </RoleHomeLayout>
  );
};

export default StaffHomePage;
