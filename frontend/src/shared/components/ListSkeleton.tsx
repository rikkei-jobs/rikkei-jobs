import React from 'react';

export interface ListSkeletonProps {
  readonly variant?: 'card' | 'table-row';
  readonly count?: number;
  readonly columns?: number;
  readonly label?: string;
  readonly className?: string;
}

export const ListSkeleton: React.FC<ListSkeletonProps> = ({
  variant = 'card',
  count,
  columns = 4,
  label = 'Đang tải danh sách...',
  className,
}) => {
  const itemCount = Math.max(1, count ?? (variant === 'table-row' ? 5 : 3));
  const colCount = Math.max(1, columns);

  if (variant === 'table-row') {
    return (
      <div
        className={['rj-list-skeleton-table', className].filter(Boolean).join(' ')}
        role="status"
        aria-busy="true"
        aria-label={label}
        style={{ '--rj-skeleton-cols': String(colCount) } as React.CSSProperties}
      >
        <span className="rj-sr-only">{label}</span>
        {Array.from({ length: itemCount }, (_, rowIdx) => (
          <div key={rowIdx} className="rj-list-skeleton-row" aria-hidden="true">
            {Array.from({ length: colCount }, (__, colIdx) => (
              <div key={colIdx} className="rj-skeleton rj-list-skeleton-line" />
            ))}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      className={['rj-list-skeleton', className].filter(Boolean).join(' ')}
      role="status"
      aria-busy="true"
      aria-label={label}
    >
      <span className="rj-sr-only">{label}</span>
      {Array.from({ length: itemCount }, (_, idx) => (
        <div key={idx} className="rj-list-skeleton-card" aria-hidden="true">
          <div className="rj-skeleton rj-list-skeleton-avatar" />
          <div className="rj-list-skeleton-body">
            <div className="rj-skeleton rj-list-skeleton-line rj-list-skeleton-line--title" />
            <div className="rj-skeleton rj-list-skeleton-line rj-list-skeleton-line--meta" />
          </div>
        </div>
      ))}
    </div>
  );
};
