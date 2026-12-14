import React, { useId } from 'react';
import { EmptyState } from '../../../shared/components/EmptyState';
import { Icon } from '../../../shared/components/Icon';
import { TruncatedCellText } from './TruncatedCellText';
import {
  formatApplicationDate,
  formatApplicationDateTime,
  formatApplicationTime,
  getInterviewResultMeta,
} from '../api/recruitmentApi';
import type { ApplicationStatus, InterviewRoundResponse } from '../types';

export interface InterviewRoundsSectionProps {
  readonly rounds: readonly InterviewRoundResponse[];
  readonly canManage: boolean;
  readonly canSendOffer: boolean;
  readonly applicationStatus: ApplicationStatus;
  readonly onAddRound?: () => void;
  readonly onUpdateRound?: (round: InterviewRoundResponse) => void;
}

export const InterviewRoundsSection: React.FC<InterviewRoundsSectionProps> = ({
  rounds,
  canManage,
  canSendOffer,
  applicationStatus,
  onAddRound,
  onUpdateRound,
}) => {
  const addBlockedHintId = useId();
  const editBlockedHintId = useId();

  const canAddRound =
    canManage && (applicationStatus === 'SCREENING' || applicationStatus === 'INTERVIEW');
  const canEditRound = canManage && applicationStatus === 'INTERVIEW';

  const sortedRounds = [...rounds].sort((a, b) => a.roundNo - b.roundNo || a.id - b.id);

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
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
};
