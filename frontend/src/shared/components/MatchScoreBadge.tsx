import React from 'react';
import { Icon } from './Icon';

export interface MatchScoreBadgeProps {
  readonly score: number | null | undefined;
  readonly label?: string;
  readonly showIcon?: boolean;
  readonly className?: string;
}

function getScoreTier(score: number): {
  readonly modifier: 'high' | 'medium' | 'low';
  readonly defaultLabel: string;
} {
  if (score >= 80) {
    return { modifier: 'high', defaultLabel: 'Phù hợp cao' };
  }
  if (score >= 60) {
    return { modifier: 'medium', defaultLabel: 'Khá phù hợp' };
  }
  return { modifier: 'low', defaultLabel: 'Cần bổ sung' };
}

export const MatchScoreBadge: React.FC<MatchScoreBadgeProps> = ({
  score,
  label,
  showIcon = true,
  className,
}) => {
  if (typeof score !== 'number' || !Number.isFinite(score)) {
    return (
      <span
        className={['rj-match-badge rj-match-badge--empty', className].filter(Boolean).join(' ')}
      >
        {showIcon && <Icon name="award" size={16} />}
        <span>Chưa có điểm</span>
      </span>
    );
  }

  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const tier = getScoreTier(clamped);
  const resolvedLabel = label ?? tier.defaultLabel;

  return (
    <span
      className={[
        'rj-match-badge',
        `rj-match-badge--${tier.modifier}`,
        'rj-tabular-nums',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {showIcon && <Icon name="award" size={16} />}
      <span>
        {clamped}% · {resolvedLabel}
      </span>
    </span>
  );
};
