import React from 'react';
import { EmptyState } from '../../../shared/components/EmptyState';
import { Icon } from '../../../shared/components/Icon';
import { SectionTitle } from '../../../shared/components/SectionTitle';
import { formatApplicationDateTime } from '../api/recruitmentApi';
import type { ApplicationStatus, ApplicationStatusHistoryResponse } from '../types';
import { ApplicationProgressStepper } from './ApplicationProgressStepper';
import { ApplicationStatusBadge } from './ApplicationStatusBadge';

export interface ApplicationTimelineProps {
  readonly applicationId: number;
  readonly currentStatus: ApplicationStatus;
  readonly histories: readonly ApplicationStatusHistoryResponse[];
  readonly showStepper?: boolean;
}

export const ApplicationTimeline: React.FC<ApplicationTimelineProps> = ({
  applicationId,
  currentStatus,
  histories,
  showStepper = true,
}) => {
  const sortedHistories = [...histories].sort((a, b) => {
    const timeDiff = Date.parse(a.createdAt) - Date.parse(b.createdAt);
    return Number.isNaN(timeDiff) || timeDiff === 0 ? a.id - b.id : timeDiff;
  });

  const timelineList =
    sortedHistories.length === 0 ? (
      <EmptyState
        icon="clock"
        compact
        headingLevel={3}
        title="Chưa có lịch sử cập nhật trạng thái nào."
      />
    ) : (
      <ol className="rj-list-reset rj-stack-sm">
        {sortedHistories.map((entry) => (
          <li key={entry.id} className="rec-timeline-item">
            <span className="rec-timeline-dot" aria-hidden="true" />
            <div className="rj-row-between">
              <div className="rj-row">
                {entry.fromStatus ? (
                  <>
                    <ApplicationStatusBadge status={entry.fromStatus} />
                    <span aria-hidden="true">
                      <Icon name="arrow-right" size={14} />
                    </span>
                    <ApplicationStatusBadge status={entry.toStatus} />
                  </>
                ) : (
                  <ApplicationStatusBadge status={entry.toStatus} />
                )}
              </div>
              <time className="rec-timeline-time rj-tabular-nums" dateTime={entry.createdAt}>
                {formatApplicationDateTime(entry.createdAt)}
              </time>
            </div>
            {entry.note && <p className="rec-timeline-note">{entry.note}</p>}
          </li>
        ))}
      </ol>
    );

  if (!showStepper) {
    return (
      <article className="rj-docked-panel" aria-labelledby="rec-timeline-heading">
        <div className="rj-docked-panel-head">
          <h2 id="rec-timeline-heading" className="rj-docked-panel-title">
            Lịch sử thay đổi trạng thái
          </h2>
          <span className="rj-badge rj-badge-neutral rj-tabular-nums">
            {sortedHistories.length} mốc
          </span>
        </div>
        <div className="rj-docked-panel-body">{timelineList}</div>
      </article>
    );
  }

  return (
    <div className="rj-stack-lg">
      <article className="rj-surface-card rj-stack-md">
        <SectionTitle title="Tiến trình xử lý hồ sơ" className="rj-mb-0" />
        <ApplicationProgressStepper
          applicationId={applicationId}
          status={currentStatus}
          histories={sortedHistories}
        />
      </article>

      <article className="rj-surface-card rj-stack-md">
        <SectionTitle title="Lịch sử thay đổi trạng thái" className="rj-mb-0" />
        {timelineList}
      </article>
    </div>
  );
};
