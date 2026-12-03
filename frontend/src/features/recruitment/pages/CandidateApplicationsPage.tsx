import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import { getMyApplications } from '../api/recruitmentApi';
import { ApplicationStatusBadge } from '../components/ApplicationStatusBadge';
import '../styles/recruitment.css';
import type { StaffApplicationSummary } from '../types';

export const CandidateApplicationsPage: React.FC = () => {
  const [items, setItems] = useState<readonly StaffApplicationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await getMyApplications(0, 50);
        setItems(res.items);
      } catch (err: unknown) {
        setError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Không thể tải danh sách đơn ứng tuyển.',
        );
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  return (
    <RoleHomeLayout
      roleTitle="Ứng viên"
      roleBadgeClass="rj-role-candidate"
      roleIcon="user"
      description="Theo dõi tiến trình các đơn ứng tuyển và Offer việc làm của bạn"
      density="airy"
      hideAccountCard
    >
      <div className="rj-rec-page">
        <div className="rj-rec-top-bar">
          <div className="rj-rec-header">
            <h1 className="rj-rec-title">Đơn ứng tuyển của tôi</h1>
            <p className="rj-rec-subtitle">
              Theo dõi trạng thái từng vị trí đã nộp. Các đơn ứng tuyển khác vẫn được giữ nguyên khi
              bạn nhận một Offer.
            </p>
          </div>
          <Link to="/candidate/offers" className="rj-rec-btn rj-rec-btn-primary">
            <Icon name="mail" size={16} />
            <span>Xem Offer của tôi</span>
          </Link>
        </div>

        <section className="rj-rec-card" aria-label="Danh sách đơn ứng tuyển cá nhân">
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
              <span>Bạn chưa có đơn ứng tuyển nào.</span>
            </div>
          )}

          {!loading && !error && items.length > 0 && (
            <div className="rj-rec-table-wrap">
              <table className="rj-rec-table">
                <thead>
                  <tr>
                    <th>Mã đơn</th>
                    <th>Vị trí ứng tuyển</th>
                    <th>Doanh nghiệp</th>
                    <th>Số vòng PV</th>
                    <th>Trạng thái</th>
                    <th>Offer</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((app) => (
                    <tr key={app.id}>
                      <td className="rj-rec-tabular">#{app.id}</td>
                      <td>{app.jobTitle}</td>
                      <td>{app.companyName}</td>
                      <td className="rj-rec-tabular">{app.roundCount}</td>
                      <td>
                        <ApplicationStatusBadge status={app.status} />
                      </td>
                      <td>
                        {app.hasOffer ? (
                          <Link to="/candidate/offers" className="rj-rec-btn rj-rec-btn-secondary">
                            <span>Xem Offer</span>
                          </Link>
                        ) : (
                          <span className="rj-rec-badge rj-rec-badge-muted">Chưa có</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </RoleHomeLayout>
  );
};

export default CandidateApplicationsPage;
