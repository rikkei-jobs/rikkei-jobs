import React from 'react';
import { Icon, type IconName } from './Icon';

export interface EmptyStateProps {
  readonly title: string;
  readonly headingLevel?: 1 | 2 | 3 | 4 | 'none';
  readonly description?: string;
  readonly icon?: IconName;
  readonly action?: React.ReactNode;
  readonly compact?: boolean;
  readonly className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  headingLevel = 2,
  description,
  icon = 'briefcase',
  action,
  compact = false,
  className,
}) => {
  const classes = ['rj-empty-state', compact ? '' : 'rj-empty-state--centered', className ?? '']
    .filter(Boolean)
    .join(' ');
  const HeadingTag =
    headingLevel === 'none' ? 'p' : (`h${headingLevel}` as 'h1' | 'h2' | 'h3' | 'h4');

  return (
    <div className={classes} role="status">
      <span className="rj-empty-state-icon" aria-hidden="true">
        <Icon name={icon} size={compact ? 20 : 24} />
      </span>
      <HeadingTag className="rj-empty-state-title">{title}</HeadingTag>
      {description && <p className="rj-empty-state-desc">{description}</p>}
      {action && <div>{action}</div>}
    </div>
  );
};
