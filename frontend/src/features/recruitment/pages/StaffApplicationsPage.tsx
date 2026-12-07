import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import { getStaffApplications } from '../api/recruitmentApi';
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

export const StaffApplicationsPage: React.FC = () => {
  const [items, setItems] = useState<readonly StaffApplicationSummary[]>([]);
  const [companyIdInput, setCompanyIdInput] = useState('');
  const [jobIdInput, setJobIdInput] = useState('');
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | ''>('');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [refreshKey, setRefreshKey] = useState(0);

  const loadData = useCallback(async () => {
    const companyId =
      companyIdInput.trim() !== '' && Number.isInteger(Number(companyIdInput))
        ? Number(companyIdInput)
        : undefined;
    const jobId =
      jobIdInput.trim() !== '' && Number.isInteger(Number(jobIdInput))
        ? Number(jobIdInput)
        : undefined;
    return getStaffApplications({
      companyId,
      jobId,
      status: statusFilter,
      page,
      size: 10,
    });
  }, [companyIdInput, jobIdInput, statusFilter, page]);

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
            : 'Không thể tải danh sách đơn ứng tuyển toàn sàn.',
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
      roleTitle="Nhân viên (Staff)"
      roleBadgeClass="rj-role-staff"
      roleIcon="briefcase"
      description="Giám sát toàn bộ quy trình ứng tuyển, phỏng vấn và Offer (chỉ xem)"
      density="dense"
      hideAccountCard
    >
      <div className="rj-rec-page">
        <div className="rj-rec-top-bar">
          <div className="rj-rec-header">
            <h1 className="rj-rec-title">Giám sát đơn ứng tuyển toàn hệ thống</h1>
            <p className="rj-rec-subtitle">
              Chế độ chỉ xem dành cho Cán bộ vận hành theo dõi tiến trình tuyển dụng và Offer.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Link to="/staff/board" className="rj-rec-btn rj-rec-btn-primary">
              <Icon name="briefcase" size={16} />
              <span>Bảng Kanban (Chỉ xem)</span>
            </Link>
            <Link to="/staff" className="rj-rec-btn rj-rec-btn-secondary">
              <Icon name="arrow-left" size={16} />
              <span>Trang chủ Staff</span>
            </Link>
          </div>
        </div>

        <section className="rj-rec-card" aria-label="Bộ lọc giám sát Staff">
          <div className="rj-rec-filters">
            <div className="rj-rec-field" style={{ minWidth: '150px' }}>
              <label htmlFor="staff-filter-company" className="rj-rec-label">
                Mã công ty (companyId)
              </label>
              <input
                id="staff-filter-company"
                type="number"
                min={1}
                className="rj-rec-input"
                value={companyIdInput}
                onChange={(e) => {
                  setCompanyIdInput(e.target.value);
                  setPage(0);
                }}
                placeholder="VD: 1, 2..."
              />
            </div>

            <div className="rj-rec-field" style={{ minWidth: '150px' }}>
              <label htmlFor="staff-filter-job" className="rj-rec-label">
                Mã JD (jobId)
              </label>
              <input
                id="staff-filter-job"
                type="number"
                min={1}
                className="rj-rec-input"
                value={jobIdInput}
                onChange={(e) => {
                  setJobIdInput(e.target.value);
                  setPage(0);
                }}
                placeholder="VD: 1, 6..."
              />
            </div>

            <div className="rj-rec-field" style={{ minWidth: '190px' }}>
              <label htmlFor="staff-filter-status" className="rj-rec-label">
                Trạng thái
              </label>
              <select
                id="staff-filter-status"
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

        <section className="rj-rec-card" aria-label="Bảng đơn ứng tuyển toàn sàn">
          {loading && (
            <div className="rj-rec-banner rj-rec-banner-info" role="status">
              <Icon name="spinner" size={18} />
              <span>Đang tải dữ liệu đơn ứng tuyển...</span>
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
              <span>Không tìm thấy đơn ứng tuyển phù hợp.</span>
            </div>
          )}

          {!loading && !error && items.length > 0 && (
            <>
              <div className="rj-rec-table-wrap">
                <table className="rj-rec-table">
                  <thead>
                    <tr>
                      <th>Mã</th>
                      <th>Doanh nghiệp</th>
                      <th>Vị trí JD</th>
                      <th>Ứng viên</th>
                      <th>Số vòng PV</th>
                      <th>Trạng thái</th>
                      <th>Offer</th>
                      <th>Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((app) => (
                      <tr key={app.id}>
                        <td className="rj-rec-tabular">#{app.id}</td>
                        <td>
                          <div>{app.companyName}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--rj-color-text-muted)' }}>
                            Company #{app.companyId ?? '--'}
                          </div>
                        </td>
                        <td>{app.jobTitle}</td>
                        <td>
                          <div>{app.candidateName}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--rj-color-text-muted)' }}>
                            {app.candidateEmail}
                          </div>
                        </td>
                        <td className="rj-rec-tabular">{app.roundCount}</td>
                        <td>
                          <ApplicationStatusBadge status={app.status} />
                        </td>
                        <td>
                          {app.hasOffer ? (
                            <span className="rj-rec-badge rj-rec-badge-brand">Có Offer</span>
                          ) : (
                            <span className="rj-rec-badge rj-rec-badge-muted">Chưa có</span>
                          )}
                        </td>
                        <td>
                          <Link
                            to={`/staff/applications/${app.id}`}
                            className="rj-rec-btn rj-rec-btn-secondary"
                          >
                            <span>Xem chi tiết</span>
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

export default StaffApplicationsPage;
