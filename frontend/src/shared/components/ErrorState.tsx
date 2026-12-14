import React from 'react';
import { Icon } from './Icon';

export interface ErrorStateProps {
  readonly message: string;
  readonly title?: string;
  readonly headingLevel?: 1 | 2 | 3 | 4 | 'none';
  readonly onRetry?: () => void;
  readonly retryLabel?: string;
  readonly className?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  message,
  title,
  headingLevel = 2,
  onRetry,
  retryLabel = 'Thử lại',
  className,
}) => {
  const HeadingTag =
    headingLevel === 'none' ? 'p' : (`h${headingLevel}` as 'h1' | 'h2' | 'h3' | 'h4');

  return (
    <div className={['rj-error-state', className].filter(Boolean).join(' ')} role="alert">
      <div className="rj-error-state-body">
        <Icon name="alert-circle" size={20} className="rj-error-state-icon" />
        <div className="rj-error-state-content">
          {title && <HeadingTag className="rj-error-state-title">{title}</HeadingTag>}
          <p className="rj-error-state-message">
            <span className="rj-error-state-prefix">Lỗi:</span> {message}
          </p>
        </div>
      </div>
      {onRetry && (
        <div className="rj-error-state-actions">
          <button type="button" className="rj-btn rj-btn-secondary rj-btn-sm" onClick={onRetry}>
            <Icon name="refresh" size={16} />
            <span>{retryLabel}</span>
          </button>
        </div>
      )}
    </div>
  );
};
