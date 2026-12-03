import React from 'react';
import type { ApplicationStatus, InterviewResult, OfferStatus } from '../types';

const APPLICATION_STATUS_META: Readonly<
  Record<ApplicationStatus, { readonly label: string; readonly className: string }>
> = {
  SUBMITTED: { label: 'Đã nộp hồ sơ', className: 'rj-rec-badge rj-rec-badge-info' },
  SCREENING: { label: 'Đang sàng lọc', className: 'rj-rec-badge rj-rec-badge-brand' },
  INTERVIEW: { label: 'Phỏng vấn', className: 'rj-rec-badge rj-rec-badge-warning' },
  OFFER: { label: 'Đề nghị nhận việc', className: 'rj-rec-badge rj-rec-badge-brand' },
  HIRED: { label: 'Đã nhận việc', className: 'rj-rec-badge rj-rec-badge-success' },
  REJECTED: { label: 'Không đạt / Từ chối', className: 'rj-rec-badge rj-rec-badge-danger' },
  WITHDRAWN: { label: 'Đã rút đơn', className: 'rj-rec-badge rj-rec-badge-muted' },
};

const OFFER_STATUS_META: Readonly<
  Record<OfferStatus, { readonly label: string; readonly className: string }>
> = {
  SENT: { label: 'Chờ phản hồi (SENT)', className: 'rj-rec-badge rj-rec-badge-warning' },
  ACCEPTED: { label: 'Đã nhận (ACCEPTED)', className: 'rj-rec-badge rj-rec-badge-success' },
  DECLINED: { label: 'Đã từ chối (DECLINED)', className: 'rj-rec-badge rj-rec-badge-danger' },
  EXPIRED: { label: 'Đã hết hạn (EXPIRED)', className: 'rj-rec-badge rj-rec-badge-danger' },
};

const INTERVIEW_RESULT_META: Readonly<
  Record<InterviewResult, { readonly label: string; readonly className: string }>
> = {
  PENDING: { label: 'Chờ kết quả', className: 'rj-rec-badge rj-rec-badge-warning' },
  PASS: { label: 'Đạt (PASS)', className: 'rj-rec-badge rj-rec-badge-success' },
  FAIL: { label: 'Không đạt (FAIL)', className: 'rj-rec-badge rj-rec-badge-danger' },
};

export const ApplicationStatusBadge: React.FC<{ readonly status: ApplicationStatus }> = ({
  status,
}) => {
  const meta = APPLICATION_STATUS_META[status];
  return <span className={meta.className}>{meta.label}</span>;
};

export const OfferStatusBadge: React.FC<{ readonly status: OfferStatus }> = ({ status }) => {
  const meta = OFFER_STATUS_META[status];
  return <span className={meta.className}>{meta.label}</span>;
};

export const InterviewResultBadge: React.FC<{ readonly result: InterviewResult }> = ({
  result,
}) => {
  const meta = INTERVIEW_RESULT_META[result];
  return <span className={meta.className}>{meta.label}</span>;
};
