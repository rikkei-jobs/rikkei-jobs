import React from 'react';
import { Icon } from '../../../shared/components/Icon';
import type { ApplicationStatus, InterviewRound } from '../types';
import {
  InterviewResultBadge,
  InterviewScheduleStatusBadge,
  InterviewSlotStatusBadge,
} from './ApplicationStatusBadge';

export interface InterviewRoundsSectionProps {
  readonly rounds: readonly InterviewRound[];
  readonly applicationStatus: ApplicationStatus;
  readonly canManage: boolean;
  readonly candidateName?: string;
  readonly candidateEmail?: string;
  readonly onAddRound: () => void;
  readonly onUpdateRound: (round: InterviewRound) => void;
  readonly onProposeSlots?: (round: InterviewRound) => void;
  readonly onRescheduleRound?: (round: InterviewRound) => void;
}

function formatSlotWindow(startAt: string, endAt: string): string {
  const start = new Date(startAt);
  const end = new Date(endAt);
  return `${start.toLocaleString('vi-VN')} - ${end.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

export const InterviewRoundsSection: React.FC<InterviewRoundsSectionProps> = ({
  rounds,
  applicationStatus,
  canManage,
  candidateName,
  candidateEmail,
  onAddRound,
  onUpdateRound,
  onProposeSlots,
  onRescheduleRound,
}) => {
  const isTerminal =
    applicationStatus === 'HIRED' ||
    applicationStatus === 'REJECTED' ||
    applicationStatus === 'WITHDRAWN';

  return (
    <section className="rj-rec-card" aria-labelledby="rounds-section-heading">
      <div className="rj-rec-card-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <h3 id="rounds-section-heading" className="rj-rec-card-title">
            Các vòng phỏng vấn (UT-02 &amp; UT-06)
          </h3>
          <span className="rj-rec-badge rj-rec-badge-muted">{rounds.length} vòng</span>
        </div>

        {canManage && !isTerminal && (
          <button type="button" className="rj-rec-btn rj-rec-btn-primary" onClick={onAddRound}>
            <Icon name="calendar" size={16} />
            <span>Thêm vòng phỏng vấn</span>
          </button>
        )}
      </div>

      {rounds.length === 0 ? (
        <div className="rj-rec-banner rj-rec-banner-info">
          <Icon name="calendar" size={18} />
          <span>Chưa có vòng phỏng vấn nào được thiết lập cho đơn ứng tuyển này.</span>
        </div>
      ) : (
        <div className="rj-rec-round-list">
          {rounds.map((round) => {
            const slots = round.slots ?? [];
            const activeSchedule = round.activeSchedule ?? null;
            const pastSchedules = (round.schedules ?? []).filter(
              (item) => item.id !== activeSchedule?.id,
            );

            return (
              <article key={round.id} className="rj-rec-round-item">
                <div className="rj-rec-round-head">
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <strong className="rj-rec-round-title">
                        Vòng {round.roundNo}: {round.name}
                      </strong>
                      <InterviewResultBadge result={round.result} />
                      {round.score !== null && round.score !== undefined && (
                        <span className="rj-rec-badge rj-rec-badge-muted rj-rec-tabular">
                          Điểm: {round.score}/100
                        </span>
                      )}
                    </div>
                    <p className="rj-rec-subtitle" style={{ marginTop: '4px' }}>
                      Người phỏng vấn: <strong>{round.interviewerEmail}</strong>
                      {round.scheduledAt && (
                        <>
                          {' '}
                          &bull; Dự kiến:{' '}
                          <span className="rj-rec-tabular">
                            {new Date(round.scheduledAt).toLocaleString('vi-VN')}
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  {canManage && !isTerminal && (
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {!activeSchedule && onProposeSlots && (
                        <button
                          type="button"
                          className="rj-rec-btn rj-rec-btn-primary"
                          onClick={() => onProposeSlots(round)}
                        >
                          <Icon name="calendar" size={14} />
                          <span>Đề xuất lịch phỏng vấn</span>
                        </button>
                      )}
                      {(activeSchedule !== null || slots.length > 0) && onRescheduleRound && (
                        <button
                          type="button"
                          className="rj-rec-btn rj-rec-btn-secondary"
                          onClick={() => onRescheduleRound(round)}
                        >
                          <Icon name="refresh" size={14} />
                          <span>Đổi lịch phỏng vấn</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="rj-rec-btn rj-rec-btn-secondary"
                        onClick={() => onUpdateRound(round)}
                      >
                        <Icon name="pencil" size={14} />
                        <span>Cập nhật</span>
                      </button>
                    </div>
                  )}
                </div>

                {round.note && (
                  <p className="rj-rec-subtitle" style={{ margin: 0 }}>
                    <strong>Nhận xét:</strong> {round.note}
                  </p>
                )}

                {activeSchedule && (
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
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            flexWrap: 'wrap',
                          }}
                        >
                          <strong>Phòng họp Rikkei Meet đã xác nhận</strong>
                          <InterviewScheduleStatusBadge status={activeSchedule.status} />
                        </div>
                        <div className="rj-rec-tabular" style={{ marginTop: '4px' }}>
                          {formatSlotWindow(activeSchedule.startAt, activeSchedule.endAt)}
                        </div>
                      </div>
                      <a
                        href={activeSchedule.meetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rj-rec-btn rj-rec-btn-primary"
                      >
                        <Icon name="eye" size={14} />
                        <span>Vào phòng họp</span>
                      </a>
                    </div>
                  </div>
                )}

                {slots.length > 0 && (
                  <div className="rj-rec-slot-list-box">
                    <div className="rj-rec-slot-list-header">
                      <span>Khung giờ đã đề xuất ({slots.length})</span>
                      {(candidateName || candidateEmail) && (
                        <span>
                          Ứng viên nhận lời mời: <strong>{candidateName || candidateEmail}</strong>
                          {candidateName && candidateEmail ? ` (${candidateEmail})` : ''}
                        </span>
                      )}
                    </div>
                    <ul className="rj-rec-slot-list">
                      {slots.map((slot) => (
                        <li key={slot.id} className="rj-rec-slot-chip">
                          <span className="rj-rec-tabular">
                            {formatSlotWindow(slot.startAt, slot.endAt)}
                          </span>
                          <InterviewSlotStatusBadge status={slot.status} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {pastSchedules.length > 0 && (
                  <div className="rj-rec-slot-list-box">
                    <div className="rj-rec-slot-list-header">
                      <span>Lịch sử buổi hẹn ({pastSchedules.length})</span>
                    </div>
                    <ul className="rj-rec-slot-list">
                      {pastSchedules.map((item) => (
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
    </section>
  );
};
