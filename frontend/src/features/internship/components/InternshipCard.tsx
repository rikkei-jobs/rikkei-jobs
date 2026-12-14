import React from 'react';
import type { CandidateInternship } from '../types';
import { UserAvatar } from '../../../shared/components/Avatar';
import { Icon } from '../../../shared/components/Icon';

export interface InternshipCardProps {
  readonly internship: CandidateInternship;
  readonly animateEntrance?: boolean;
}

const VI_DATE_FORMATTER = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
});

const formatInternshipDate = (value?: string | null): string | null => {
  if (!value) {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  // Interpret date-only strings in Vietnam timezone to avoid UTC midnight day shifts.
  const isoInput = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T00:00:00+07:00` : trimmed;
  const parsed = new Date(isoInput);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return VI_DATE_FORMATTER.format(parsed);
};

const formatDateRange = (startDate?: string | null, endDate?: string | null): string => {
  const start = formatInternshipDate(startDate);
  const end = formatInternshipDate(endDate);

  if (start && end) {
    return `${start} – ${end}`;
  }
  if (start) {
    return `Từ ${start}`;
  }
  if (end) {
    return `Đến ${end}`;
  }
  return 'Chưa cập nhật thời gian';
};

export const InternshipCard: React.FC<InternshipCardProps> = ({
  internship,
  animateEntrance = false,
}) => {
  const tasks = internship.tasks ?? [];
  const taskCount = tasks.length;
  const hasFinalScore =
    internship.finalScore !== null &&
    internship.finalScore !== undefined &&
    Number.isFinite(internship.finalScore);
  const isPassed = hasFinalScore && internship.finalScore! >= 5;
  const mentorDisplay = internship.mentorEmail || 'Chưa có mentor';

  return (
    <article
      className={`rj-surface-card rj-surface-card--interactive rj-card-accent-top rj-stack-md${animateEntrance ? ' rj-stagger-item' : ''}`}
    >
      {/* Batch Summary Banner */}
      <div className="rj-row-between rj-items-start ci-banner">
        <div className="rj-row-start rj-flex-1">
          <div className="rj-badge-brand rj-btn-icon" aria-hidden="true">
            <Icon name="briefcase" size={20} />
          </div>

          <div className="rj-min-w-0">
            <h2 className="rj-role-card-title">
              {internship.batchName || internship.batchId || 'Chưa cập nhật đợt thực tập'}
            </h2>
            <div className="ci-batch-sub">
              {internship.batchId && (
                <span className="rj-badge rj-badge-neutral rj-tabular-nums rj-mono">
                  {internship.batchId}
                </span>
              )}
              <span className="ci-batch-dates rj-tabular-nums">
                <Icon name="calendar" size={14} />
                <span>{formatDateRange(internship.startDate, internship.endDate)}</span>
              </span>
            </div>
          </div>
        </div>

        <div
          className={`ci-score-banner${isPassed ? ' ci-score-banner--positive' : ''}`}
          aria-label="Điểm cuối kỳ"
        >
          <span className="ci-score-banner-label">
            <Icon name="badge-check" size={16} />
            <span>Điểm cuối kỳ</span>
          </span>
          <strong
            className={
              hasFinalScore
                ? `ci-stat-value ci-stat-value--score rj-tabular-nums${isPassed ? ' is-positive' : ''}`
                : 'rj-role-card-desc'
            }
          >
            {hasFinalScore ? (
              <>
                {internship.finalScore!.toFixed(2)}
                <span className="ci-score-scale">/10</span>
              </>
            ) : (
              'Chưa có điểm'
            )}
          </strong>
        </div>
      </div>

      <dl className="ci-dl">
        <div className="rj-cand-tile rj-stack-xs ci-dl-topic">
          <dt className="ci-dl-label">
            <Icon name="file-check" size={16} />
            <span>Đề tài thực tập</span>
          </dt>
          <dd className="ci-dl-value rj-role-card-title">
            {internship.topicName || 'Chưa cập nhật đề tài'}
          </dd>
        </div>

        <div className="rj-min-w-0">
          <dt className="ci-dl-label">
            <Icon name="user" size={16} />
            <span>Nhóm</span>
          </dt>
          <dd className="ci-dl-value">{internship.groupName || 'Chưa phân nhóm'}</dd>
        </div>

        <div className="rj-min-w-0">
          <dt className="ci-dl-label">
            <Icon name="mail" size={16} />
            <span>Mentor</span>
          </dt>
          <dd className="ci-dl-value rj-row">
            <UserAvatar name={mentorDisplay} size="sm" />
            <span>{mentorDisplay}</span>
          </dd>
        </div>

        <div className="rj-min-w-0">
          <dt className="ci-dl-label">
            <Icon name="check-circle" size={16} />
            <span>Hạng mục nghiệm thu</span>
          </dt>
          <dd className="ci-stat-value rj-role-card-title rj-tabular-nums">
            {taskCount}
            <span className="ci-score-scale"> hạng mục</span>
          </dd>
        </div>
      </dl>

      {tasks.length > 0 && (
        <div className="rj-divider-top rj-stack-xs">
          <h3 className="rj-role-card-title">Chi tiết hạng mục nghiệm thu</h3>
          <ul className="rj-list-reset rj-stack-2">
            {tasks.map((item) => {
              const hasScore =
                item.acceptedScore !== null &&
                item.acceptedScore !== undefined &&
                Number.isFinite(item.acceptedScore);
              const acceptedDate = formatInternshipDate(item.acceptedAt);
              const itemPassed = hasScore && item.acceptedScore! >= 5;

              return (
                <li key={item.id} className="rj-surface-card--inset rj-row-between ci-item-row">
                  <div className="rj-stack-xs rj-min-w-0">
                    <strong>{item.title}</strong>
                    {acceptedDate && (
                      <span className="rj-row rj-fact-label rj-tabular-nums">
                        <Icon name="calendar" size={14} />
                        <span>Nghiệm thu: {acceptedDate}</span>
                      </span>
                    )}
                  </div>
                  <span
                    className={`rj-badge rj-tabular-nums ${hasScore ? (itemPassed ? 'rj-badge-success' : 'rj-badge-warning') : 'rj-badge-neutral'}`}
                  >
                    {hasScore ? `${item.acceptedScore!.toFixed(1)}/10` : 'Chưa nghiệm thu'}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </article>
  );
};

export default InternshipCard;
