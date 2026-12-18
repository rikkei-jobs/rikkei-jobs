import React, { useState } from 'react';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import {
  formatApplicationDateTime,
  getContactAccessViaLabel,
  getContactRequestStatusMeta,
  isAbortError,
  mapRecruitmentError,
  recruitmentApi,
} from '../api/recruitmentApi';
import type { CandidateContactResponse, ContactAccessVia, ContactRequestResponse } from '../types';
import { RequestContactModal } from './RequestContactModal';

export interface CandidateContactPanelProps {
  readonly userId: number;
  readonly fullName: string;
  readonly canSeeContact: boolean;
  readonly accessVia?: ContactAccessVia | null;
  readonly latestContactRequest?: ContactRequestResponse | null;
  readonly defaultJobId?: number | null;
  readonly onRequestSubmitted?: (created: ContactRequestResponse) => void;
  readonly onContactLocked?: (userId: number) => void;
  readonly onContactRevealed?: (contact: CandidateContactResponse) => void;
}

export const CandidateContactPanel: React.FC<CandidateContactPanelProps> = ({
  userId,
  fullName,
  canSeeContact,
  accessVia = null,
  latestContactRequest = null,
  defaultJobId = null,
  onRequestSubmitted,
  onContactLocked,
  onContactRevealed,
}) => {
  const [revealed, setRevealed] = useState<CandidateContactResponse | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [revealError, setRevealError] = useState<string | null>(null);
  const [requestOpen, setRequestOpen] = useState(false);

  const reqMeta = latestContactRequest
    ? getContactRequestStatusMeta(latestContactRequest.status)
    : null;

  const handleRevealContact = async () => {
    if (revealing) {
      return;
    }
    try {
      setRevealing(true);
      setRevealError(null);
      const contact = await recruitmentApi.revealCandidateContact(userId);
      setRevealed(contact);
      onContactRevealed?.(contact);
    } catch (err: unknown) {
      if (!isAbortError(err)) {
        setRevealError(mapRecruitmentError(err, 'contact'));
        if (err instanceof ApiError && err.code?.toUpperCase() === 'CONTACT_LOCKED') {
          setRevealed(null);
          onContactLocked?.(userId);
        }
      }
    } finally {
      setRevealing(false);
    }
  };

  return (
    <div className="rj-surface-card--inset rj-stack-xs" data-testid={`candidate-contact-${userId}`}>
      {canSeeContact ? (
        <>
          <div className="rj-row-between" style={{ flexWrap: 'wrap' }}>
            <span className="rj-badge rj-badge-success">
              <Icon name="check-circle" size={14} />
              <span>
                {accessVia
                  ? `Đủ điều kiện (${getContactAccessViaLabel(accessVia)})`
                  : 'Đủ điều kiện xem liên hệ'}
              </span>
            </span>
            <button
              type="button"
              className="rj-btn rj-btn-primary rj-btn-sm"
              disabled={revealing}
              onClick={() => void handleRevealContact()}
            >
              <Icon name="mail" size={15} />
              <span>{revealing ? 'Đang tải...' : 'Xem liên hệ'}</span>
            </button>
          </div>

          {revealError && (
            <div className="rj-alert rj-alert-danger" role="alert">
              <Icon name="alert-circle" size={16} />
              <span>{revealError}</span>
            </div>
          )}

          {revealed ? (
            <div className="rj-alert rj-alert-info">
              <Icon name="mail" size={16} />
              <div className="rj-stack-xs">
                <div>
                  <strong>Email:</strong> {revealed.email || 'Chưa cập nhật'}
                </div>
                <div>
                  <strong>Số điện thoại:</strong> {revealed.phone || 'Chưa cập nhật'}
                </div>
                <div className="rj-cand-meta">
                  Ghi nhận lúc {formatApplicationDateTime(revealed.accessedAt)} (
                  {getContactAccessViaLabel(revealed.via)})
                </div>
              </div>
            </div>
          ) : (
            <p className="rj-cand-meta">
              Bấm &ldquo;Xem liên hệ&rdquo; để lấy email và số điện thoại trực tiếp từ hệ thống.
            </p>
          )}
        </>
      ) : (
        <>
          <div className="rj-row-between" style={{ flexWrap: 'wrap' }}>
            <span className="rj-badge rj-badge-neutral">
              <Icon name="lock" size={14} />
              <span>Liên hệ: đã ẩn</span>
            </span>

            {latestContactRequest?.status !== 'PENDING' && (
              <button
                type="button"
                className="rj-btn rj-btn-secondary rj-btn-sm"
                onClick={() => setRequestOpen(true)}
              >
                <Icon name="send" size={15} />
                <span>Xin mở liên hệ</span>
              </button>
            )}
          </div>

          {revealError && (
            <div className="rj-alert rj-alert-danger" role="alert">
              <Icon name="alert-circle" size={16} />
              <span>{revealError}</span>
            </div>
          )}

          {latestContactRequest && reqMeta && (
            <div
              className={`rj-alert ${
                latestContactRequest.status === 'REJECTED' ? 'rj-alert-warning' : 'rj-alert-info'
              }`}
            >
              <Icon name={reqMeta.icon} size={16} />
              <div className="rj-stack-xs">
                <div>
                  <strong>Trạng thái yêu cầu: {reqMeta.label}</strong> — JD:{' '}
                  {latestContactRequest.jobTitle}
                </div>
                {latestContactRequest.status === 'PENDING' && (
                  <span>Yêu cầu đang chờ cán bộ tuyển dụng xét duyệt.</span>
                )}
                {latestContactRequest.status === 'REJECTED' &&
                  latestContactRequest.rejectReason && (
                    <span>Lý do từ chối: {latestContactRequest.rejectReason}</span>
                  )}
              </div>
            </div>
          )}
        </>
      )}

      <RequestContactModal
        open={requestOpen}
        candidate={{ userId, fullName }}
        defaultJobId={defaultJobId}
        onClose={() => setRequestOpen(false)}
        onSuccess={(created) => {
          setRequestOpen(false);
          onRequestSubmitted?.(created);
        }}
      />
    </div>
  );
};
