import React from 'react';
import { Icon } from '../../../shared/components/Icon';
import {
  getInterviewScheduleStatusMeta,
  getInterviewSlotStatusMeta,
  getOfferStatusMeta,
  getStatusMeta,
} from '../api/recruitmentApi';
import type {
  ApplicationStatus,
  InterviewScheduleStatus,
  InterviewSlotStatus,
  OfferStatus,
} from '../types';

export interface ApplicationStatusBadgeProps {
  readonly status: ApplicationStatus;
  readonly className?: string;
}

export const ApplicationStatusBadge: React.FC<ApplicationStatusBadgeProps> = ({
  status,
  className = '',
}) => {
  const meta = getStatusMeta(status);

  return (
    <span className={`rec-status-badge ${meta.toneClass} ${className}`.trim()}>
      <Icon name={meta.icon} size={14} />
      <span>{meta.label}</span>
    </span>
  );
};

export interface OfferStatusBadgeProps {
  readonly status: OfferStatus;
  readonly className?: string;
}

export const OfferStatusBadge: React.FC<OfferStatusBadgeProps> = ({ status, className = '' }) => {
  const meta = getOfferStatusMeta(status);

  return (
    <span className={`rec-status-badge ${meta.toneClass} ${className}`.trim()}>
      <Icon name={meta.icon} size={14} />
      <span>{meta.label}</span>
    </span>
  );
};

export interface InterviewSlotStatusBadgeProps {
  readonly status: InterviewSlotStatus;
  readonly className?: string;
}

export const InterviewSlotStatusBadge: React.FC<InterviewSlotStatusBadgeProps> = ({
  status,
  className = '',
}) => {
  const meta = getInterviewSlotStatusMeta(status);

  return (
    <span className={`rec-status-badge ${meta.toneClass} ${className}`.trim()}>
      <Icon name={meta.icon} size={14} />
      <span>{meta.label}</span>
    </span>
  );
};

export interface InterviewScheduleStatusBadgeProps {
  readonly status: InterviewScheduleStatus;
  readonly className?: string;
}

export const InterviewScheduleStatusBadge: React.FC<InterviewScheduleStatusBadgeProps> = ({
  status,
  className = '',
}) => {
  const meta = getInterviewScheduleStatusMeta(status);

  return (
    <span className={`rec-status-badge ${meta.toneClass} ${className}`.trim()}>
      <Icon name={meta.icon} size={14} />
      <span>{meta.label}</span>
    </span>
  );
};
