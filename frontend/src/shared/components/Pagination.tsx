import React from 'react';
import { Icon } from './Icon';

export interface PaginationProps {
  readonly currentPage: number;
  readonly totalPages: number;
  readonly onPageChange: (page: number) => void;
  readonly totalItems?: number;
  readonly disabled?: boolean;
  readonly ariaLabel?: string;
  readonly className?: string;
}

function buildPageTokens(currentPage: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = new Set<number>([1, totalPages, currentPage, currentPage - 1, currentPage + 1]);
  const sorted = Array.from(pages)
    .filter((p) => p >= 1 && p <= totalPages)
    .sort((a, b) => a - b);

  const tokens: Array<number | 'ellipsis'> = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const page = sorted[i];
    if (i > 0 && page - sorted[i - 1] > 1) {
      tokens.push('ellipsis');
    }
    tokens.push(page);
  }
  return tokens;
}

export const Pagination: React.FC<PaginationProps> = ({
  currentPage,
  totalPages,
  onPageChange,
  totalItems,
  disabled = false,
  ariaLabel = 'Phân trang',
  className,
}) => {
  if (totalPages <= 1) {
    return null;
  }

  const safeCurrent = Math.max(1, Math.min(totalPages, currentPage));
  const tokens = buildPageTokens(safeCurrent, totalPages);
  const summaryText =
    typeof totalItems === 'number' && Number.isFinite(totalItems)
      ? `Trang ${safeCurrent} / ${totalPages} (${totalItems} mục)`
      : `Trang ${safeCurrent} / ${totalPages}`;

  return (
    <nav className={['rj-pagination', className].filter(Boolean).join(' ')} aria-label={ariaLabel}>
      <span className="rj-pagination-summary rj-tabular-nums">{summaryText}</span>
      <div className="rj-pagination-controls">
        <button
          type="button"
          className="rj-btn rj-btn-secondary rj-btn-sm"
          onClick={() => onPageChange(safeCurrent - 1)}
          disabled={disabled || safeCurrent <= 1}
        >
          <Icon name="chevron-left" size={16} />
          <span>Trang trước</span>
        </button>

        <div className="rj-pagination-pages">
          {tokens.map((token, idx) =>
            token === 'ellipsis' ? (
              <span key={`ellipsis-${idx}`} className="rj-pagination-ellipsis" aria-hidden="true">
                ...
              </span>
            ) : (
              <button
                key={token}
                type="button"
                className="rj-pagination-page-btn rj-tabular-nums"
                aria-label={`Trang ${token}`}
                aria-current={token === safeCurrent ? 'page' : undefined}
                disabled={disabled}
                onClick={() => onPageChange(token)}
              >
                {token}
              </button>
            ),
          )}
        </div>

        <button
          type="button"
          className="rj-btn rj-btn-secondary rj-btn-sm"
          onClick={() => onPageChange(safeCurrent + 1)}
          disabled={disabled || safeCurrent >= totalPages}
        >
          <span>Trang sau</span>
          <Icon name="chevron-right" size={16} />
        </button>
      </div>
    </nav>
  );
};
