
import React, { useState } from 'react';
import type { CandidateBadge } from '../api/skillProfile';
import { formatDate } from '../skillLabels';

interface BadgeStripProps {
  readonly badges: readonly CandidateBadge[];
  readonly headingLevel?: 2 | 3;
}

const describeRule = (rule: CandidateBadge['rule']): string[] => {
  if (!rule || typeof rule !== 'object') {
    return ['Chưa có thông tin điều kiện đạt.'];
  }

  const type = rule.type;

  if (type === 'SKILL_SCORE') {
    const skillCode =
      typeof rule.skillCode === 'string' ? rule.skillCode : 'kỹ năng';

    const minScore =
      typeof rule.minScore === 'number' ? rule.minScore : null;

    const minSources =
      typeof rule.minSources === 'number' ? rule.minSources : null;

    return [
      `Kỹ năng: ${skillCode}`,
      ...(minScore === null
        ? []
        : [`Điểm xác thực tối thiểu: ${minScore}/100`]),
      ...(minSources === null
        ? []
        : [`Số nguồn bằng chứng tối thiểu: ${minSources}`]),
    ];
  }

  if (type === 'INTERNSHIP_FINAL_SCORE') {
    const prefix =
      typeof rule.sourceCodePrefix === 'string'
        ? rule.sourceCodePrefix
        : 'đợt thực tập';

    const minScore =
      typeof rule.minScore === 'number' ? rule.minScore : null;

    return [
      `Có kết quả thực tập thuộc mã: ${prefix}`,
      ...(minScore === null
        ? []
        : [`Điểm cuối kỳ tối thiểu: ${minScore}/10`]),
    ];
  }

  return [`Loại điều kiện: ${String(type ?? 'Chưa xác định')}`];
};

const isCandidateBadgeArray = (
  value: unknown,
): value is readonly CandidateBadge[] => {
  return Array.isArray(value);
};

export const BadgeStrip: React.FC<BadgeStripProps> = ({
  badges,
  headingLevel = 3,
}) => {
  const [selectedBadge, setSelectedBadge] =
    useState<CandidateBadge | null>(null);

  const HeadingTag = headingLevel === 2 ? 'h2' : 'h3';

  // Kiểm tra dữ liệu runtime trước khi render.
  const safeBadges = isCandidateBadgeArray(badges) ? badges : [];

  return (
    <section className="sp-card sp-badges" aria-labelledby="sp-badges-title">
      <HeadingTag id="sp-badges-title" className="sp-card-title">
        Huy hiệu năng lực
      </HeadingTag>

      {safeBadges.length === 0 ? (
        <p className="sp-note">
          Chưa có huy hiệu. Huy hiệu sẽ được cấp khi bạn đạt đủ điều kiện.
        </p>
      ) : (
        <ul className="sp-badge-list">
          {safeBadges.map((badge) => {
            const active = badge.active ?? badge.revokedAt == null;

            return (
              <li key={`${badge.id}-${badge.grantedAt}`}>
                <button
                  type="button"
                  className={
                    active ? 'sp-badge' : 'sp-badge sp-badge-revoked'
                  }
                  onClick={() => setSelectedBadge(badge)}
                  aria-label={`Xem điều kiện huy hiệu ${badge.name}${
                    active ? '' : ', đã thu hồi'
                  }`}
                >
                  <span className="sp-badge-icon" aria-hidden="true">
                    {badge.icon || '★'}
                  </span>

                  <span className="sp-badge-name">{badge.name}</span>

                  {!active && (
                    <span className="sp-badge-state">Đã thu hồi</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selectedBadge && (
        <div className="sp-badge-dialog-backdrop">
          <section
            className="sp-badge-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sp-badge-dialog-title"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setSelectedBadge(null);
              }
            }}
          >
            <button
              type="button"
              className="sp-badge-close"
              onClick={() => setSelectedBadge(null)}
              aria-label="Đóng điều kiện huy hiệu"
            >
              ×
            </button>

            <p className="sp-note">Điều kiện huy hiệu</p>

            <h3
              id="sp-badge-dialog-title"
              className="sp-badge-dialog-title"
            >
              {selectedBadge.name}
            </h3>

            <ul className="sp-badge-rule-list">
              {describeRule(selectedBadge.rule).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>

            <p className="sp-note">
              Ngày cấp: {formatDate(selectedBadge.grantedAt)}
            </p>

            {selectedBadge.revokedAt && (
              <p className="sp-note">
                Ngày thu hồi: {formatDate(selectedBadge.revokedAt)}
              </p>
            )}

            <button
              type="button"
              className="sp-btn sp-btn-quiet"
              onClick={() => setSelectedBadge(null)}
            >
              Đóng
            </button>
          </section>
        </div>
      )}
    </section>
  );
};
