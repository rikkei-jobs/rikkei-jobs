import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import { getMyInterviews, pickInterviewSlot } from '../api/recruitmentApi';
import {
  ApplicationStatusBadge,
  InterviewScheduleStatusBadge,
  InterviewSlotStatusBadge,
} from '../components/ApplicationStatusBadge';
import '../styles/recruitment.css';
import type { CandidateInterviewInvitation, InterviewSlot } from '../types';

function formatSlotWindow(startAt: string, endAt: string): string {
  const start = new Date(startAt);
  const end = new Date(endAt);
  return `${start.toLocaleString('vi-VN')} - ${end.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

interface PendingSlotConfirmation {
  readonly invitation: CandidateInterviewInvitation;
  readonly slot: InterviewSlot;
}

export const CandidateInterviewsPage: React.FC = () => {
  const [invitations, setInvitations] = useState<readonly CandidateInterviewInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [pendingPick, setPendingPick] = useState<PendingSlotConfirmation | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const reloadInvitations = useCallback(async () => {
    try {
      const data = await getMyInterviews();
      setInvitations(data);
      setNowMs(Date.now());
      setError(null);
    } catch (err: unknown) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Không thể tải danh sách lịch phỏng vấn.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getMyInterviews(controller.signal)
      .then((data) => {
        setInvitations(data);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        setError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : 'Không thể tải danh sách lịch phỏng vấn.',
        );
        setLoading(false);
      });

    return () => controller.abort();
  }, []);

  const handleConfirmPick = async () => {
    if (!pendingPick) {
      return;
    }

    setSubmitting(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const schedule = await pickInterviewSlot(pendingPick.invitation.roundId, {
        slotId: pendingPick.slot.id,
      });
      setPendingPick(null);
      setActionSuccess(
        `Đã xác nhận lịch phỏng vấn cho "${pendingPick.invitation.jobTitle}" (${pendingPick.invitation.roundName}). Link phòng họp Rikkei Meet: ${schedule.meetUrl}`,
      );
      await reloadInvitations();
    } catch (err: unknown) {
      setPendingPick(null);
      const message =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Không thể chọn khung giờ phỏng vấn này.';
      setActionError(message);
      await reloadInvitations();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <RoleHomeLayout
      roleTitle="Ứng viên"
      roleBadgeClass="rj-role-candidate"
      roleIcon="user"
      description="Lời mời và lịch phỏng vấn của tôi"
      hideAccountCard
    >
      <div className="rj-rec-page">
        <div className="rj-rec-header">
          <div>
            <h2 className="rj-rec-title">Lời mời &amp; Lịch phỏng vấn</h2>
            <p className="rj-rec-subtitle">
              Chọn khung giờ phù hợp để hệ thống tự động tạo phòng họp Rikkei Meet và gửi lịch hẹn
              (.ics) qua email.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Link to="/candidate/applications" className="rj-rec-btn rj-rec-btn-secondary">
              <Icon name="file-check" size={16} />
              <span>Đơn ứng tuyển</span>
            </Link>
            <button
              type="button"
              className="rj-rec-btn rj-rec-btn-secondary"
              onClick={() => {
                setLoading(true);
                void reloadInvitations();
              }}
            >
              <Icon name="refresh" size={16} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {actionError && (
          <div className="rj-rec-banner rj-rec-banner-danger" role="alert">
            <Icon name="alert-circle" size={18} />
            <span>{actionError}</span>
          </div>
        )}

        {actionSuccess && (
          <div className="rj-rec-banner rj-rec-banner-success" role="status">
            <Icon name="check-circle" size={18} />
            <span>{actionSuccess}</span>
          </div>
        )}

        {loading && (
          <div className="rj-rec-banner rj-rec-banner-info" role="status">
            <Icon name="spinner" size={18} />
            <span>Đang tải danh sách lời mời phỏng vấn...</span>
          </div>
        )}

        {error && (
          <div className="rj-rec-banner rj-rec-banner-danger" role="alert">
            <Icon name="alert-circle" size={18} />
            <span>{error}</span>
          </div>
        )}

        {!loading && !error && invitations.length === 0 && (
          <section className="rj-rec-card">
            <div className="rj-rec-banner rj-rec-banner-info">
              <Icon name="calendar" size={18} />
              <span>Hiện tại bạn chưa có lời mời hoặc lịch phỏng vấn nào.</span>
            </div>
          </section>
        )}

        {!loading && !error && invitations.length > 0 && (
          <div className="rj-rec-offer-list">
            {invitations.map((inv) => {
              const cancelledOrPast = inv.scheduleHistory.filter(
                (item) => item.id !== inv.activeSchedule?.id,
              );

              return (
                <article
                  key={inv.roundId}
                  className="rj-rec-offer-card"
                  aria-label={`${inv.jobTitle} - Vòng ${inv.roundNo}`}
                >
                  <div className="rj-rec-card-head">
                    <div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <h3 className="rj-rec-card-title">{inv.jobTitle}</h3>
                        <ApplicationStatusBadge status={inv.applicationStatus} />
                      </div>
                      <p className="rj-rec-subtitle" style={{ marginTop: '4px' }}>
                        {inv.companyName} &bull;{' '}
                        <strong>
                          Vòng {inv.roundNo}: {inv.roundName}
                        </strong>{' '}
                        &bull; Người phỏng vấn: <strong>{inv.interviewerEmail}</strong>
                      </p>
                    </div>
                    {inv.activeSchedule && (
                      <InterviewScheduleStatusBadge status={inv.activeSchedule.status} />
                    )}
                  </div>

                  {inv.roundNote && (
                    <p className="rj-rec-subtitle" style={{ margin: 0 }}>
                      <strong>Ghi chú vòng phỏng vấn:</strong> {inv.roundNote}
                    </p>
                  )}

                  {inv.activeSchedule && (
                    <div className="rj-rec-banner rj-rec-banner-success">
                      <Icon name="check-circle" size={18} />
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '12px',
                          width: '100%',
                        }}
                      >
                        <div>
                          <div>
                            <strong>Lịch phỏng vấn đã chốt:</strong>{' '}
                            <span className="rj-rec-tabular">
                              {formatSlotWindow(
                                inv.activeSchedule.startAt,
                                inv.activeSchedule.endAt,
                              )}
                            </span>
                          </div>
                          <div className="rj-rec-subtitle" style={{ marginTop: '2px' }}>
                            Phòng họp: {inv.activeSchedule.meetUrl}
                          </div>
                        </div>
                        <a
                          href={inv.activeSchedule.meetUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="rj-rec-btn rj-rec-btn-primary"
                        >
                          <Icon name="eye" size={16} />
                          <span>Vào phòng họp</span>
                        </a>
                      </div>
                    </div>
                  )}

                  {inv.slots.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <strong style={{ fontSize: '0.875rem' }}>
                        {inv.activeSchedule
                          ? 'Danh sách khung giờ đã đề xuất:'
                          : 'Vui lòng chọn 1 khung giờ phỏng vấn:'}
                      </strong>
                      {inv.slots.map((slot) => {
                        const isExpired = new Date(slot.startAt).getTime() <= nowMs;
                        const canPick =
                          inv.activeSchedule === null && slot.status === 'OPEN' && !isExpired;
                        const rowClass =
                          slot.status === 'PICKED'
                            ? 'rj-rec-slot-option rj-rec-slot-option-picked'
                            : slot.status === 'CANCELLED'
                              ? 'rj-rec-slot-option rj-rec-slot-option-cancelled'
                              : 'rj-rec-slot-option';

                        return (
                          <div key={slot.id} className={rowClass}>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                                flexWrap: 'wrap',
                              }}
                            >
                              <Icon name="clock" size={16} />
                              <span className="rj-rec-tabular" style={{ fontWeight: 600 }}>
                                {formatSlotWindow(slot.startAt, slot.endAt)}
                              </span>
                              <InterviewSlotStatusBadge status={slot.status} />
                            </div>

                            {canPick && (
                              <button
                                type="button"
                                className="rj-rec-btn rj-rec-btn-primary"
                                onClick={() => setPendingPick({ invitation: inv, slot })}
                                disabled={submitting}
                              >
                                <Icon name="check" size={16} />
                                <span>Chọn khung giờ</span>
                              </button>
                            )}

                            {inv.activeSchedule === null && slot.status === 'OPEN' && isExpired && (
                              <span className="rj-rec-badge rj-rec-badge-muted">Đã quá hạn</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {cancelledOrPast.length > 0 && (
                    <div className="rj-rec-slot-list-box">
                      <div className="rj-rec-slot-list-header">
                        <span>Lịch sử lịch phỏng vấn cũ / đã hủy ({cancelledOrPast.length})</span>
                      </div>
                      <ul className="rj-rec-slot-list">
                        {cancelledOrPast.map((item) => (
                          <li key={item.id} className="rj-rec-slot-chip">
                            <span className="rj-rec-tabular">
                              {formatSlotWindow(item.startAt, item.endAt)}
                            </span>
                            <InterviewScheduleStatusBadge status={item.status} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {pendingPick && (
          <div className="rj-rec-modal-backdrop" role="presentation">
            <div
              className="rj-rec-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="confirm-slot-title"
            >
              <div className="rj-rec-modal-header">
                <h3 id="confirm-slot-title" className="rj-rec-modal-title">
                  Xác nhận chọn khung giờ phỏng vấn
                </h3>
                <button
                  type="button"
                  className="rj-rec-btn rj-rec-btn-secondary"
                  aria-label="Đóng"
                  onClick={() => setPendingPick(null)}
                  disabled={submitting}
                >
                  <Icon name="x" size={16} />
                </button>
              </div>

              <div className="rj-rec-banner rj-rec-banner-warning">
                <Icon name="alert-circle" size={18} />
                <div>
                  Bạn sắp chọn khung giờ{' '}
                  <strong className="rj-rec-tabular">
                    {formatSlotWindow(pendingPick.slot.startAt, pendingPick.slot.endAt)}
                  </strong>{' '}
                  cho vị trí <strong>{pendingPick.invitation.jobTitle}</strong> (Vòng{' '}
                  {pendingPick.invitation.roundNo}). Các khung giờ còn lại sẽ tự động bị hủy và hệ
                  thống sẽ tạo phòng họp Rikkei Meet gửi qua email hai bên.
                </div>
              </div>

              <div className="rj-rec-modal-footer">
                <button
                  type="button"
                  className="rj-rec-btn rj-rec-btn-secondary"
                  onClick={() => setPendingPick(null)}
                  disabled={submitting}
                >
                  Quay lại
                </button>
                <button
                  type="button"
                  className="rj-rec-btn rj-rec-btn-primary"
                  onClick={() => void handleConfirmPick()}
                  disabled={submitting}
                >
                  {submitting ? <Icon name="spinner" size={16} /> : <Icon name="check" size={16} />}
                  <span>{submitting ? 'Đang tạo phòng họp...' : 'Xác nhận chốt lịch'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </RoleHomeLayout>
  );
};

export default CandidateInterviewsPage;
