import React from 'react';
import type { ApplicationStatus, ApplicationStatusHistory } from '../types';
import { ApplicationStatusBadge } from './ApplicationStatusBadge';

export interface ApplicationTimelineProps {
  readonly currentStatus: ApplicationStatus;
  readonly histories: readonly ApplicationStatusHistory[];
}

export const ApplicationTimeline: React.FC<ApplicationTimelineProps> = ({
  currentStatus,
  histories,
}) => {
  return (
    <section className="rj-rec-card" aria-labelledby="timeline-heading">
      <div className="rj-rec-card-head">
        <h3 id="timeline-heading" className="rj-rec-card-title">
          Dòng thời gian trạng thái
        </h3>
        <ApplicationStatusBadge status={currentStatus} />
      </div>

      {histories.length === 0 ? (
        <p className="rj-rec-subtitle">Chưa có lịch sử chuyển trạng thái.</p>
      ) : (
        <ol className="rj-rec-timeline">
          {histories.map((item) => (
            <li key={item.id} className="rj-rec-timeline-item">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px',
                }}
              >
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}
                >
                  {item.fromStatus && (
                    <>
                      <span className="rj-rec-badge rj-rec-badge-muted">{item.fromStatus}</span>
                      <span aria-hidden="true">-&gt;</span>
                    </>
                  )}
                  <ApplicationStatusBadge status={item.toStatus} />
                </div>
                <span className="rj-rec-tabular" style={{ fontSize: '0.75rem' }}>
                  {new Date(item.createdAt).toLocaleString('vi-VN')}
                </span>
              </div>
              {item.note && (
                <p
                  style={{
                    margin: '6px 0 0 0',
                    fontSize: '0.875rem',
                    color: 'var(--rj-color-text-secondary)',
                  }}
                >
                  {item.note}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};
