import React from 'react';
import { Link } from 'react-router-dom';
import { RoleHomeLayout } from './RoleHomeLayout';
import { Icon } from '../../../../shared/components/Icon';

export const StaffHomePage: React.FC = () => {
  return (
    <RoleHomeLayout
      roleTitle="Cán bộ tuyển sinh"
      roleBadgeClass="rj-role-staff"
      roleIcon="briefcase"
      description="Trang chủ vận hành tiếp nhận hồ sơ, đối soát hợp đồng và điều phối phỏng vấn"
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '16px',
        }}
      >
        <div
          className="rj-auth-card"
          style={{
            maxWidth: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1rem', fontWeight: 600 }}>
              Tiếp Nhận &amp; Điều Phối
            </h3>
            <p
              style={{
                margin: '0 0 16px 0',
                fontSize: '0.875rem',
                color: 'var(--rj-color-text-secondary)',
              }}
            >
              Tiếp nhận chỉ tiêu tuyển dụng từ doanh nghiệp và theo dõi tiến trình phỏng vấn, Offer
              toàn sàn.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Link
              to="/staff/applications"
              className="rj-btn rj-btn-primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <Icon name="file-check" size={16} />
              <span>Theo dõi đơn ứng tuyển</span>
            </Link>
            <Link
              to="/staff/board"
              className="rj-btn rj-btn-secondary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <Icon name="briefcase" size={16} />
              <span>Bảng Kanban (Chỉ xem)</span>
            </Link>
          </div>
        </div>
        <div className="rj-auth-card" style={{ maxWidth: '100%' }}>
          <h3 style={{ margin: '0 0 8px 0', fontSize: '1rem', fontWeight: 600 }}>
            Báo Cáo Tỷ Lệ Có Việc
          </h3>
          <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--rj-color-text-secondary)' }}>
            Theo dõi tỷ lệ học viên có việc làm sau tốt nghiệp theo từng đợt đào tạo.
          </p>
        </div>
      </div>
    </RoleHomeLayout>
  );
};

export default StaffHomePage;
