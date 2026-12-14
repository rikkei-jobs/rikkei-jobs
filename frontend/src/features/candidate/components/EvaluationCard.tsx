import React from 'react';
import type { CandidateEvaluation } from '../types';
import { EvaluationScoreItem } from './EvaluationScoreItem';
import { UserAvatar } from '../../../shared/components/Avatar';
import { Icon } from '../../../shared/components/Icon';

export interface EvaluationCardProps {
  readonly evaluation: CandidateEvaluation;
  readonly expanded: boolean;
  readonly onToggle: (evaluationId: number) => void;
  /** Parent section heading level (1 for standalone page, 2 when embedded); keeps h1->h2->h3->h4 or h2->h3->h4->h5 sequential. */
  readonly baseHeadingLevel?: 1 | 2;
}

const formatDate = (dateString: string): string => {
  const date = new Date(dateString);

  if (Number.isNaN(date.getTime())) {
    return dateString;
  }

  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const getContextLabel = (context: string): string => {
  switch (context) {
    case 'INTERVIEW':
      return 'Phỏng vấn';
    case 'INTERNSHIP':
      return 'Thực tập';
    default:
      return context;
  }
};

export const EvaluationCard: React.FC<EvaluationCardProps> = ({
  evaluation,
  expanded,
  onToggle,
  baseHeadingLevel = 2,
}) => {
  const isInterview = evaluation.context === 'INTERVIEW';
  const detailsId = `evaluation-details-${evaluation.id}`;
  const CardHeadingTag = baseHeadingLevel === 1 ? 'h2' : 'h3';
  const SubHeadingTag = baseHeadingLevel === 1 ? 'h3' : 'h4';
  const scoreHeadingLevel = baseHeadingLevel === 1 ? 4 : 5;

  return (
    <article
      className="rj-surface-card rj-surface-card--interactive rj-stack-sm"
      aria-labelledby={`eval-title-${evaluation.id}`}
    >
      <div className="rj-row-between rj-items-start">
        <div className="rj-row-start rj-flex-1">
          <UserAvatar name={evaluation.mentor.name} size="md" />
          <div className="rj-min-w-0 rj-flex-1">
            <CardHeadingTag id={`eval-title-${evaluation.id}`} className="rj-role-card-title">
              Đánh giá từ {evaluation.mentor.name}
            </CardHeadingTag>

            <div className="rj-stack-xs ce-meta">
              <span className="ce-meta-item" title="Mentor đánh giá">
                <Icon name="user-check" size={16} />
                <span>
                  Mentor: <strong>{evaluation.mentor.name}</strong>
                  {evaluation.mentor.email && ` (${evaluation.mentor.email})`}
                </span>
              </span>

              <span className="ce-meta-item" title="Thời gian gửi phiếu">
                <Icon name="calendar" size={16} />
                <span className="rj-tabular-nums">
                  Ngày gửi: <strong>{formatDate(evaluation.submittedAt)}</strong>
                </span>
              </span>
            </div>
          </div>
        </div>

        <span className={`rj-badge ${isInterview ? 'rj-badge-brand' : 'rj-badge-info'}`}>
          <Icon name={isInterview ? 'badge-check' : 'briefcase'} size={14} />
          <span>{getContextLabel(evaluation.context)}</span>
        </span>
      </div>

      <div className="rj-row-between rj-divider-top">
        <span className="ce-score-count rj-tabular-nums">
          {evaluation.scores.length} tiêu chí đánh giá
        </span>
        <button
          type="button"
          className="rj-btn rj-btn-quiet rj-btn-sm"
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={() => onToggle(evaluation.id)}
        >
          <span>{expanded ? 'Ẩn chi tiết' : 'Xem chi tiết'}</span>
          <Icon
            name="chevron-down"
            size={18}
            className={`rj-chevron ${expanded ? 'is-open' : ''}`}
          />
        </button>
      </div>

      {expanded && (
        <div className="rj-divider-top rj-stack-sm ce-details" id={detailsId}>
          <SubHeadingTag className="rj-role-card-title">Kết quả theo từng tiêu chí</SubHeadingTag>

          {evaluation.scores.length > 0 ? (
            <div role="list">
              {evaluation.scores.map((score) => (
                <EvaluationScoreItem
                  key={score.criterionId}
                  score={score}
                  headingLevel={scoreHeadingLevel}
                />
              ))}
            </div>
          ) : (
            <p className="rj-role-card-desc">Phiếu đánh giá chưa có điểm chi tiết.</p>
          )}

          {evaluation.overallComment && (
            <div className="rj-surface-card--inset rj-accent-left rj-stack-xs ce-overall">
              <SubHeadingTag className="rj-role-card-title">Nhận xét tổng quan</SubHeadingTag>
              <p className="rj-role-card-desc">{evaluation.overallComment}</p>
            </div>
          )}
        </div>
      )}
    </article>
  );
};

export default EvaluationCard;
