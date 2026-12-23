import React from 'react';
import { Icon, type IconName } from '../../../shared/components/Icon';
import type { HrJobEffectiveStatus } from '../types/hrJob.types';

export interface JobStatusBadgeProps {
  readonly status: HrJobEffectiveStatus;
}

const JOB_STATUS_META: Record<
  HrJobEffectiveStatus,
  { readonly label: string; readonly badgeClass: string; readonly icon: IconName }
> = {
  DRAFT: { label: 'Nháp', badgeClass: 'rj-badge-neutral', icon: 'file-text' },
  PENDING: { label: 'Chờ duyệt', badgeClass: 'rj-badge-warning', icon: 'clock' },
  APPROVED: { label: 'Đã duyệt', badgeClass: 'rj-badge-success', icon: 'check-circle' },
  REJECTED: { label: 'Bị trả lại', badgeClass: 'rj-badge-error', icon: 'alert-circle' },
  CLOSED: { label: 'Đã đóng', badgeClass: 'rj-badge-neutral', icon: 'lock' },
  EXPIRED: { label: 'Hết hạn', badgeClass: 'rj-badge-error', icon: 'clock' },
};

export const JobStatusBadge: React.FC<JobStatusBadgeProps> = ({ status }) => {
  const meta = JOB_STATUS_META[status] ?? JOB_STATUS_META.DRAFT;
  return (
    <span className={`rj-badge ${meta.badgeClass}`}>
      <Icon name={meta.icon} size={13} />
      {meta.label}
    </span>
  );
};
