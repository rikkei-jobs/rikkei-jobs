import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { handleDialogTabTrap } from '../../../shared/utils/dialogFocusUtils';

export interface ModerationDialogProps {
  readonly title: string;
  readonly subtitle: string;
  readonly confirmLabel: string;
  /** When set, a reason is mandatory and passed to onConfirm. */
  readonly reasonLabel?: string;
  readonly onConfirm: (reason: string) => Promise<void>;
  readonly onClose: () => void;
}

export const ModerationDialog: React.FC<ModerationDialogProps> = ({
  title,
  subtitle,
  confirmLabel,
  reasonLabel,
  onConfirm,
  onClose,
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  useScrollLock(true);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    (textareaRef.current ?? dialogRef.current)?.focus();
    return () => {
      if (opener?.isConnected) {
        opener.focus();
      }
    };
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) {
      return;
    }
    if (reasonLabel && !reason.trim()) {
      setError('Vui lòng nhập lý do.');
      textareaRef.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onConfirm(reason.trim());
    } catch (cause: unknown) {
      setBusy(false);
      setError(
        cause instanceof ApiError && cause.message
          ? cause.message
          : 'Không thể thực hiện thao tác.',
      );
    }
  };

  return createPortal(
    <div
      className="rj-dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="rj-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="moderation-dialog-title"
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !busy) {
            event.preventDefault();
            onClose();
            return;
          }
          handleDialogTabTrap(event, dialogRef.current);
        }}
      >
        <div className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <h2 id="moderation-dialog-title" className="rj-dialog-title">
              {title}
            </h2>
            <p className="rj-dialog-subtitle">{subtitle}</p>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-btn-sm rj-dialog-close"
            aria-label="Đóng hộp thoại"
            disabled={busy}
            onClick={onClose}
          >
            <Icon name="x" size={16} />
          </button>
        </div>
        <form onSubmit={submit} noValidate>
          <div className="rj-dialog-body rj-stack-sm">
            {error && (
              <div className="rj-alert rj-alert-danger" role="alert">
                <Icon name="alert-circle" size={16} />
                <span>Lỗi: {error}</span>
              </div>
            )}
            {reasonLabel && (
              <div className="rj-form-group">
                <label htmlFor="moderation-reason" className="rj-label">
                  {reasonLabel} <span aria-hidden="true">*</span>
                </label>
                <textarea
                  ref={textareaRef}
                  id="moderation-reason"
                  className="rj-input"
                  rows={4}
                  maxLength={500}
                  value={reason}
                  disabled={busy}
                  aria-invalid={Boolean(error) && !reason.trim()}
                  onChange={(event) => setReason(event.target.value)}
                />
              </div>
            )}
          </div>
          <div className="rj-dialog-actions">
            <button
              type="button"
              className="rj-btn rj-btn-secondary"
              disabled={busy}
              onClick={onClose}
            >
              Hủy
            </button>
            <button type="submit" className="rj-btn rj-btn-primary" disabled={busy}>
              {busy ? 'Đang xử lý...' : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};
