import React from 'react';
import { Icon } from '../../../shared/components/Icon';
import type { ApplicationStatus, InterviewRound } from '../types';
import { InterviewResultBadge } from './ApplicationStatusBadge';

export interface InterviewRoundsSectionProps {
  readonly rounds: readonly InterviewRound[];
  readonly applicationStatus: ApplicationStatus;
  readonly canManage: boolean;
  readonly onAddRound: () => void;
  readonly onUpdateRound: (round: InterviewRound) => void;
}

export const InterviewRoundsSection: React.FC<InterviewRoundsSectionProps> = ({
  rounds,
  applicationStatus,
  canManage,
  onAddRound,
  onUpdateRound,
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
            Các vòng phỏng vấn (UT-02)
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
        <div className="rj-rec-table-wrap">
          <table className="rj-rec-table">
            <thead>
              <tr>
                <th>Vòng</th>
                <th>Người phỏng vấn</th>
                <th>Thời gian</th>
                <th>Kết quả</th>
                <th>Điểm</th>
                <th>Nhận xét</th>
                {canManage && !isTerminal && <th>Thao tác</th>}
              </tr>
            </thead>
            <tbody>
              {rounds.map((round) => (
                <tr key={round.id}>
                  <td>
                    <strong>Vòng {round.roundNo}:</strong> {round.name}
                  </td>
                  <td>{round.interviewerEmail}</td>
                  <td className="rj-rec-tabular">
                    {round.scheduledAt
                      ? new Date(round.scheduledAt).toLocaleString('vi-VN')
                      : 'Chưa xếp lịch'}
                  </td>
                  <td>
                    <InterviewResultBadge result={round.result} />
                  </td>
                  <td className="rj-rec-tabular">
                    {round.score !== null && round.score !== undefined
                      ? `${round.score}/100`
                      : '--'}
                  </td>
                  <td>{round.note || '--'}</td>
                  {canManage && !isTerminal && (
                    <td>
                      <button
                        type="button"
                        className="rj-rec-btn rj-rec-btn-secondary"
                        onClick={() => onUpdateRound(round)}
                      >
                        <Icon name="pencil" size={14} />
                        <span>Cập nhật</span>
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
