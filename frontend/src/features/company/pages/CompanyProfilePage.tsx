import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CompanyAvatar } from '../../../shared/components/Avatar';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { hasPlayedMotionOnce, markMotionPlayed } from '../../../shared/utils/motion';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import { CompanyCandidatePreview } from '../components/CompanyCandidatePreview';
import { CompanyLogoPanel } from '../components/CompanyLogoPanel';
import { CompanyProfileForm } from '../components/CompanyProfileForm';
import { CompanyStatusBadge } from '../components/CompanyStatusBadge';
import { useCompanyLogo } from '../hooks/useCompanyLogo';
import { useCompanyProfile } from '../hooks/useCompanyProfile';
import { COMPANY_SIZE_OPTIONS, type CompanyProfile } from '../types/company.types';
import '../styles/companyProfile.css';

function formatCompanyDate(iso: string | null | undefined): string {
  if (!iso) {
    return 'Chưa có lượt cập nhật';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(date);
  } catch {
    return date.toLocaleDateString('vi-VN');
  }
}

function getCompanySizeLabel(size: CompanyProfile['size']): string | null {
  if (!size) {
    return null;
  }
  return COMPANY_SIZE_OPTIONS.find((option) => option.value === size)?.label ?? size;
}

export const CompanyProfilePage: React.FC = () => {
  const [playDenseEntrance] = useState<boolean>(() => !hasPlayedMotionOnce('hr-company-entrance'));

  useEffect(() => {
    markMotionPlayed('hr-company-entrance');
  }, []);

  const {
    profile,
    loadStatus,
    loadError,
    isSaving,
    saveSuccess,
    saveError,
    isSaveConflict,
    retryLoad,
    saveProfile,
    syncProfile,
    clearSaveFeedback,
  } = useCompanyProfile();

  const {
    logoDisplayUrl,
    logoImageStatus,
    imageKey,
    isUploadingLogo,
    logoError,
    logoSuccess,
    canRetryUpload,
    handleLogoFileSelect,
    retryUpload,
    retryImageLoad,
    handleImageLoad,
    handleImageError,
  } = useCompanyLogo(profile?.logoUrl, syncProfile);

  const identityMeta = profile
    ? [profile.industry, profile.city, getCompanySizeLabel(profile.size)]
        .filter(Boolean)
        .join(' • ')
    : '';

  return (
    <RoleHomeLayout
      roleTitle="HR"
      roleBadgeClass="rj-role-hr"
      roleIcon="building"
      description="Quản lý thông tin giới thiệu và logo doanh nghiệp hiển thị tới ứng viên."
      hideAccountCard
    >
      <div className={`rj-page rj-stack-md${playDenseEntrance ? ' is-entering' : ''}`}>
        <header className="rj-cmd-header cp-page-header-shell">
          <div className="rj-cmd-header-main">
            <div className="rj-cmd-kicker">Không gian doanh nghiệp</div>
            <h1 className="rj-cmd-title">Hồ sơ công ty</h1>
            <p className="rj-cmd-sub">
              Xem thông tin pháp lý cố định trên cùng và cập nhật logo, thông tin hiển thị của doanh
              nghiệp trên Rikkei Jobs.
            </p>
          </div>
          <nav className="rj-cmd-actions" aria-label="Điều hướng hồ sơ công ty">
            <Link to="/hr" className="rj-btn rj-btn-secondary cp-back-link">
              <Icon name="arrow-left" size={16} />
              <span>Quay lại trang chủ HR</span>
            </Link>
          </nav>
        </header>

        {loadStatus === 'loading' && (
          <ListSkeleton variant="card" count={2} label="Đang tải hồ sơ công ty" />
        )}

        {loadStatus === 'empty' && (
          <div
            className="rj-surface-card rj-empty-state rj-empty-state--centered"
            role="status"
            aria-live="polite"
          >
            <span className="rj-empty-state-icon" aria-hidden="true">
              <Icon name="building" size={24} />
            </span>
            <h2 className="rj-empty-state-title">Chưa có hồ sơ doanh nghiệp</h2>
            <p className="rj-empty-state-desc">
              {loadError ||
                'Không tìm thấy hồ sơ doanh nghiệp gắn với tài khoản của bạn. Vui lòng liên hệ nhân viên vận hành Rikkei Jobs.'}
            </p>
            <Link to="/hr" className="rj-btn rj-btn-primary">
              <Icon name="arrow-left" size={16} />
              <span>Quay lại trang chủ HR</span>
            </Link>
          </div>
        )}

        {loadStatus === 'error' && (
          <ErrorState
            title="Không thể tải hồ sơ công ty"
            message={loadError || 'Đã xảy ra lỗi khi tải thông tin công ty. Vui lòng thử lại.'}
            onRetry={retryLoad}
          />
        )}

        {loadStatus === 'ready' && profile && (
          <>
            <section
              className="rj-kpi-ribbon cp-identity-strip cp-content-ready"
              aria-labelledby="company-readonly-heading"
            >
              <div className="rj-kpi-cell cp-identity-cell">
                <span className="rj-kpi-label">Doanh nghiệp hiển thị</span>
                <div className="rj-row cp-identity-brand">
                  <CompanyAvatar
                    name={profile.name}
                    logoUrl={logoDisplayUrl ?? undefined}
                    size="md"
                  />
                  <h2 id="company-readonly-heading" className="cp-preview-name">
                    {profile.name}
                  </h2>
                </div>
                <span className="rj-kpi-meta">
                  {identityMeta || 'Chưa cập nhật ngành nghề & quy mô'}
                </span>
              </div>

              <dl className="rj-kpi-cell rj-list-reset cp-legal-dl">
                <dt className="rj-kpi-label">Mã số thuế (Cố định)</dt>
                <dd
                  className="rj-kpi-val rj-mono rj-tabular-nums cp-readonly-value"
                  data-testid="company-tax-code"
                >
                  {profile.taxCode}
                </dd>
                <dd className="rj-kpi-meta">Theo hồ sơ đăng ký doanh nghiệp</dd>
              </dl>

              <dl className="rj-kpi-cell rj-list-reset cp-legal-dl">
                <dt className="rj-kpi-label">Trạng thái doanh nghiệp</dt>
                <dd className="cp-readonly-value cp-status-dd">
                  <CompanyStatusBadge status={profile.status} />
                </dd>
                <dd className="rj-kpi-meta rj-tabular-nums">
                  Cập nhật gần nhất: {formatCompanyDate(profile.updatedAt)}
                </dd>
              </dl>
            </section>

            <div className="cp-layout cp-content-ready">
              <aside
                className="rj-min-w-0 cp-aside-column rj-sticky-pane"
                aria-label="Khu vực tải lên và xem trước logo công ty"
              >
                <CompanyLogoPanel
                  companyName={profile.name}
                  logoDisplayUrl={logoDisplayUrl}
                  logoImageStatus={logoImageStatus}
                  imageKey={imageKey}
                  isUploadingLogo={isUploadingLogo}
                  logoError={logoError}
                  logoSuccess={logoSuccess}
                  canRetryUpload={canRetryUpload}
                  onFileSelect={handleLogoFileSelect}
                  onRetryUpload={retryUpload}
                  onRetryImage={retryImageLoad}
                  onImageLoad={handleImageLoad}
                  onImageError={handleImageError}
                />
              </aside>

              <div className="rj-min-w-0 cp-main-column">
                <CompanyProfileForm
                  key={profile.id}
                  profile={profile}
                  isSaving={isSaving}
                  saveSuccess={saveSuccess}
                  saveError={saveError}
                  isSaveConflict={isSaveConflict}
                  onSubmit={saveProfile}
                  onReloadProfile={retryLoad}
                  onClearFeedback={clearSaveFeedback}
                />
              </div>
            </div>

            <CompanyCandidatePreview profile={profile} />
          </>
        )}
      </div>
    </RoleHomeLayout>
  );
};

export default CompanyProfilePage;
