import React from 'react';
import type { JobMatchResponse } from '../api/jobMatch';
import { ErrorState } from './ErrorState';
import { Icon } from './Icon';
import { ListSkeleton } from './ListSkeleton';

export interface MatchScoreCardProps {
  readonly match: JobMatchResponse | null;
  readonly loading?: boolean;
  readonly error?: string | null;
  readonly onRetry?: () => void;
  readonly headingLevel?: 2 | 3;
  readonly title?: string;
  readonly subtitle?: string;
}

const DEFAULT_TITLE = 'Phân tích khớp kỹ năng JD (70/30)';
const DEFAULT_SUBTITLE = 'Chỉ tính điểm kỹ năng đã xác thực (70% bắt buộc, 30% ưu tiên)';
const RING_RADIUS = 35;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const MatchScoreCard: React.FC<MatchScoreCardProps> = ({
  match,
  loading = false,
  error = null,
  onRetry,
  headingLevel = 2,
  title = DEFAULT_TITLE,
  subtitle = DEFAULT_SUBTITLE,
}) => {
  const HeadingTag = headingLevel === 3 ? 'h3' : 'h2';

  if (loading) {
    return (
      <section className="rj-surface-card rj-stack-md" aria-label={title}>
        <ListSkeleton variant="card" count={1} label="Đang tính điểm phù hợp..." />
      </section>
    );
  }

  if (error) {
    return (
      <section className="rj-surface-card rj-stack-md" aria-label={title}>
        <ErrorState headingLevel={headingLevel} title={title} message={error} onRetry={onRetry} />
      </section>
    );
  }

  if (!match) {
    return null;
  }

  const rawScore =
    typeof match.score === 'number' && Number.isFinite(match.score) ? match.score : 0;
  const clampedScore = Math.max(0, Math.min(100, Math.round(rawScore)));
  const metSkills = Array.isArray(match.met) ? match.met : [];
  const missingSkills = Array.isArray(match.missing) ? match.missing : [];
  const belowMinimum = Boolean(match.belowMinimum);
  const dashOffset = RING_CIRCUMFERENCE * (1 - clampedScore / 100);
  const ringColorVar =
    clampedScore >= 70 && !belowMinimum
      ? 'var(--rj-color-status-success-text)'
      : clampedScore >= 50 || belowMinimum
        ? 'var(--rj-color-status-warning-text)'
        : 'var(--rj-color-status-danger-text)';

  const hasSkills = metSkills.length > 0 || missingSkills.length > 0;

  return (
    <section
      className="rj-surface-card rj-stack-md"
      aria-label={title}
      data-testid="match-score-card"
    >
      <div className="rj-row-between">
        <div className="rj-stack-xs rj-flex-1">
          <HeadingTag className="rj-docked-panel-title">{title}</HeadingTag>
          <p className="rj-cmd-sub">{subtitle}</p>
        </div>

        <div
          style={{
            position: 'relative',
            width: 84,
            height: 84,
            flexShrink: 0,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <svg
            width="84"
            height="84"
            viewBox="0 0 84 84"
            role="img"
            aria-label={`Điểm phù hợp ${clampedScore}%`}
            style={{ position: 'absolute', inset: 0 }}
          >
            <circle
              cx="42"
              cy="42"
              r={RING_RADIUS}
              fill="none"
              stroke="var(--rj-color-border-subtle)"
              strokeWidth="8"
            />
            <circle
              cx="42"
              cy="42"
              r={RING_RADIUS}
              fill="none"
              stroke={ringColorVar}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 42 42)"
            />
          </svg>
          <span
            className="rj-tabular-nums"
            aria-hidden="true"
            style={{
              fontWeight: 700,
              fontSize: '1.125rem',
              color: 'var(--rj-color-text-primary)',
            }}
          >
            {clampedScore}%
          </span>
        </div>
      </div>

      {belowMinimum && (
        <div className="rj-alert rj-alert-warning" role="alert">
          <Icon name="alert-circle" size={16} />
          <span>Có kỹ năng bắt buộc dưới 50% mức tối thiểu của JD.</span>
        </div>
      )}

      {!hasSkills ? (
        <div className="rj-alert rj-alert-info" role="status">
          <Icon name="info" size={16} />
          <span>JD này chưa cấu hình kỹ năng yêu cầu.</span>
        </div>
      ) : (
        <div className="rj-stack-md">
          <div className="rj-stack-sm">
            <p className="rj-fact-label" style={{ margin: 0 }}>
              Kỹ năng đạt yêu cầu ({metSkills.length})
            </p>
            {metSkills.length === 0 ? (
              <p className="rj-cmd-sub">Chưa có kỹ năng nào đạt mức yêu cầu.</p>
            ) : (
              <ul className="rj-list-reset rj-stack-xs">
                {metSkills.map((item) => (
                  <li
                    key={`${item.skillCode ?? item.skill}-${item.required ? 'req' : 'opt'}`}
                    className="rj-surface-card--inset rj-row-between"
                  >
                    <div className="rj-row">
                      <strong>{item.skill}</strong>
                      <span
                        className={
                          item.required ? 'rj-badge rj-badge-brand' : 'rj-badge rj-badge-neutral'
                        }
                      >
                        {item.required ? 'Bắt buộc' : 'Ưu tiên'}
                      </span>
                    </div>
                    <span className="rj-badge rj-badge-success rj-tabular-nums">
                      <Icon name="check-circle" size={13} />
                      {item.candidateScore}/{item.minScore} điểm
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rj-stack-sm">
            <p className="rj-fact-label" style={{ margin: 0 }}>
              Kỹ năng còn thiếu ({missingSkills.length})
            </p>
            {missingSkills.length === 0 ? (
              <p className="rj-cmd-sub">Đã đáp ứng toàn bộ kỹ năng yêu cầu của JD.</p>
            ) : (
              <ul className="rj-list-reset rj-stack-xs">
                {missingSkills.map((item) => {
                  const deficit =
                    typeof item.gap === 'number'
                      ? item.gap
                      : Math.max(0, item.minScore - item.candidateScore);
                  return (
                    <li
                      key={`${item.skillCode ?? item.skill}-${item.required ? 'req' : 'opt'}`}
                      className="rj-surface-card--inset rj-row-between"
                    >
                      <div className="rj-row">
                        <strong>{item.skill}</strong>
                        <span
                          className={
                            item.required ? 'rj-badge rj-badge-brand' : 'rj-badge rj-badge-neutral'
                          }
                        >
                          {item.required ? 'Bắt buộc' : 'Ưu tiên'}
                        </span>
                      </div>
                      <span className="rj-badge rj-badge-error rj-tabular-nums">
                        <Icon name="alert-circle" size={13} />
                        Thiếu {deficit} điểm ({item.candidateScore}/{item.minScore})
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
