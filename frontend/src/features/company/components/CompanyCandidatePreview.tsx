import React from 'react';
import { CompanyAvatar } from '../../../shared/components/Avatar';
import { Icon } from '../../../shared/components/Icon';
import { COMPANY_SIZE_OPTIONS, type CompanyProfile } from '../types/company.types';

export interface CompanyCandidatePreviewProps {
  readonly profile: CompanyProfile;
}

function formatCompanySizeLabel(size: CompanyProfile['size']): string {
  if (!size) {
    return 'Chưa cập nhật';
  }
  return COMPANY_SIZE_OPTIONS.find((option) => option.value === size)?.label ?? size;
}

function getSafeWebsiteHref(website: string | null | undefined): string | null {
  if (!website) {
    return null;
  }
  const trimmed = website.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

export const CompanyCandidatePreview: React.FC<CompanyCandidatePreviewProps> = ({ profile }) => {
  const safeWebsite = getSafeWebsiteHref(profile.website);
  const summaryMeta = [
    profile.industry?.trim() || null,
    profile.city?.trim() || null,
    profile.size ? formatCompanySizeLabel(profile.size) : null,
  ]
    .filter(Boolean)
    .join(' • ');

  return (
    <section
      className="rj-docked-panel"
      aria-labelledby="company-candidate-preview-heading"
      data-testid="company-candidate-preview"
    >
      <div className="rj-docked-panel-head">
        <div className="rj-row">
          <Icon name="eye" size={18} />
          <h2 id="company-candidate-preview-heading" className="rj-docked-panel-title">
            Xem trước như ứng viên thấy
          </h2>
        </div>
        <span className="rj-badge rj-badge-neutral">Chỉ hiển thị dữ liệu đã lưu</span>
      </div>

      <div className="rj-docked-panel-body rj-stack-md">
        <div className="rj-row">
          <CompanyAvatar name={profile.name} logoUrl={profile.logoUrl ?? undefined} size="lg" />
          <div className="rj-stack-xs">
            <h3 className="cp-preview-name">{profile.name}</h3>
            <p className="rj-cmd-sub">{summaryMeta || 'Doanh nghiệp đối tác trên Rikkei Jobs'}</p>
          </div>
        </div>

        <dl className="rj-facts-grid rj-list-reset">
          <div className="rj-fact-box">
            <dt className="rj-fact-label">Lĩnh vực</dt>
            <dd className="rj-fact-value">{profile.industry?.trim() || 'Chưa cập nhật'}</dd>
          </div>
          <div className="rj-fact-box">
            <dt className="rj-fact-label">Quy mô</dt>
            <dd className="rj-fact-value">{formatCompanySizeLabel(profile.size)}</dd>
          </div>
          <div className="rj-fact-box">
            <dt className="rj-fact-label">Thành phố</dt>
            <dd className="rj-fact-value">{profile.city?.trim() || 'Chưa cập nhật'}</dd>
          </div>
          <div className="rj-fact-box">
            <dt className="rj-fact-label">Địa chỉ</dt>
            <dd className="rj-fact-value">{profile.address?.trim() || 'Chưa cập nhật'}</dd>
          </div>
          <div className="rj-fact-box">
            <dt className="rj-fact-label">Website</dt>
            <dd className="rj-fact-value">
              {safeWebsite ? (
                <a href={safeWebsite} target="_blank" rel="noopener noreferrer" className="rj-link">
                  {safeWebsite}
                </a>
              ) : (
                'Chưa cập nhật'
              )}
            </dd>
          </div>
        </dl>

        <div className="rj-stack-xs rj-divider-top">
          <span className="rj-fact-label">Giới thiệu doanh nghiệp</span>
          <p className="rj-fact-value" style={{ whiteSpace: 'pre-line' }}>
            {profile.description?.trim() || 'Chưa có mô tả giới thiệu doanh nghiệp.'}
          </p>
        </div>
      </div>
    </section>
  );
};
