import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../../../../shared/components/Icon';
import { useScrollLock } from '../../../../shared/hooks/useScrollLock';
import {
  getFocusableElements,
  handleDialogTabTrap,
} from '../../../../shared/utils/dialogFocusUtils';
import { acceptAiDraft, createAiDraft, discardAiDraft, fetchAiDrafts, mapCvError } from '../../api/cvApi';
import type { AiDraft, AiDraftSectionName, AiDraftWarning } from '../../api/cvTypes';

export interface AiDraftDialogProps {
  readonly cvId: number;
  readonly section: AiDraftSectionName;
  readonly projectId: number | null;
  readonly projectName: string | null;
  readonly currentText: string | null;
  readonly triggerElement: HTMLElement | null;
  readonly onClose: () => void;
  readonly onAccepted: (draft: AiDraft) => void;
}

const SECTION_LABELS: Record<AiDraftSectionName, string> = {
  SUMMARY: 'Giới thiệu',
  PROJECT: 'Mô tả dự án',
};

const STATUS_LABELS: Record<AiDraft['status'], string> = {
  DRAFT: 'Chờ chọn',
  ACCEPTED: 'Đã dùng',
  DISCARDED: 'Đã bỏ',
};

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Marks each warned value (skill or number) inside the proposed text with a yellow highlight. */
const renderHighlighted = (text: string, warnings: readonly AiDraftWarning[]): React.ReactNode => {
  const values = [...new Set(warnings.map((warning) => warning.value).filter(Boolean))];
  if (values.length === 0) {
    return text;
  }
  const pattern = new RegExp(`(${values.map(escapeRegExp).join('|')})`, 'gi');
  const lowered = new Set(values.map((value) => value.toLowerCase()));
  const parts = text.split(pattern);
  return parts.map((part, index) =>
    index % 2 === 1 && lowered.has(part.toLowerCase()) ? (
      <mark key={`${part}-${index}`} className="hs04-ai-warn">
        {part}
      </mark>
    ) : (
      part
    ),
  );
};

const warningDetail = (warning: AiDraftWarning): string =>
  warning.kind === 'NUMERIC_CLAIM'
    ? 'Con số này không có trong hồ sơ của bạn'
    : 'Kỹ năng hoặc công nghệ này không có trong hồ sơ của bạn';

const AiDraftDialogContent: React.FC<AiDraftDialogProps> = ({
  cvId,
  section,
  projectId,
  projectName,
  currentText,
  triggerElement,
  onClose,
  onAccepted,
}) => {
  const titleId = useId();
  const descId = useId();
  const [draft, setDraft] = useState<AiDraft | null>(null);
  const [history, setHistory] = useState<readonly AiDraft[]>([]);
  // The dialog opens ready to generate; loading starts true so the mount effect never has to
  // call setState synchronously.
  const [loading, setLoading] = useState(true);
  const [resolving, setResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const alertRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const busyRef = useRef(false);
  // Guards accept/discard against a double click without depending on effect-flushed state.
  const resolveRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const [errorSeq, setErrorSeq] = useState(0);

  useScrollLock(true);

  useEffect(() => {
    busyRef.current = loading || resolving;
  }, [loading, resolving]);

  const loadHistory = useCallback(async () => {
    try {
      const page = await fetchAiDrafts(cvId, 1, 5);
      if (mountedRef.current) {
        setHistory(page.items);
      }
    } catch {
      // History is secondary; a failure must not block the compare dialog.
    }
  }, [cvId]);

  const generate = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const created = await createAiDraft(
        cvId,
        { section, projectId },
        controller.signal,
      );
      if (!controller.signal.aborted && mountedRef.current) {
        setDraft(created);
        void loadHistory();
      }
    } catch (err: unknown) {
      if (!controller.signal.aborted && mountedRef.current) {
        setError(mapCvError(err) || 'AI chưa viết được bản nháp. Vui lòng thử lại.');
        setErrorSeq((seq) => seq + 1);
      }
    } finally {
      if (!controller.signal.aborted && mountedRef.current) {
        setLoading(false);
      }
    }
  }, [cvId, section, projectId, loadHistory]);

  useLayoutEffect(() => {
    mountedRef.current = true;
    previousFocusRef.current =
      triggerElement ?? (document.activeElement as HTMLElement | null);
    const focusable = getFocusableElements(dialogRef.current);
    if (focusable.length > 0) {
      focusable[0].focus();
    }
    // The first draft is requested here (an external system); state is only touched after the
    // await resolves.
    const controller = new AbortController();
    abortRef.current = controller;
    const run = async () => {
      try {
        const created = await createAiDraft(
          cvId,
          { section, projectId },
          controller.signal,
        );
        if (!controller.signal.aborted && mountedRef.current) {
          setDraft(created);
          void loadHistory();
        }
      } catch (err: unknown) {
        if (!controller.signal.aborted && mountedRef.current) {
          setError(mapCvError(err) || 'AI chưa viết được bản nháp. Vui lòng thử lại.');
          setErrorSeq((seq) => seq + 1);
        }
      } finally {
        if (!controller.signal.aborted && mountedRef.current) {
          setLoading(false);
        }
      }
    };
    void run();
    return () => {
      mountedRef.current = false;
      controller.abort();
      const trigger = previousFocusRef.current;
      if (
        trigger &&
        document.contains(trigger) &&
        !('disabled' in trigger && Boolean((trigger as HTMLButtonElement).disabled))
      ) {
        trigger.focus();
      }
    };
  }, [triggerElement, cvId, section, projectId, loadHistory]);

  useLayoutEffect(() => {
    if (errorSeq === 0 || error === null) {
      return;
    }
    if (alertRef.current) {
      alertRef.current.focus();
      return;
    }
    const focusable = getFocusableElements(dialogRef.current);
    if (focusable.length > 0) {
      focusable[0].focus();
    }
  }, [errorSeq, error]);

  const requestClose = useCallback(() => {
    if (!busyRef.current) {
      onClose();
    }
  }, [onClose]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        if (!busyRef.current) {
          event.preventDefault();
          requestClose();
        }
        return;
      }
      handleDialogTabTrap(event, dialogRef.current);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [requestClose]);

  const handleAccept = async () => {
    if (!draft || resolveRef.current) {
      return;
    }
    resolveRef.current = true;
    setResolving(true);
    setError(null);
    try {
      const accepted = await acceptAiDraft(draft.id);
      onAccepted(accepted);
    } catch (err: unknown) {
      if (mountedRef.current) {
        setError(mapCvError(err) || 'Không dùng được bản nháp. Vui lòng thử lại.');
        setErrorSeq((seq) => seq + 1);
      }
    } finally {
      resolveRef.current = false;
      if (mountedRef.current) {
        setResolving(false);
      }
    }
  };

  const handleDiscard = async () => {
    if (!draft || resolveRef.current) {
      return;
    }
    resolveRef.current = true;
    setResolving(true);
    setError(null);
    try {
      await discardAiDraft(draft.id);
      if (mountedRef.current) {
        onClose();
      }
    } catch (err: unknown) {
      if (mountedRef.current) {
        setError(mapCvError(err) || 'Không bỏ được bản nháp. Vui lòng thử lại.');
        setErrorSeq((seq) => seq + 1);
        setResolving(false);
      }
    } finally {
      resolveRef.current = false;
    }
  };

  const busy = loading || resolving;
  const warnings = draft?.warnings ?? [];
  const disabled = busy || !draft;

  const dialogTree = (
    <div
      className="hs04-ai-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) {
          requestClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="hs04-ai-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
      >
        <header className="hs04-ai-head">
          <div>
            <h2 id={titleId} className="hs04-ai-title">
              AI viết giúp mục {SECTION_LABELS[section]}
            </h2>
            <p id={descId} className="hs04-ai-subtitle">
              {projectName ? `Dự án: ${projectName} · ` : ''}AI chỉ dùng dữ liệu có trong hồ sơ của
              bạn. So sánh rồi chọn bản phù hợp.
            </p>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-ghost hs04-ai-close"
            onClick={requestClose}
            disabled={resolving}
            aria-label="Đóng hộp thoại AI"
          >
            <Icon name="x" size={20} />
          </button>
        </header>

        {error ? (
          <div
            ref={alertRef}
            className="rj-alert rj-alert-danger"
            role="alert"
            tabIndex={-1}
            aria-live="assertive"
          >
            <Icon name="alert-circle" size={18} />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="hs04-ai-compare">
          <section className="hs04-ai-col" aria-label="Nội dung hiện tại">
            <h3 className="hs04-ai-col-title">Hiện tại</h3>
            <p className="hs04-ai-text">
              {currentText && currentText.trim() ? currentText : 'Mục này đang trống trong hồ sơ.'}
            </p>
          </section>
          <section className="hs04-ai-col hs04-ai-col-proposal" aria-label="AI đề xuất">
            <h3 className="hs04-ai-col-title">AI đề xuất</h3>
            {loading ? (
              <p className="hs04-ai-loading" role="status" aria-live="polite">
                <Icon name="spinner" size={18} className="rj-spin" />
                <span>AI đang đọc hồ sơ và viết bản nháp...</span>
              </p>
            ) : draft ? (
              <p className="hs04-ai-text">{renderHighlighted(draft.output, warnings)}</p>
            ) : (
              <p className="hs04-ai-text hs04-ai-text-empty">
                Chưa có bản nháp. Nhấn “Viết lại” để AI thử lại.
              </p>
            )}
            {draft && warnings.length > 0 ? (
              <div className="hs04-ai-warning-list" role="status">
                <p className="hs04-ai-warning-title">
                  <Icon name="alert-circle" size={16} aria-hidden />
                  Chi tiết cần kiểm chứng trước khi dùng
                </p>
                <ul>
                  {warnings.map((warning) => (
                    <li key={`${warning.kind}-${warning.value}`}>
                      <strong>{warning.value}</strong>
                      <span> — {warningDetail(warning)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        </div>

        {history.length > 0 ? (
          <div className="hs04-ai-history" aria-label="Lịch sử bản nháp AI của CV">
            <h3 className="hs04-ai-history-title">Bản nháp AI gần đây</h3>
            <ul>
              {history.map((item) => (
                <li key={item.id}>
                  <span className={`hs04-tag hs04-ai-status-${item.status.toLowerCase()}`}>
                    {STATUS_LABELS[item.status]}
                  </span>
                  <span>
                    {SECTION_LABELS[item.section]} ·{' '}
                    {new Date(item.createdAt).toLocaleDateString('vi-VN')}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <footer className="hs04-ai-actions">
          <button
            type="button"
            className="rj-btn rj-btn-primary"
            onClick={() => void handleAccept()}
            disabled={disabled}
          >
            {resolving ? (
              <Icon name="spinner" size={16} className="rj-spin" aria-hidden />
            ) : (
              <Icon name="check" size={16} aria-hidden />
            )}
            Dùng bản này
          </button>
          <button
            type="button"
            className="rj-btn rj-btn-secondary"
            onClick={() => void handleDiscard()}
            disabled={disabled}
          >
            Bỏ
          </button>
          <button
            type="button"
            className="rj-btn rj-btn-ghost"
            onClick={() => {
              setLoading(true);
              setError(null);
              void generate();
            }}
            disabled={busy}
          >
            <Icon name="refresh" size={16} aria-hidden />
            Viết lại
          </button>
        </footer>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return null;
  }
  return createPortal(dialogTree, document.body);
};

export const AiDraftDialog: React.FC<AiDraftDialogProps> = (props) => (
  <AiDraftDialogContent {...props} />
);

export default AiDraftDialog;
