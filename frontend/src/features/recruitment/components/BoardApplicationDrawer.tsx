import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { getApplicationDetail } from '../api/recruitmentApi';
import type { ApplicationProcessDetail, InterviewRound } from '../types';
import { AddInterviewRoundModal } from './AddInterviewRoundModal';
import { ApplicationStatusBadge } from './ApplicationStatusBadge';
import { ApplicationTimeline } from './ApplicationTimeline';
import { HrOfferSection } from './HrOfferSection';
import { InterviewRoundsSection } from './InterviewRoundsSection';
import { ProposeSlotsModal } from './ProposeSlotsModal';
import { SendOfferModal } from './SendOfferModal';
import { StatusTransitionModal } from './StatusTransitionModal';
import { UpdateRoundModal } from './UpdateRoundModal';

export interface BoardApplicationDrawerProps {
  readonly applicationId: number | null;
  readonly readOnly: boolean;
  readonly onClose: () => void;
  readonly onBoardChanged: () => void;
}

export const BoardApplicationDrawer: React.FC<BoardApplicationDrawerProps> = ({
  applicationId,
  readOnly,
  onClose,
  onBoardChanged,
}) => {
  const [detail, setDetail] = useState<ApplicationProcessDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [isAddRoundOpen, setIsAddRoundOpen] = useState(false);
  const [roundToUpdate, setRoundToUpdate] = useState<InterviewRound | null>(null);
  const [slotModalState, setSlotModalState] = useState<{
    readonly round: InterviewRound;
    readonly mode: 'propose' | 'reschedule';
  } | null>(null);
  const [isTransitionOpen, setIsTransitionOpen] = useState(false);
  const [isSendOfferOpen, setIsSendOfferOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const reloadDetailAndBoard = useCallback(() => {
    setRefreshKey((k) => k + 1);
    onBoardChanged();
  }, [onBoardChanged]);

  useEffect(() => {
    if (applicationId === null) {
      return;
    }

    let active = true;
    Promise.resolve()
      .then(() => {
        if (!active) return;
        setLoading(true);
        setError(null);
        return getApplicationDetail(applicationId);
      })
      .then((data) => {
        if (!active || !data) return;
        setDetail(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Không thể tải chi tiết đơn ứng tuyển.',
        );
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applicationId, refreshKey]);

  if (applicationId === null) {
    return null;
  }

  const canManage = !readOnly;

  return (
    <div className="rj-rec-drawer-backdrop" role="presentation">
      <div
        className="rj-rec-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="board-drawer-title"
      >
        <div className="rj-rec-drawer-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h2 id="board-drawer-title" className="rj-rec-modal-title">
                {detail
                  ? detail.candidateName || `Ứng viên #${detail.candidateUserId}`
                  : `Đơn ứng tuyển #${applicationId}`}
              </h2>
              {detail && <ApplicationStatusBadge status={detail.status} />}
            </div>
            {detail && (
              <p className="rj-rec-subtitle" style={{ marginTop: '4px' }}>
                {detail.jobTitle} &bull; {detail.candidateEmail} &bull; Matching:{' '}
                <strong className="rj-rec-tabular">{detail.matchScore}%</strong>
              </p>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {detail && (
              <Link
                to={readOnly ? `/staff/applications/${detail.id}` : `/hr/applications/${detail.id}`}
                className="rj-rec-btn rj-rec-btn-secondary"
              >
                <Icon name="eye" size={14} />
                <span>Mở trang chi tiết</span>
              </Link>
            )}
            <button
              type="button"
              className="rj-rec-btn rj-rec-btn-secondary"
              onClick={onClose}
              aria-label="Đóng ngăn chi tiết"
            >
              <Icon name="x" size={16} />
              <span>Đóng</span>
            </button>
          </div>
        </div>

        {loading && (
          <div className="rj-rec-banner rj-rec-banner-info" role="status">
            <Icon name="spinner" size={18} />
            <span>Đang tải hồ sơ chi tiết ứng viên...</span>
          </div>
        )}

        {error && (
          <div className="rj-rec-banner rj-rec-banner-danger" role="alert">
            <Icon name="alert-circle" size={18} />
            <span>{error}</span>
          </div>
        )}

        {!loading && !error && detail && (
          <>
            {readOnly && (
              <div className="rj-rec-banner rj-rec-banner-info">
                <Icon name="eye" size={18} />
                <span>
                  Chế độ chỉ xem (STAFF): bạn chỉ có quyền xem thông tin hồ sơ, vòng phỏng vấn và
                  Offer, không thể thao tác chỉnh sửa.
                </span>
              </div>
            )}

            <section className="rj-rec-card" aria-label="Thông tin hồ sơ ứng viên">
              <div className="rj-rec-card-head">
                <h3 className="rj-rec-card-title">Hồ sơ &amp; Thao tác nhanh</h3>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {detail.cvSnapshotUrl && (
                    <a
                      href={detail.cvSnapshotUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rj-rec-btn rj-rec-btn-secondary"
                    >
                      <Icon name="file-check" size={14} />
                      <span>Xem CV PDF</span>
                    </a>
                  )}
                  {canManage && detail.allowedTransitions.length > 0 && (
                    <button
                      type="button"
                      className="rj-rec-btn rj-rec-btn-primary"
                      onClick={() => setIsTransitionOpen(true)}
                    >
                      <Icon name="arrow-right" size={14} />
                      <span>Chuyển trạng thái</span>
                    </button>
                  )}
                </div>
              </div>

              {detail.coverLetter && (
                <div className="rj-rec-banner rj-rec-banner-info">
                  <Icon name="user" size={18} />
                  <div>
                    <strong>Thư giới thiệu:</strong> {detail.coverLetter}
                  </div>
                </div>
              )}
            </section>

            <InterviewRoundsSection
              rounds={detail.rounds}
              applicationStatus={detail.status}
              canManage={canManage}
              candidateName={detail.candidateName}
              candidateEmail={detail.candidateEmail}
              onAddRound={() => setIsAddRoundOpen(true)}
              onUpdateRound={(r) => setRoundToUpdate(r)}
              onProposeSlots={(r) => setSlotModalState({ round: r, mode: 'propose' })}
              onRescheduleRound={(r) => setSlotModalState({ round: r, mode: 'reschedule' })}
            />

            <HrOfferSection
              detail={detail}
              canManage={canManage}
              onOpenSendOffer={() => setIsSendOfferOpen(true)}
              onOfferUpdated={() => {
                reloadDetailAndBoard();
              }}
            />

            <ApplicationTimeline currentStatus={detail.status} histories={detail.histories} />

            {canManage && (
              <>
                <AddInterviewRoundModal
                  applicationId={detail.id}
                  isOpen={isAddRoundOpen}
                  onClose={() => setIsAddRoundOpen(false)}
                  onSuccess={() => {
                    setIsAddRoundOpen(false);
                    reloadDetailAndBoard();
                  }}
                />
                <UpdateRoundModal
                  applicationId={detail.id}
                  round={roundToUpdate}
                  onClose={() => setRoundToUpdate(null)}
                  onSuccess={() => {
                    setRoundToUpdate(null);
                    reloadDetailAndBoard();
                  }}
                />
                <ProposeSlotsModal
                  key={
                    slotModalState
                      ? `${slotModalState.round.id}-${slotModalState.mode}`
                      : 'drawer-propose-closed'
                  }
                  round={slotModalState?.round ?? null}
                  mode={slotModalState?.mode ?? 'propose'}
                  onClose={() => setSlotModalState(null)}
                  onSuccess={() => {
                    setSlotModalState(null);
                    reloadDetailAndBoard();
                  }}
                />
                <StatusTransitionModal
                  detail={detail}
                  isOpen={isTransitionOpen}
                  onClose={() => setIsTransitionOpen(false)}
                  onSuccess={(updated) => {
                    setIsTransitionOpen(false);
                    setDetail(updated);
                    onBoardChanged();
                  }}
                />
                <SendOfferModal
                  applicationId={detail.id}
                  defaultPosition={detail.jobTitle}
                  isOpen={isSendOfferOpen}
                  onClose={() => setIsSendOfferOpen(false)}
                  onSuccess={() => {
                    setIsSendOfferOpen(false);
                    reloadDetailAndBoard();
                  }}
                />
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
};
