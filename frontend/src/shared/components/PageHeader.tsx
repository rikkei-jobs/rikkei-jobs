import React from 'react';

export interface PageHeaderProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly kicker?: string;
  readonly breadcrumb?: React.ReactNode;
  readonly actions?: React.ReactNode;
  readonly headingLevel?: 1 | 2;
  readonly className?: string;
  readonly titleTestId?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  kicker,
  breadcrumb,
  actions,
  headingLevel = 1,
  className,
  titleTestId,
}) => {
  const HeadingTag = headingLevel === 2 ? 'h2' : 'h1';

  return (
    <header
      className={['rj-page-header', 'rj-page-header-shell', className].filter(Boolean).join(' ')}
    >
      {breadcrumb && <div className="rj-page-header-breadcrumb">{breadcrumb}</div>}
      <div className="rj-page-header-row">
        <div className="rj-page-header-main">
          {kicker && <p className="rj-page-header-kicker">{kicker}</p>}
          <HeadingTag className="rj-page-title" data-testid={titleTestId}>
            {title}
          </HeadingTag>
          {subtitle && <p className="rj-page-subtitle">{subtitle}</p>}
        </div>
        {actions && <div className="rj-page-header-actions">{actions}</div>}
      </div>
    </header>
  );
};
