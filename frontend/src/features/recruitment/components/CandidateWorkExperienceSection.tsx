import React, { useEffect, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { Icon } from '../../../shared/components/Icon';
import { getMyEmploymentRecords } from '../api/recruitmentApi';
import '../styles/recruitment.css';
import type { EmploymentRecord } from '../types';

export const CandidateWorkExperienceSection: React.FC = () => {
  const inRouter = useInRouterContext();
  const [records, setRecords] = useState<readonly EmploymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await getMyEmploymentRecords(controller.signal);
        setRecords(Array.isArray(data) ? data : []);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        setError(
          err instanceof Error ? err.message : 'Không thể tải danh sách kinh nghiệm làm việc.',
        );
      } finally {
        setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, []);

  return (
    <section
      className="rj-rec-card"
      aria-labelledby="work-experience-heading"
      style={{ marginTop: '20px' }}
    >
      <div className="rj-rec-card-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Icon name="briefcase" size={18} />
          <h3 id="work-experience-heading" className="rj-rec-card-title">
            Kinh nghiệm làm việc
          </h3>
        </div>
        {inRouter ? (
          <Link to="/candidate/offers" className="rj-rec-btn rj-rec-btn-secondary">
            <Icon name="mail" size={16} />
            <span>Quản lý Offer</span>
          </Link>
        ) : (
          <a href="/candidate/offers" className="rj-rec-btn rj-rec-btn-secondary">
            <Icon name="mail" size={16} />
            <span>Quản lý Offer</span>
          </a>
        )}
      </div>

      {loading && (
        <p className="rj-rec-subtitle" role="status">
          Đang tải kinh nghiệm làm việc...
        </p>
      )}

      {error && (
        <div className="rj-rec-banner rj-rec-banner-danger" role="alert">
          <Icon name="alert-circle" size={18} />
          <span>{error}</span>
        </div>
      )}

      {!loading && !error && records.length === 0 && (
        <p className="rj-rec-subtitle">
          Chưa có kinh nghiệm làm việc được ghi nhận từ Offer. Khi bạn nhận Offer trên hệ thống, vị
          trí công việc mới sẽ tự động hiển thị tại đây.
        </p>
      )}

      {!loading && !error && records.length > 0 && (
        <ul className="rj-rec-exp-list">
          {records.map((rec) => {
            const companyLabel = rec.companyName || `Doanh nghiệp #${rec.companyId}`;
            return (
              <li key={rec.id} className="rj-rec-exp-item">
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.9375rem' }}>
                    Kinh nghiệm: {rec.position} tại {companyLabel}
                  </div>
                  <div className="rj-rec-subtitle rj-rec-tabular" style={{ fontSize: '0.8125rem' }}>
                    {rec.position} tại {companyLabel} &bull; Ngày bắt đầu làm việc:{' '}
                    {new Date(rec.startDate).toLocaleDateString('vi-VN')}
                  </div>
                </div>
                <div>
                  {rec.confirmedAt ? (
                    <span className="rj-rec-badge rj-rec-badge-success">
                      <Icon name="badge-check" size={14} />
                      <span>
                        Đã xác nhận đi làm ({new Date(rec.confirmedAt).toLocaleDateString('vi-VN')})
                      </span>
                    </span>
                  ) : (
                    <span className="rj-rec-badge rj-rec-badge-info">
                      <Icon name="clock" size={14} />
                      <span>Đã nhận Offer (Chờ HR xác nhận đi làm)</span>
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
