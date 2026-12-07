import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import { getHrApplications } from '../api/recruitmentApi';
import { ApplicationStatusBadge } from '../components/ApplicationStatusBadge';
import '../styles/recruitment.css';
import type { ApplicationStatus, StaffApplicationSummary } from '../types';

const STATUS_OPTIONS: readonly ApplicationStatus[] = [
  'SUBMITTED',
  'SCREENING',
  'INTERVIEW',
  'OFFER',
  'HIRED',
  'REJECTED',
  'WITHDRAWN',
];

export const HrApplicationsPage: React.FC = () => {
  const [items, setItems] = useState<readonly StaffApplicationSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | ''>('');
  const [jobIdInput, setJobIdInput] = useState('');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [refreshKey, setRefreshKey] = useState(0);

  const loadData = useCallback(async () => {
    const parsedJobId =
      jobIdInput.trim() !== '' && Number.isInteger(Number(jobIdInput))
        ? Number(jobIdInput)
        : undefined;
    const res = await getHrApplications({
      status: statusFilter,
      jobId: parsedJobId,
      page,
      size: 10,
    });
    return res;
  }, [statusFilter, jobIdInput, page]);

  useEffect(() => {
    let active = true;
    loadData()
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setTotalPages(res.totalPages);
        setTotalElements(res.totalElements);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Không thể tải danh sách đơn ứng tuyển.',
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadData, refreshKey]);

  const handleManualRefresh = () => {
    setLoading(true);
    setError(null);
    setRefreshKey((k) => k + 1);
  };

  return (
    <RoleHomeLayout
      roleTitle="Doanh nghiệp (HR)"
      roleBadgeClass="rj-role-hr"
      roleIcon="building"
      description="Quản lý quy trình sàng lọc, phỏng vấn và gửi Offer tuyển dụng"
      density="dense"
      hideAccountCard
    >
      <div className="rj-rec-page">
        <div className="rj-rec-top-bar">
          <div className="rj-rec-header">
            <h1 className="rj-rec-title">Quản lý đơn ứng tuyển &amp; Offer</h1>
            <p className="rj-rec-subtitle">
              Theo dõi hồ sơ ứng tuyển, cập nhật vòng phỏng vấn, gửi Offer và xác nhận nhận việc.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Link to="/hr/board" className="rj-rec-btn rj-rec-btn-primary">
              <Icon name="briefcase" size={16} />
              <span>Bảng Kanban (UT-04)</span>
            </Link>
            <Link to="/hr" className="rj-rec-btn rj-rec-btn-secondary">
              <Icon name="arrow-left" size={16} />
              <span>Trang chủ HR</span>
            </Link>
          </div>
        </div>

        <section className="rj-rec-card" aria-label="Bộ lọc đơn ứng tuyển">
          <div className="rj-rec-filters">
            <div className="rj-rec-field" style={{ minWidth: '200px' }}>
              <label htmlFor="hr-filter-status" className="rj-rec-label">
                Trạng thái đơn
              </label>
              <select
                id="hr-filter-status"
                className="rj-rec-select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as ApplicationStatus | '');
                  setPage(0);
                }}
              >
                <option value="">Tất cả trạng thái</option>
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="rj-rec-field" style={{ minWidth: '160px' }}>
              <label htmlFor="hr-filter-job" className="rj-rec-label">
                Mã JD (Job ID)
              </label>
              <input
                id="hr-filter-job"
                type="number"
                min={1}
                className="rj-rec-input"
                value={jobIdInput}
                onChange={(e) => {
                  setJobIdInput(e.target.value);
                  setPage(0);
                }}
                placeholder="VD: 1, 2, 6..."
              />
            </div>

            <button
              type="button"
              className="rj-rec-btn rj-rec-btn-secondary"
              onClick={handleManualRefresh}
              disabled={loading}
            >
              <Icon name="refresh" size={16} />
              <span>Làm mới</span>
            </button>
          </div>
        </section>

        <section className="rj-rec-card" aria-label="Danh sách đơn ứng tuyển của doanh nghiệp">
          {loading && (
            <div className="rj-rec-banner rj-rec-banner-info" role="status">
              <Icon name="spinner" size={18} />
              <span>Đang tải danh sách đơn ứng tuyển...</span>
            </div>
          )}

          {error && (
            <div className="rj-rec-banner rj-rec-banner-danger" role="alert">
              <Icon name="alert-circle" size={18} />
              <span>{error}</span>
            </div>
          )}

          {!loading && !error && items.length === 0 && (
            <div className="rj-rec-banner rj-rec-banner-info">
              <Icon name="file-check" size={18} />
              <span>Không có đơn ứng tuyển nào khớp với điều kiện lọc hiện tại.</span>
            </div>
          )}

          {!loading && !error && items.length > 0 && (
            <>
              <div className="rj-rec-table-wrap">
                <table className="rj-rec-table">
                  <thead>
                    <tr>
                      <th>Mã đơn</th>
                      <th>Ứng viên</th>
                      <th>Vị trí (JD)</th>
                      <th>Matching</th>
                      <th>Số vòng PV</th>
                      <th>Trạng thái</th>
                      <th>Offer</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((app) => (
                      <tr key={app.id}>
                        <td className="rj-rec-tabular">#{app.id}</td>
                        <td>
                          <div style={{ fontWeight: 600 }}>
                            {app.candidateName || `#${app.candidateUserId}`}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--rj-color-text-muted)' }}>
                            {app.candidateEmail}
                          </div>
                        </td>
                        <td>
                          <div>{app.jobTitle}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--rj-color-text-muted)' }}>
                            JD #{app.jobId}
                          </div>
                        </td>
                        <td className="rj-rec-tabular">{app.matchScore}%</td>
                        <td className="rj-rec-tabular">{app.roundCount} vòng</td>
                        <td>
                          <ApplicationStatusBadge status={app.status} />
                        </td>
                        <td>
                          {app.hasOffer ? (
                            <span className="rj-rec-badge rj-rec-badge-brand">Đã có Offer</span>
                          ) : (
                            <span className="rj-rec-badge rj-rec-badge-muted">Chưa gửi</span>
                          )}
                        </td>
                        <td>
                          <Link
                            to={`/hr/applications/${app.id}`}
                            className="rj-rec-btn rj-rec-btn-primary"
                          >
                            <span>Xem chi tiết</span>
                            <Icon name="arrow-right" size={14} />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rj-rec-pagination">
                <span className="rj-rec-subtitle">
                  Tổng số: <strong className="rj-rec-tabular">{totalElements}</strong> đơn
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    className="rj-rec-btn rj-rec-btn-secondary"
                    disabled={page <= 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                  >
                    Trước
                  </button>
                  <span className="rj-rec-tabular">
                    Trang {page + 1} / {Math.max(1, totalPages)}
                  </span>
                  <button
                    type="button"
                    className="rj-rec-btn rj-rec-btn-secondary"
                    disabled={page + 1 >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Sau
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </RoleHomeLayout>
  );
};

export default HrApplicationsPage;
