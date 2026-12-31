import React, { useId, useState } from 'react';
import { EmptyState } from '../../../shared/components/EmptyState';
import { Icon } from '../../../shared/components/Icon';
import {
  formatApplicationDate,
  formatApplicationDateTime,
  formatApplicationTime,
  getInterviewResultMeta,
} from '../api/recruitmentApi';
import type { ApplicationStatus, InterviewRoundResponse } from '../types';
import { InterviewScheduleStatusBadge, InterviewSlotStatusBadge } from './ApplicationStatusBadge';
import { getInterviewLapse, isJoinWindowClosed } from '../api/interviewLapse';
import { TruncatedCellText } from './TruncatedCellText';

export interface InterviewRoundsSectionProps {
  readonly rounds: readonly InterviewRoundResponse[];
  readonly canManage: boolean;
  readonly canSendOffer: boolean;
  readonly applicationStatus: ApplicationStatus;
  readonly candidateName?: string;
  readonly candidateEmail?: string;
  readonly onAddRound?: () => void;
  readonly onUpdateRound?: (round: InterviewRoundResponse) => void;
  readonly onProposeSlots?: (round: InterviewRoundResponse) => void;
  readonly onRescheduleRound?: (round: InterviewRoundResponse) => void;
}

function formatSlotWindow(startAt: string, endAt: string): string {
  const startTime = formatApplicationTime(startAt);
  const endTime = formatApplicationTime(endAt);
  const datePart = formatApplicationDate(startAt);
  if (startTime && endTime) {
    return `${startTime} – ${endTime} · ${datePart}`;
  }
  return formatApplicationDateTime(startAt);
}

export const InterviewRoundsSection: React.FC<InterviewRoundsSectionProps> = ({
  rounds,
  canManage,
  canSendOffer,
  applicationStatus,
  candidateName,
  candidateEmail,
  onAddRound,
  onUpdateRound,
  onProposeSlots,
  onRescheduleRound,
}) => {
  const [nowMs] = useState(() => Date.now());
  const addBlockedHintId = useId();
  const editBlockedHintId = useId();

  const canAddRound =
    canManage && (applicationStatus === 'SCREENING' || applicationStatus === 'INTERVIEW');
  const canEditRound = canManage && applicationStatus === 'INTERVIEW';
  const canScheduleRound =
    canManage && (applicationStatus === 'SCREENING' || applicationStatus === 'INTERVIEW');

  const sortedRounds = [...rounds].sort((a, b) => a.roundNo - b.roundNo || a.id - b.id);
  const roundsWithSchedules = sortedRounds.filter((round) => {
    const slots = round.slots ?? [];
    const schedules = round.schedules ?? [];
    return slots.length > 0 || round.activeSchedule != null || schedules.length > 0;
  });

  const addBlockedHint =
    applicationStatus === 'SUBMITTED'
      ? 'Cần chuyển hồ sơ sang giai đoạn Sàng lọc hoặc Phỏng vấn trước khi thêm vòng phỏng vấn.'
      : 'Hồ sơ ở trạng thái hiện tại không thể thêm vòng phỏng vấn mới.';

  return (
    <article className="rj-docked-panel" aria-labelledby="rec-rounds-heading">
      <div className="rj-docked-panel-head">
        <div className="rj-row">
          <h2 id="rec-rounds-heading" className="rj-docked-panel-title">
            Các vòng phỏng vấn
          </h2>
          <span className="rj-section-title-count rj-tabular-nums">{sortedRounds.length}</span>
        </div>

        {canManage && (
          <button
            type="button"
            className="rj-btn rj-btn-primary rj-btn-sm"
            disabled={!canAddRound}
            aria-describedby={!canAddRound ? addBlockedHintId : undefined}
            onClick={onAddRound}
          >
            <Icon name="calendar" size={15} />
            <span>Thêm vòng phỏng vấn</span>
          </button>
        )}
      </div>

      {((canManage && !canAddRound) ||
        applicationStatus === 'INTERVIEW' ||
        sortedRounds.length === 0 ||
        (canManage && !canEditRound)) && (
        <div className="rj-docked-panel-body rj-stack-sm rec-rounds-notices">
          {canManage && !canAddRound && (
            <p id={addBlockedHintId} className="rj-form-hint rj-mb-0">
              {addBlockedHint}
            </p>
          )}

          {applicationStatus === 'INTERVIEW' && (
            <div
              className={`rj-alert ${canSendOffer ? 'rj-alert-success' : 'rj-alert-warning'} rec-offer-banner`}
              role="note"
            >
              <Icon name={canSendOffer ? 'check-circle' : 'alert-circle'} size={18} />
              <span>
                {canSendOffer
                  ? 'Đủ điều kiện đề nghị nhận việc: Mọi vòng phỏng vấn đã hoàn tất và vòng cuối cùng đạt kết quả Đạt.'
                  : 'Chưa đủ điều kiện đề nghị nhận việc: Cần ít nhất một vòng phỏng vấn, không còn vòng chờ kết quả và vòng cuối cùng phải Đạt.'}
              </span>
            </div>
          )}

          {sortedRounds.length === 0 && (
            <EmptyState
              icon="calendar"
              compact
              headingLevel={3}
              title="Chưa có vòng phỏng vấn nào"
              description={
                canManage
                  ? 'Hãy thêm vòng phỏng vấn đầu tiên khi hồ sơ bước vào giai đoạn sàng lọc hoặc phỏng vấn.'
                  : 'Hồ sơ này hiện chưa có vòng phỏng vấn nào được lên lịch.'
              }
            />
          )}

          {sortedRounds.length > 0 && canManage && !canEditRound && (
            <p id={editBlockedHintId} className="rj-form-hint rj-mb-0">
              Chỉ có thể cập nhật kết quả khi hồ sơ đang ở giai đoạn Phỏng vấn.
            </p>
          )}
        </div>
      )}

      {sortedRounds.length > 0 && (
        <div className="rec-table-scroll">
          <table className="rec-dense-table rec-rounds-table">
            <thead>
              <tr>
                <th scope="col">Vòng &amp; Lịch hẹn</th>
                <th scope="col">Người phỏng vấn</th>
                <th scope="col">Kết quả &amp; Điểm</th>
                <th scope="col">Ghi chú</th>
                {canManage && <th scope="col">Cập nhật</th>}
              </tr>
            </thead>
            <tbody>
              {sortedRounds.map((round) => {
                const resultMeta = getInterviewResultMeta(round.result);
                const slots = round.slots ?? [];
                const activeSchedule = round.activeSchedule ?? null;
                const canProposeForRound =
                  canScheduleRound && round.result === 'PENDING' && activeSchedule === null;
                const canRescheduleForRound =
                  canScheduleRound &&
                  round.result === 'PENDING' &&
                  (activeSchedule !== null || slots.length > 0);

                return (
                  <tr key={round.id}>
                    <td className="rj-tabular-nums rec-cell-two-line">
                      <div className="rec-round-title-line">
                        <span className="rec-round-num">#{round.roundNo}</span>
                        <TruncatedCellText text={round.name} className="rec-cell-ellipsis" />
                      </div>
                      {round.scheduledAt ? (
                        formatApplicationTime(round.scheduledAt) ? (
                          <span className="rec-date-cell">
                            <span className="rec-date-cell-time">
                              {formatApplicationTime(round.scheduledAt)}
                            </span>{' '}
                            <span className="rec-date-cell-date">
                              {formatApplicationDate(round.scheduledAt)}
                            </span>
                          </span>
                        ) : (
                          <span className="rec-cell-subtext">
                            {formatApplicationDateTime(round.scheduledAt)}
                          </span>
                        )
                      ) : activeSchedule ? (
                        <span className="rec-cell-subtext">
                          {formatSlotWindow(activeSchedule.startAt, activeSchedule.endAt)}
                        </span>
                      ) : slots.length > 0 ? (
                        <span className="rec-cell-subtext">
                          Đã đề xuất {slots.length} khung giờ
                        </span>
                      ) : (
                        <span className="rec-cell-subtext">Chưa lên lịch</span>
                      )}
                    </td>
                    <td>
                      <TruncatedCellText
                        text={round.interviewerEmail}
                        className="rec-cell-subtext rec-cell-ellipsis"
                      />
                    </td>
                    <td className="rj-tabular-nums rec-cell-two-line">
                      <div className="rec-round-result-stack">
                        <span className={`rec-round-badge ${resultMeta.toneClass}`}>
                          <Icon name={resultMeta.icon} size={14} />
                          <span>{resultMeta.label}</span>
                        </span>
                        <span className="rec-round-score">
                          {round.score !== null && round.score !== undefined
                            ? `${round.score} / 100`
                            : '—'}
                        </span>
                      </div>
                    </td>
                    <td>
                      {round.note ? (
                        <TruncatedCellText
                          text={round.note}
                          className="rec-cell-subtext rec-cell-ellipsis"
                        />
                      ) : (
                        <span className="rec-cell-subtext rec-cell-ellipsis">—</span>
                      )}
                    </td>
                    {canManage && (
                      <td>
                        <div className="rj-row">
                          {canProposeForRound && onProposeSlots && (
                            <button
                              type="button"
                              className="rj-btn rj-btn-primary rec-table-action-btn"
                              onClick={() => onProposeSlots(round)}
                            >
                              <Icon name="calendar" size={14} />
                              <span>Đề xuất lịch</span>
                            </button>
                          )}
                          {canRescheduleForRound && onRescheduleRound && (
                            <button
                              type="button"
                              className="rj-btn rj-btn-secondary rec-table-action-btn"
                              onClick={() => onRescheduleRound(round)}
                            >
                              <Icon name="refresh" size={14} />
                              <span>Đổi lịch</span>
                            </button>
                          )}
                          <button
                            type="button"
                            className="rj-btn rj-btn-secondary rec-table-action-btn"
                            disabled={!canEditRound}
                            aria-describedby={!canEditRound ? editBlockedHintId : undefined}
                            onClick={() => onUpdateRound?.(round)}
                          >
                            <Icon name="pencil" size={14} />
                            <span>Cập nhật kết quả</span>
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {roundsWithSchedules.length > 0 && (
        <div className="rj-docked-panel-body rj-divider-top rj-stack-sm">
          {roundsWithSchedules.map((round) => {
            const slots = round.slots ?? [];
            const activeSchedule = round.activeSchedule ?? null;
            const pastSchedules = (round.schedules ?? []).filter(
              (item) => item.id !== activeSchedule?.id,
            );
            const lapse = getInterviewLapse(slots, round.schedules ?? [], activeSchedule);
            const joinClosed = isJoinWindowClosed(activeSchedule?.endAt, nowMs);

            return (
              <section
                key={`schedule-${round.id}`}
                className="rj-surface-card--inset rj-stack-sm"
                aria-label={`Lịch phỏng vấn vòng ${round.roundNo}`}
              >
                <div className="rj-row-between">
                  <div className="rj-row">
                    <strong className="rec-section-heading">
                      Vòng #{round.roundNo}: {round.name}
                    </strong>
                    {activeSchedule && (
                      <InterviewScheduleStatusBadge status={activeSchedule.status} />
                    )}
                  </div>

                  {(candidateName || candidateEmail) && (
                    <span className="rec-cell-subtext">
                      Ứng viên: <strong>{candidateName || candidateEmail}</strong>
                      {candidateName && candidateEmail ? ` (${candidateEmail})` : ''}
                    </span>
                  )}
                </div>

                {activeSchedule && (
                  <div className="rj-alert rj-alert-success" role="status">
                    <Icon name="check-circle" size={18} />
                    <div className="rj-row-between rj-flex-1 rj-min-w-0">
                      <div className="rj-stack-xs rj-min-w-0">
                        <strong>Phòng họp Rikkei Meet đã xác nhận</strong>
                        <span className="rj-tabular-nums">
                          {formatSlotWindow(activeSchedule.startAt, activeSchedule.endAt)}
                        </span>
                      </div>
                      {joinClosed ? (
                        <span className="rec-status-badge rj-badge-neutral">
                          Đã quá giờ phỏng vấn
                        </span>
                      ) : (
                        <a
                          href={activeSchedule.meetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rj-btn rj-btn-primary rj-btn-sm"
                        >
                          <Icon name="eye" size={15} />
                          <span>Vào phòng họp</span>
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {lapse && round.result === 'PENDING' && (
                  <div className="rj-alert rj-alert-danger" role="status">
                    <Icon name="alert-circle" size={18} />
                    <span>
                      {lapse === 'NO_SHOW'
                        ? 'Buổi phỏng vấn đã quá giờ mà chưa có kết quả. Hãy nhập kết quả, đề xuất lịch mới hoặc đóng đơn.'
                        : 'Không có khung giờ nào được chọn trước khi hết hạn. Hãy đề xuất lịch mới hoặc đóng đơn.'}
                    </span>
                  </div>
                )}

                {slots.length > 0 && (
                  <div className="rj-stack-xs">
                    <span className="rj-kpi-label rj-tabular-nums">
                      Khung giờ đã đề xuất ({slots.length})
                    </span>
                    <ul className="rj-list-reset rj-spec-dl">
                      {slots.map((slot) => (
                        <li key={slot.id} className="rj-spec-row rj-tabular-nums">
                          <span>{formatSlotWindow(slot.startAt, slot.endAt)}</span>
                          <InterviewSlotStatusBadge status={slot.status} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {pastSchedules.length > 0 && (
                  <div className="rj-stack-xs">
                    <span className="rj-kpi-label rj-tabular-nums">
                      Lịch sử buổi hẹn ({pastSchedules.length})
                    </span>
                    <ul className="rj-list-reset rj-spec-dl">
                      {pastSchedules.map((item) => (
                        <li key={item.id} className="rj-spec-row rj-tabular-nums">
                          <span>{formatSlotWindow(item.startAt, item.endAt)}</span>
                          <InterviewScheduleStatusBadge status={item.status} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </article>
  );
};
