import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { useAuth } from '../../identity/context/useAuth';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import { getApplicationDetail } from '../api/recruitmentApi';
import { AddInterviewRoundModal } from '../components/AddInterviewRoundModal';
import { ApplicationStatusBadge } from '../components/ApplicationStatusBadge';
import { ApplicationTimeline } from '../components/ApplicationTimeline';
import { HrOfferSection } from '../components/HrOfferSection';
import { InterviewRoundsSection } from '../components/InterviewRoundsSection';
import { ProposeSlotsModal } from '../components/ProposeSlotsModal';
import { SendOfferModal } from '../components/SendOfferModal';
import { StatusTransitionModal } from '../components/StatusTransitionModal';
import { UpdateRoundModal } from '../components/UpdateRoundModal';
import '../styles/recruitment.css';
import type { ApplicationProcessDetail, InterviewRound } from '../types';

export const ApplicationDetailPage: React.FC = () => {
  const { applicationId } = useParams<{ applicationId: string }>();
  const { user } = useAuth();
  const isStaff = user?.role === 'STAFF';
  const canManage = user?.role === 'HR';
  const backPath = isStaff ? '/staff/applications' : '/hr/recruitment';

  const numericId = Number(applicationId);
  const [detail, setDetail] = useState<ApplicationProcessDetail | null>(null);
  const [loading, setLoading] = useState(true);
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

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      setError('Mã đơn ứng tuyển không hợp lệ.');
      setLoading(false);
      return;
    }
    try {
      const data = await getApplicationDetail(numericId);
      setDetail(data);
    } catch (err: unknown) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Không thể tải chi tiết đơn ứng tuyển.',
      );
    } finally {
      setLoading(false);
    }
  }, [numericId]);

  useEffect(() => {
    let active = true;
    if (!Number.isInteger(numericId) || numericId <= 0) {
      Promise.resolve().then(() => {
        if (!active) return;
        setError('Mã đơn ứng tuyển không hợp lệ.');
        setLoading(false);
      });
      return () => {
        active = false;
      };
    }
    getApplicationDetail(numericId)
      .then((data) => {
        if (!active) return;
        setDetail(data);
        setError(null);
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
  }, [numericId, refreshKey]);

  return (
    <RoleHomeLayout
      roleTitle={isStaff ? 'Nhân viên (Staff)' : 'Doanh nghiệp (HR)'}
      roleBadgeClass={isStaff ? 'rj-role-staff' : 'rj-role-hr'}
      roleIcon={isStaff ? 'briefcase' : 'building'}
      description="Chi tiết đơn ứng tuyển, phỏng vấn, lịch sử chuyển trạng thái và Offer"
      density="dense"
      hideAccountCard
    >
      <div className="rj-rec-page">
        <div className="rj-rec-top-bar">
          <Link to={backPath} className="rj-rec-btn rj-rec-btn-secondary">
            <Icon name="arrow-left" size={16} />
            <span>Quay lại danh sách</span>
          </Link>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span className="rj-rec-badge rj-rec-badge-brand">
              {isStaff ? 'Chế độ chỉ xem (Staff)' : 'Quyền quản lý HR'}
            </span>
            {canManage && detail && detail.allowedTransitions.length > 0 && (
              <button
                type="button"
                className="rj-rec-btn rj-rec-btn-secondary"
                onClick={() => setIsTransitionOpen(true)}
              >
                <Icon name="arrow-right" size={16} />
                <span>Chuyển trạng thái</span>
              </button>
            )}
          </div>
        </div>

        {loading && (
          <div className="rj-rec-banner rj-rec-banner-info" role="status">
            <Icon name="spinner" size={18} />
            <span>Đang tải chi tiết đơn ứng tuyển...</span>
          </div>
        )}

        {error && (
          <div className="rj-rec-banner rj-rec-banner-danger" role="alert">
            <Icon name="alert-circle" size={18} />
            <div>
              <strong>Không thể hiển thị đơn ứng tuyển:</strong> {error}
            </div>
          </div>
        )}

        {!loading && !error && detail && (
          <>
            <section className="rj-rec-card" aria-label="Thông tin ứng viên và JD">
              <div className="rj-rec-card-head">
                <div>
                  <div
                    style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}
                  >
                    <h1 className="rj-rec-title">
                      {detail.candidateName || `Ứng viên #${detail.candidateUserId}`}
                    </h1>
                    <ApplicationStatusBadge status={detail.status} />
                  </div>
                  <p className="rj-rec-subtitle" style={{ marginTop: '4px' }}>
                    Vị trí: <strong>{detail.jobTitle}</strong> &bull; {detail.companyName} &bull;
                    Email: <strong>{detail.candidateEmail}</strong>
                  </p>
                </div>

                <div
                  style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}
                >
                  <span className="rj-rec-badge rj-rec-badge-success rj-rec-tabular">
                    Matching: {detail.matchScore}%
                  </span>
                  {detail.cvSnapshotUrl && (
                    <a
                      href={detail.cvSnapshotUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rj-rec-btn rj-rec-btn-secondary"
                    >
                      <Icon name="file-check" size={16} />
                      <span>Xem CV PDF</span>
                    </a>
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

            <div className="rj-rec-grid-detail">
              <div className="rj-rec-col">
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
                    setRefreshKey((k) => k + 1);
                  }}
                />
              </div>

              <div className="rj-rec-col">
                <ApplicationTimeline currentStatus={detail.status} histories={detail.histories} />
              </div>
            </div>

            {canManage && (
              <>
                <AddInterviewRoundModal
                  applicationId={detail.id}
                  isOpen={isAddRoundOpen}
                  onClose={() => setIsAddRoundOpen(false)}
                  onSuccess={() => {
                    setIsAddRoundOpen(false);
                    void loadDetail();
                  }}
                />
                <UpdateRoundModal
                  applicationId={detail.id}
                  round={roundToUpdate}
                  onClose={() => setRoundToUpdate(null)}
                  onSuccess={() => {
                    setRoundToUpdate(null);
                    void loadDetail();
                  }}
                />
                <ProposeSlotsModal
                  key={
                    slotModalState
                      ? `${slotModalState.round.id}-${slotModalState.mode}`
                      : 'propose-closed'
                  }
                  round={slotModalState?.round ?? null}
                  mode={slotModalState?.mode ?? 'propose'}
                  onClose={() => setSlotModalState(null)}
                  onSuccess={() => {
                    setSlotModalState(null);
                    void loadDetail();
                  }}
                />
                <StatusTransitionModal
                  detail={detail}
                  isOpen={isTransitionOpen}
                  onClose={() => setIsTransitionOpen(false)}
                  onSuccess={(updated) => {
                    setIsTransitionOpen(false);
                    setDetail(updated);
                  }}
                />
                <SendOfferModal
                  applicationId={detail.id}
                  defaultPosition={detail.jobTitle}
                  isOpen={isSendOfferOpen}
                  onClose={() => setIsSendOfferOpen(false)}
                  onSuccess={() => {
                    setIsSendOfferOpen(false);
                    setRefreshKey((k) => k + 1);
                  }}
                />
              </>
            )}
          </>
        )}
      </div>
    </RoleHomeLayout>
  );
};

export default ApplicationDetailPage;
