import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../../../../shared/components/Icon';
import { useScrollLock } from '../../../../shared/hooks/useScrollLock';
import { formatDisplayDate } from '../../../../shared/utils/dateFormat';
import {
  getFocusableElements,
  handleDialogTabTrap,
  restoreDialogFocus,
} from '../../../../shared/utils/dialogFocusUtils';
import {
  acceptAiDraft,
  createAiDraft,
  discardAiDraft,
  fetchAiDrafts,
  mapCvError,
} from '../../api/cvApi';
import type {
  AiDraft,
  AiDraftSectionName,
  AiDraftStatusName,
  AiDraftWarning,
} from '../../api/cvTypes';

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

const STATUS_LABELS: Record<AiDraftStatusName, string> = {
  DRAFT: 'Chờ chọn',
  ACCEPTED: 'Đã dùng',
  DISCARDED: 'Đã bỏ',
};

const STATUS_BADGE_CLASS: Record<AiDraftStatusName, string> = {
  DRAFT: 'rj-badge-info',
  ACCEPTED: 'rj-badge-success',
  DISCARDED: 'rj-badge-neutral',
};

const TERM_ALIASES: Readonly<Record<string, readonly string[]>> = {
  kubernetes: ['Kubernetes', 'k8s'],
  k8s: ['Kubernetes', 'k8s'],
  react: ['React', 'ReactJS'],
  reactjs: ['React', 'ReactJS'],
  'node.js': ['Node.js', 'NodeJS'],
  nodejs: ['Node.js', 'NodeJS'],
  'next.js': ['Next.js', 'NextJS'],
  nextjs: ['Next.js', 'NextJS'],
  '.net': ['.NET', 'dotnet'],
  dotnet: ['.NET', 'dotnet'],
  'c#': ['C#', 'csharp'],
  csharp: ['C#', 'csharp'],
  'ci/cd': ['CI/CD', 'CI CD'],
};

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Marks each warned value (skill, alias, or number) inside the proposed text, longest phrases first. */
const renderHighlighted = (text: string, warnings: readonly AiDraftWarning[]): React.ReactNode => {
  const candidates = new Map<string, number>();

  for (const warning of warnings) {
    const raw = warning.value.trim();
    if (!raw) {
      continue;
    }
    if (warning.kind === 'NUMERIC_CLAIM') {
      const numericPattern = escapeRegExp(raw).replace(/\\\.|,/g, '[.,]');
      const pattern = `(?<!\\d)${numericPattern}(?!\\d)`;
      candidates.set(pattern, Math.max(candidates.get(pattern) ?? 0, raw.length));
      continue;
    }
    const terms = TERM_ALIASES[raw.toLowerCase()] ?? [raw];
    for (const term of terms) {
      const escaped = escapeRegExp(term);
      const prefix = /^[\p{L}\p{N}]/u.test(term) ? '(?<![\\p{L}\\p{N}])' : '';
      const suffix = /[\p{L}\p{N}]$/u.test(term) ? '(?![\\p{L}\\p{N}])' : '';
      const pattern = `${prefix}${escaped}${suffix}`;
      candidates.set(pattern, Math.max(candidates.get(pattern) ?? 0, term.length));
    }
  }

  if (candidates.size === 0) {
    return text;
  }

  const orderedPatterns = [...candidates.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([pattern]) => pattern);
  const regex = new RegExp(orderedPatterns.join('|'), 'giu');

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  for (const match of text.matchAll(regex)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      nodes.push(text.slice(lastIndex, start));
    }
    nodes.push(
      <mark key={`${start}-${match[0]}`} className="hs04-ai-warn">
        {match[0]}
      </mark>,
    );
    lastIndex = start + match[0].length;
  }
  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes.length > 0 ? nodes : text;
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
  const [loading, setLoading] = useState(true);
  const [resolving, setResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorSeq, setErrorSeq] = useState(0);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const alertRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const triggerElementRef = useRef(triggerElement);
  const onCloseRef = useRef(onClose);
  const resolvingRef = useRef(false);
  const inFlightRef = useRef(false);
  const resolveRef = useRef(false);
  const skipRestoreFocusRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useScrollLock(true);

  useEffect(() => {
    triggerElementRef.current = triggerElement;
    onCloseRef.current = onClose;
  }, [triggerElement, onClose]);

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

  const loadHistoryRef = useRef(loadHistory);
  useEffect(() => {
    loadHistoryRef.current = loadHistory;
  }, [loadHistory]);

  const generate = useCallback(async () => {
    if (inFlightRef.current || resolveRef.current) {
      return;
    }
    inFlightRef.current = true;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const created = await createAiDraft(cvId, { section, projectId }, controller.signal);
      if (!controller.signal.aborted && mountedRef.current) {
        setDraft(created);
        void loadHistoryRef.current();
      }
    } catch (err: unknown) {
      if (!controller.signal.aborted && mountedRef.current) {
        setError(mapCvError(err) || 'AI chưa viết được bản nháp. Vui lòng thử lại.');
        setErrorSeq((seq) => seq + 1);
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        inFlightRef.current = false;
      }
      if (!controller.signal.aborted && mountedRef.current) {
        setLoading(false);
      }
    }
  }, [cvId, section, projectId]);

  useLayoutEffect(() => {
    mountedRef.current = true;
    skipRestoreFocusRef.current = false;
    previousFocusRef.current =
      triggerElementRef.current ?? (document.activeElement as HTMLElement | null);
    const focusable = getFocusableElements(dialogRef.current);
    if (focusable.length > 0) {
      focusable[0].focus();
    } else {
      dialogRef.current?.focus();
    }

    inFlightRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    const run = async () => {
      try {
        const created = await createAiDraft(cvId, { section, projectId }, controller.signal);
        if (!controller.signal.aborted && mountedRef.current) {
          setDraft(created);
          void loadHistoryRef.current();
        }
      } catch (err: unknown) {
        if (!controller.signal.aborted && mountedRef.current) {
          setError(mapCvError(err) || 'AI chưa viết được bản nháp. Vui lòng thử lại.');
          setErrorSeq((seq) => seq + 1);
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          inFlightRef.current = false;
        }
        if (!controller.signal.aborted && mountedRef.current) {
          setLoading(false);
        }
      }
    };
    void run();

    return () => {
      mountedRef.current = false;
      controller.abort();
      if (abortRef.current === controller) {
        abortRef.current = null;
        inFlightRef.current = false;
      }
    };
  }, [cvId, section, projectId]);

  const requestClose = useCallback(() => {
    if (resolvingRef.current) {
      return;
    }
    abortRef.current?.abort();
    onCloseRef.current();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        if (!resolvingRef.current) {
          event.preventDefault();
          requestClose();
        }
        return;
      }
      handleDialogTabTrap(event, dialogRef.current);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (!skipRestoreFocusRef.current) {
        restoreDialogFocus(previousFocusRef.current);
      }
    };
  }, [requestClose]);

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

  const handleAccept = async () => {
    if (!draft || resolveRef.current || inFlightRef.current) {
      return;
    }
    resolveRef.current = true;
    resolvingRef.current = true;
    setResolving(true);
    setError(null);
    try {
      const accepted = await acceptAiDraft(draft.id);
      skipRestoreFocusRef.current = true;
      onAccepted(accepted);
    } catch (err: unknown) {
      if (mountedRef.current) {
        setError(mapCvError(err) || 'Không dùng được bản nháp. Vui lòng thử lại.');
        setErrorSeq((seq) => seq + 1);
      }
    } finally {
      resolveRef.current = false;
      resolvingRef.current = false;
      if (mountedRef.current) {
        setResolving(false);
      }
    }
  };

  const handleDiscard = async () => {
    if (!draft || resolveRef.current || inFlightRef.current) {
      return;
    }
    resolveRef.current = true;
    resolvingRef.current = true;
    setResolving(true);
    setError(null);
    try {
      await discardAiDraft(draft.id);
      if (mountedRef.current) {
        onCloseRef.current();
      }
    } catch (err: unknown) {
      if (mountedRef.current) {
        setError(mapCvError(err) || 'Không bỏ được bản nháp. Vui lòng thử lại.');
        setErrorSeq((seq) => seq + 1);
      }
    } finally {
      resolveRef.current = false;
      resolvingRef.current = false;
      if (mountedRef.current) {
        setResolving(false);
      }
    }
  };

  const busy = loading || resolving;
  const warnings = draft?.warnings ?? [];
  const disabled = busy || !draft;

  const dialogTree = (
    <div
      className="rj-dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !resolving) {
          requestClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="rj-dialog hs04-ai-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
      >
        <header className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <h2 id={titleId} className="rj-dialog-title">
              AI viết giúp mục {SECTION_LABELS[section]}
            </h2>
            <p id={descId} className="rj-dialog-subtitle">
              {projectName ? `Dự án: ${projectName} · ` : ''}AI chỉ dùng dữ liệu có trong hồ sơ của
              bạn. So sánh rồi chọn bản phù hợp.
            </p>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-dialog-close"
            onClick={requestClose}
            disabled={resolving}
            aria-label="Đóng hộp thoại AI"
          >
            <Icon name="x" size={20} aria-hidden />
          </button>
        </header>

        {error ? (
          <div
            ref={alertRef}
            className="rj-alert rj-alert-danger rj-mb-0"
            role="alert"
            tabIndex={-1}
            aria-live="assertive"
          >
            <Icon name="alert-circle" size={18} aria-hidden />
            <span>
              <strong className="rj-error-state-prefix">Lỗi:</strong> {error}
            </span>
          </div>
        ) : null}

        <div className="rj-split-console rj-split-50-50">
          <section className="rj-surface-card--inset rj-stack-2" aria-label="Nội dung hiện tại">
            <h3 className="rj-page-header-kicker rj-mb-0">Hiện tại</h3>
            <p
              className={
                currentText && currentText.trim() ? 'hs04-ai-text' : 'hs04-ai-text rj-form-hint'
              }
            >
              {currentText && currentText.trim() ? currentText : 'Mục này đang trống trong hồ sơ.'}
            </p>
          </section>
          <section className="rj-surface-card rj-stack-2" aria-label="AI đề xuất">
            <h3 className="rj-page-header-kicker rj-mb-0">AI đề xuất</h3>
            {loading ? (
              <p className="rj-row rj-form-hint" role="status" aria-live="polite">
                <Icon name="spinner" size={18} className="rj-spin" aria-hidden />
                <span>AI đang đọc hồ sơ và viết bản nháp...</span>
              </p>
            ) : draft ? (
              <p className="hs04-ai-text">{renderHighlighted(draft.output, warnings)}</p>
            ) : (
              <p className="hs04-ai-text rj-form-hint">
                Chưa có bản nháp. Nhấn “Viết lại” để AI thử lại.
              </p>
            )}
            {draft && warnings.length > 0 ? (
              <div className="rj-alert rj-alert-warning rj-mb-0" role="status">
                <Icon name="alert-circle" size={18} aria-hidden />
                <div className="rj-stack-xs rj-min-w-0">
                  <strong>Chi tiết cần kiểm chứng trước khi dùng</strong>
                  <ul className="rj-list-reset rj-stack-xs">
                    {warnings.map((warning) => (
                      <li key={`${warning.kind}-${warning.value}`}>
                        <strong>{warning.value}</strong>
                        <span> — {warningDetail(warning)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : null}
          </section>
        </div>

        {history.length > 0 ? (
          <div className="rj-divider-top rj-stack-2" aria-label="Lịch sử bản nháp AI của CV">
            <h3 className="rj-page-header-kicker rj-mb-0">Bản nháp AI gần đây</h3>
            <ul className="rj-list-reset rj-row">
              {history.map((item) => (
                <li key={item.id} className="rj-row">
                  <span className={`rj-badge ${STATUS_BADGE_CLASS[item.status]}`}>
                    {STATUS_LABELS[item.status]}
                  </span>
                  <span className="rj-form-hint rj-tabular-nums">
                    {SECTION_LABELS[item.section]} · {formatDisplayDate(item.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <footer className="rj-dialog-actions">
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
            <span>Dùng bản này</span>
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
            onClick={() => void generate()}
            disabled={busy}
          >
            <Icon name="refresh" size={16} aria-hidden />
            <span>Viết lại</span>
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
