import React from 'react';

export interface SectionTitleProps {
  readonly title: string;
  readonly count?: number | string;
  readonly subtitle?: string;
  readonly actions?: React.ReactNode;
  readonly headingLevel?: 2 | 3 | 4;
  readonly id?: string;
  readonly className?: string;
}

export const SectionTitle: React.FC<SectionTitleProps> = ({
  title,
  count,
  subtitle,
  actions,
  headingLevel = 2,
  id,
  className,
}) => {
  const HeadingTag = headingLevel === 3 ? 'h3' : headingLevel === 4 ? 'h4' : 'h2';

  return (
    <div className={['rj-section-title', className].filter(Boolean).join(' ')}>
      <div className="rj-section-title-group">
        <div className="rj-section-title-heading-wrap">
          <div className="rj-section-title-heading-row">
            <HeadingTag id={id} className="rj-section-title-heading">
              {title}
            </HeadingTag>
            {count !== undefined && (
              <span className="rj-section-title-count rj-tabular-nums">{count}</span>
            )}
          </div>
          {subtitle && <p className="rj-section-title-subtitle">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="rj-section-title-actions">{actions}</div>}
    </div>
  );
};
