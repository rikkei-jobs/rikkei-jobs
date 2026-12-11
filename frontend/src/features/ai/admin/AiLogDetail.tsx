import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../../../shared/components/Icon';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { handleDialogTabTrap } from '../../../shared/utils/dialogFocusUtils';
import type { AiLog } from './types';
import { FEATURE_LABELS, STATUS_LABELS } from './types';

export function AiLogDetail({
  log,
  onClose,
}: {
  readonly log: AiLog;
  readonly onClose: () => void;
}) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useScrollLock(true);

  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      handleDialogTabTrap(event, dialogRef.current);
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      const prev = previousFocusRef.current;
      if (prev && document.contains(prev)) {
        prev.focus();
      }
    };
  }, [onClose]);

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className="rj-dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="rj-dialog ai-log-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
      >
        <header className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <h2 id={titleId} className="rj-dialog-title">
              Chi tiết lượt gọi #{log.id}
            </h2>
            <p id={descId} className="rj-dialog-subtitle">
              {FEATURE_LABELS[log.feature]} · {STATUS_LABELS[log.status]} · Tài khoản #{log.userId}
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="rj-btn rj-btn-secondary rj-dialog-close"
            onClick={onClose}
            aria-label="Đóng chi tiết nhật ký"
          >
            <Icon name="x" size={18} />
          </button>
        </header>

        <div className="rj-dialog-body">
          <p className="rj-role-card-desc rj-tabular-nums">
            {log.provider} / {log.model} · {log.latencyMs} ms · Token vào / ra:{' '}
            {log.tokensIn ?? 'Không có'} / {log.tokensOut ?? 'Không có'}
          </p>
          <div className="rj-stack-xs">
            <h3 className="rj-role-card-title">Prompt đã che dữ liệu</h3>
            <pre className="ai-log-pre">{log.promptMasked || '(Nội dung trống)'}</pre>
          </div>
          <div className="rj-stack-xs">
            <h3 className="rj-role-card-title">Phản hồi</h3>
            <pre className="ai-log-pre">{log.response || '(Không có phản hồi)'}</pre>
          </div>
        </div>

        <div className="rj-dialog-actions">
          <button type="button" className="rj-btn rj-btn-secondary" onClick={onClose}>
            Đóng
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
