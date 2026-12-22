import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { handleDialogTabTrap, restoreDialogFocus } from '../../../shared/utils/dialogFocusUtils';
import { createDataReport } from '../api/dataReports';
import type { SkillEvidence } from '../api/skillProfile';
import { SOURCE_LABELS } from '../skillLabels';

interface DataReportDialogProps {
  readonly evidence: SkillEvidence;
  readonly onClose: () => void;
  readonly onSubmitted?: () => void;
}

/**
 * NT-12: candidate reports wrong data in one evidence. Submits to POST /me/data-reports; the
 * ADMIN resolution becomes visible later in "Báo cáo của tôi" on the skills page.
 */
export const DataReportDialog: React.FC<DataReportDialogProps> = ({
  evidence,
  onClose,
  onSubmitted,
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useScrollLock(true);

  useEffect(() => {
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    textareaRef.current?.focus();
    return () => {
      restoreDialogFocus(trigger);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape' && !submitting) {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'Tab') {
        handleDialogTabTrap(event, dialogRef.current);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitting]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (evidence.id == null || content.trim().length === 0 || submitting) {
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await createDataReport({ evidenceId: evidence.id, content: content.trim() });
      setDone(true);
      onSubmitted?.();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof ApiError && error.message.trim().length > 0
          ? error.message
          : 'Không thể gửi báo cáo. Hãy thử lại sau.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="rj-dialog-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="rj-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <h2 id={titleId} className="rj-dialog-title">
              Báo dữ liệu sai
            </h2>
            <p className="rj-dialog-subtitle">
              {SOURCE_LABELS[evidence.source]} · {evidence.title}
            </p>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-btn-sm rj-dialog-close"
            aria-label="Đóng hộp thoại"
            disabled={submitting}
            onClick={onClose}
          >
            <Icon name="x" size={16} />
          </button>
        </div>
        {done ? (
          <>
            <div className="rj-dialog-body rj-stack-sm">
              <div className="rj-alert rj-alert-success" role="status">
                <Icon name="check-circle" size={16} />
                <span>
                  Đã gửi báo cáo. Quản trị viên sẽ xem xét và xử lý; kết quả sẽ hiện ở mục "Báo cáo
                  của tôi".
                </span>
              </div>
            </div>
            <div className="rj-dialog-actions">
              <button type="button" className="rj-btn rj-btn-primary" onClick={onClose}>
                Đóng
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={(event) => void handleSubmit(event)}>
            <div className="rj-dialog-body rj-stack-sm">
              {errorMessage && (
                <div className="rj-alert rj-alert-danger" role="alert">
                  <Icon name="alert-circle" size={16} />
                  <span>Lỗi: {errorMessage}</span>
                </div>
              )}
              <div className="rj-form-group">
                <label htmlFor={`${titleId}-content`} className="rj-label">
                  Nội dung báo sai
                </label>
                <textarea
                  id={`${titleId}-content`}
                  ref={textareaRef}
                  className="rj-input"
                  rows={4}
                  maxLength={2000}
                  value={content}
                  placeholder="Ví dụ: điểm nhập sai, đúng phải là 85"
                  onChange={(event) => setContent(event.target.value)}
                  required
                />
              </div>
            </div>
            <div className="rj-dialog-actions">
              <button
                type="button"
                className="rj-btn rj-btn-secondary"
                disabled={submitting}
                onClick={onClose}
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rj-btn rj-btn-primary"
                disabled={submitting || content.trim().length === 0}
              >
                <Icon name="send" size={16} />
                <span>{submitting ? 'Đang gửi...' : 'Gửi báo cáo'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body,
  );
};
