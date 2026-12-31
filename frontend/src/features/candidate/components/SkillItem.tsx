import React, { useId, useState } from 'react';
import { Icon } from '../../../shared/components/Icon';
import type { SkillEvidence, SkillProfileItem } from '../api/skillProfile';
import { LEVEL_LABELS, SOURCE_LABELS, formatDate, formatScore } from '../skillLabels';

interface SkillItemProps {
  readonly item: SkillProfileItem;
  /** Heading level for the evidence subheading; defaults to 4 when parent section is h3. */
  readonly headingLevel?: 3 | 4;
  /** NT-12: when provided (own profile), each evidence gets a "Báo dữ liệu sai" action. */
  readonly onReportEvidence?: (evidence: SkillEvidence) => void;
}

export const SkillItem: React.FC<SkillItemProps> = ({
  item,
  headingLevel = 4,
  onReportEvidence,
}) => {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const EvidenceHeadingTag = headingLevel === 3 ? 'h3' : 'h4';
  const { skill, verifiedScore, selfScore, level, evidences } = item;
  const sourceContributions = item.sourceContributions ?? [];
  const isVerified = verifiedScore !== null;
  const shownScore = isVerified ? verifiedScore : selfScore;

  return (
    <li className="sp-skill" data-testid={`skill-${skill.code}`}>
      <button
        type="button"
        className="sp-skill-head"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="sp-skill-name">
          <span className="sp-skill-title">{skill.name}</span>
          <span className="sp-skill-code">{skill.code}</span>
        </span>

        <span className="sp-skill-meter">
          <span
            className={isVerified ? 'sp-meter' : 'sp-meter sp-meter-self'}
            role="meter"
            aria-label={`${skill.name}: ${shownScore === null ? 'chưa có' : formatScore(shownScore)} trên 100`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={shownScore ?? 0}
          >
            <span className="sp-meter-fill" style={{ width: `${shownScore ?? 0}%` }} />
          </span>
          <span className="sp-skill-score">
            {isVerified ? (
              <>
                <strong>{formatScore(verifiedScore)}</strong>
                <span className="sp-level">{level ? LEVEL_LABELS[level] : ''}</span>
              </>
            ) : (
              <span className="sp-no-score">Chưa có chỉ số xác thực</span>
            )}
          </span>
        </span>

        <span className="sp-skill-tags">
          {isVerified ? (
            <span className="rj-badge rj-badge-success">
              <Icon name="shield-check" size={16} />
              Đã xác thực
            </span>
          ) : (
            <span className="rj-badge rj-badge-warning">
              <Icon name="pencil" size={16} />
              Tự khai
            </span>
          )}
          {item.manuallyAdjusted && <span className="rj-badge rj-badge-info">Chỉnh tay</span>}
          {selfScore !== null && (
            <span className="sp-self-note">Tự đánh giá {formatScore(selfScore)}</span>
          )}
        </span>

        <span className={`sp-chevron rj-chevron${open ? ' is-open' : ''}`}>
          <Icon name="chevron-down" size={20} />
        </span>
      </button>

      <div id={panelId} className="sp-evidences" hidden={!open}>
        {sourceContributions.length > 0 && (
          <div
            className="rj-surface-card--inset rj-stack-xs"
            style={{ marginBottom: 'var(--rj-primitive-space-3)' }}
            aria-label={`Đóng góp theo nguồn của ${skill.name}`}
          >
            <EvidenceHeadingTag className="sp-evidences-title rj-mb-0">
              Đóng góp theo nguồn
            </EvidenceHeadingTag>
            <ul className="rj-list-reset rj-stack-xs">
              {sourceContributions.map((source, index) => (
                <li
                  key={source.source}
                  className={`rj-row-between${index > 0 ? ' rj-divider-top' : ''}`}
                >
                  <span className="sp-evidence-source" style={{ flex: '1 1 8rem' }}>
                    {SOURCE_LABELS[source.source] ?? source.source}
                  </span>
                  <span
                    className="rj-row rj-mono"
                    style={{ flex: '1 1 12rem', justifyContent: 'flex-end' }}
                  >
                    <span>Điểm {formatScore(source.score)}</span>
                    <span>Trọng số {formatScore(source.weight)}%</span>
                    <strong>+{formatScore(source.contribution)}</strong>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {item.manuallyAdjusted && (
          <div className="rj-row" style={{ marginBottom: 'var(--rj-primitive-space-3)' }}>
            <span className="rj-badge rj-badge-info">
              <Icon name="sliders" size={14} />
              Đã chỉnh tay
            </span>
            <span className="rj-role-card-desc">
              Điểm đang được điều chỉnh thủ công bởi quản trị viên.
            </span>
          </div>
        )}
        <EvidenceHeadingTag className="sp-evidences-title">
          Bằng chứng ({evidences.length})
        </EvidenceHeadingTag>
        <ul className="rj-list-reset">
          {evidences.map((evidence, index) => (
            <li
              key={
                evidence.id != null
                  ? `ev-${evidence.id}`
                  : `${evidence.source}-${evidence.recordedAt}-${index}`
              }
              className="sp-evidence"
            >
              <span className="sp-evidence-source">{SOURCE_LABELS[evidence.source]}</span>
              <span className="sp-evidence-title">{evidence.title}</span>
              <span className="sp-evidence-score">{formatScore(evidence.score)}</span>
              <span className="sp-evidence-date">
                <Icon name="calendar" size={16} />
                <time dateTime={evidence.recordedAt}>{formatDate(evidence.recordedAt)}</time>
              </span>
              <span
                className={
                  evidence.verified ? 'rj-badge rj-badge-success' : 'rj-badge rj-badge-warning'
                }
              >
                {evidence.verified ? 'Đã xác thực' : 'Tự khai'}
              </span>
              {onReportEvidence && evidence.id != null && (
                <button
                  type="button"
                  className="rj-btn rj-btn-ghost rj-btn-sm"
                  onClick={() => onReportEvidence(evidence)}
                >
                  <Icon name="alert-circle" size={14} />
                  <span>Báo dữ liệu sai</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
};
