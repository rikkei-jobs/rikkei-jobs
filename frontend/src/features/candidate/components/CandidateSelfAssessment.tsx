import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiError } from '../../../shared/api/auth';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { formatDisplayDate } from '../../../shared/utils/dateFormat';
import { handleDialogTabTrap, restoreDialogFocus } from '../../../shared/utils/dialogFocusUtils';
import {
  fetchSelfAssessmentTemplate,
  mapAssessmentError,
  submitSelfAssessment,
} from '../api/selfAssessment';
import type { SelfAssessmentTemplate } from '../types/selfAssessment';

export interface CandidateSelfAssessmentProps {
  readonly headingLevel: 3 | 4;
  readonly onSubmitted: () => void;
  readonly onSwitchToComparison: () => void;
}

interface ConfirmSubmitDialogProps {
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
  readonly shouldRestoreFocus: () => boolean;
}

const ConfirmSubmitDialog: React.FC<ConfirmSubmitDialogProps> = ({
  busy,
  onClose,
  onConfirm,
  shouldRestoreFocus,
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const busyRef = useRef(busy);
  const onCloseRef = useRef(onClose);
  const shouldRestoreFocusRef = useRef(shouldRestoreFocus);

  useEffect(() => {
    busyRef.current = busy;
    onCloseRef.current = onClose;
    shouldRestoreFocusRef.current = shouldRestoreFocus;
  }, [busy, onClose, shouldRestoreFocus]);

  useScrollLock(true);

  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    cancelBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        if (!busyRef.current) {
          event.preventDefault();
          onCloseRef.current();
        }
        return;
      }
      handleDialogTabTrap(event, dialogRef.current);
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (shouldRestoreFocusRef.current()) {
        restoreDialogFocus(previousFocusRef.current);
      }
    };
  }, []);

  const dialog = (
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
        className="rj-dialog rj-unsaved-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <h2 id={titleId} className="rj-dialog-title">
              Gửi phiếu tự đánh giá?
            </h2>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-dialog-close"
            onClick={onClose}
            disabled={busy}
            aria-label="Đóng hộp thoại xác nhận gửi đánh giá"
          >
            <Icon name="x" size={18} />
          </button>
        </div>
        <div className="rj-dialog-body">
          <p className="rj-cmd-sub">
            Bạn chỉ được gửi một phiếu tự đánh giá trong mỗi 7 ngày. Sau khi gửi, bạn sẽ không thể
            chỉnh sửa kết quả đã nộp.
          </p>
          <div className="rj-dialog-actions">
            <button
              ref={cancelBtnRef}
              type="button"
              className="rj-btn rj-btn-secondary"
              disabled={busy}
              onClick={onClose}
            >
              Quay lại
            </button>
            <button
              type="button"
              className="rj-btn rj-btn-primary"
              disabled={busy}
              onClick={onConfirm}
            >
              <Icon name="send" size={16} />
              <span>{busy ? 'Đang gửi...' : 'Gửi đánh giá'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return dialog;
  }
  return createPortal(dialog, document.body);
};

const createInitialScores = (template: SelfAssessmentTemplate): Record<number, number | null> => {
  const next: Record<number, number | null> = {};
  template.criteria.forEach((criterion) => {
    next[criterion.skillId] = null;
  });
  return next;
};

const createInitialNotes = (template: SelfAssessmentTemplate): Record<number, string> => {
  const next: Record<number, string> = {};
  template.criteria.forEach((criterion) => {
    next[criterion.skillId] = '';
  });
  return next;
};

export const CandidateSelfAssessment: React.FC<CandidateSelfAssessmentProps> = ({
  headingLevel,
  onSubmitted,
  onSwitchToComparison,
}) => {
  const [template, setTemplate] = useState<SelfAssessmentTemplate | null>(null);
  const [scores, setScores] = useState<Record<number, number | null>>({});
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [blockedFallbackMessage, setBlockedFallbackMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const submittingRef = useRef(false);
  const skipFocusRestoreRef = useRef(false);
  const shouldFocusBlockedRef = useRef(false);
  const blockedStatusRef = useRef<HTMLDivElement | null>(null);
  const silentRefreshAbortRef = useRef<AbortController | null>(null);
  const loadRequestIdRef = useRef(0);

  const SubHeadingTag = headingLevel === 3 ? 'h3' : 'h4';
  const nestedHeadingLevel = headingLevel === 3 ? 4 : 'none';

  useEffect(() => {
    return () => {
      silentRefreshAbortRef.current?.abort();
    };
  }, []);

  useLayoutEffect(() => {
    if (template && !template.canSubmit && shouldFocusBlockedRef.current) {
      shouldFocusBlockedRef.current = false;
      blockedStatusRef.current?.focus();
    }
  }, [template]);

  useEffect(() => {
    const requestId = ++loadRequestIdRef.current;
    const controller = new AbortController();

    const load = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const result = await fetchSelfAssessmentTemplate(controller.signal);
        if (controller.signal.aborted || requestId !== loadRequestIdRef.current) {
          return;
        }
        setTemplate(result);
        setScores(createInitialScores(result));
        setNotes(createInitialNotes(result));
        setBlockedFallbackMessage(null);
      } catch (err: unknown) {
        if (controller.signal.aborted || requestId !== loadRequestIdRef.current) {
          return;
        }
        const mapped = mapAssessmentError(err, 'Không thể tải mẫu tự đánh giá.');
        if (mapped) {
          setLoadError(mapped);
        }
      } finally {
        if (!controller.signal.aborted && requestId === loadRequestIdRef.current) {
          setLoading(false);
        }
      }
    };

    void load();
    return () => controller.abort();
  }, [retryCount]);

  const rateSkill = (skillId: number, value: number) => {
    const clamped = Math.min(100, Math.max(0, Math.round(value)));
    setScores((current) => ({ ...current, [skillId]: clamped }));
    setSubmitError(null);
  };

  const handleSliderKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>,
    skillId: number,
    currentScore: number | null,
  ) => {
    const base = currentScore ?? 50;
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        next = Math.min(100, base + 1);
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        next = Math.max(0, base - 1);
        break;
      case 'PageUp':
        next = Math.min(100, base + 10);
        break;
      case 'PageDown':
        next = Math.max(0, base - 10);
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = 100;
        break;
      default:
        return;
    }
    event.preventDefault();
    rateSkill(skillId, next);
  };

  const refreshTemplateSilently = async () => {
    silentRefreshAbortRef.current?.abort();
    const controller = new AbortController();
    silentRefreshAbortRef.current = controller;
    const requestId = ++loadRequestIdRef.current;
    try {
      const refreshed = await fetchSelfAssessmentTemplate(controller.signal);
      if (!controller.signal.aborted && requestId === loadRequestIdRef.current) {
        setTemplate(refreshed);
        setScores(createInitialScores(refreshed));
        setNotes(createInitialNotes(refreshed));
      }
    } catch {
      // Keep optimistic blocked state if silent refresh fails or aborts.
    }
  };

  const handleConfirmSubmit = async () => {
    if (!template || submittingRef.current || template.criteria.length === 0) {
      return;
    }
    const hasUnrated = template.criteria.some((c) => scores[c.skillId] === null);
    if (hasUnrated) {
      setConfirmOpen(false);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const submitted = await submitSelfAssessment({
        templateId: template.templateId,
        scores: template.criteria.map((criterion) => {
          const rawNote = notes[criterion.skillId] ?? '';
          const trimmedNote = rawNote.trim();
          return {
            skillId: criterion.skillId,
            score: scores[criterion.skillId] ?? 0,
            note: trimmedNote.length > 0 ? trimmedNote : null,
          };
        }),
      });

      const submittedMs = Date.parse(submitted.submittedAt);
      const nextWindowIso = Number.isNaN(submittedMs)
        ? null
        : new Date(submittedMs + 7 * 24 * 60 * 60 * 1000).toISOString();

      // Suppress focus restoration so closing the confirm dialog keeps focus on comparison heading.
      skipFocusRestoreRef.current = true;
      setConfirmOpen(false);
      setScores(createInitialScores(template));
      setNotes(createInitialNotes(template));
      setBlockedFallbackMessage(null);
      setTemplate((current) =>
        current
          ? {
              ...current,
              canSubmit: false,
              lastSubmittedAt: submitted.submittedAt,
              nextAvailableAt: nextWindowIso,
            }
          : current,
      );
      onSubmitted();
      void refreshTemplateSilently();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.code === 'SELF_ASSESSMENT_TOO_SOON') {
        skipFocusRestoreRef.current = true;
        shouldFocusBlockedRef.current = true;
        setBlockedFallbackMessage(err.message);
        setTemplate((current) => (current ? { ...current, canSubmit: false } : current));
        setConfirmOpen(false);
        void refreshTemplateSilently();
        return;
      }

      skipFocusRestoreRef.current = false;
      setConfirmOpen(false);
      setSubmitError(mapAssessmentError(err, 'Không thể gửi phiếu tự đánh giá.'));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (loading) {
    return <ListSkeleton variant="card" count={3} label="Đang tải mẫu tự đánh giá..." />;
  }

  if (loadError && !template) {
    return (
      <ErrorState
        message={loadError}
        headingLevel={headingLevel}
        onRetry={() => setRetryCount((count) => count + 1)}
      />
    );
  }

  if (!template) {
    return null;
  }

  if (!template.canSubmit) {
    const blockedText =
      template.lastSubmittedAt && template.nextAvailableAt
        ? `Bạn đã tự đánh giá vào ${formatDisplayDate(template.lastSubmittedAt)}. Bạn có thể đánh giá lại từ ${formatDisplayDate(template.nextAvailableAt)}.`
        : template.nextAvailableAt
          ? `Bạn đã tự đánh giá gần đây. Bạn có thể đánh giá lại từ ${formatDisplayDate(template.nextAvailableAt)}.`
          : (blockedFallbackMessage ?? 'Bạn chỉ được tự đánh giá một lần mỗi 7 ngày.');

    return (
      <div
        ref={blockedStatusRef}
        className="rj-surface-card--inset rj-stack-sm"
        role="status"
        tabIndex={-1}
      >
        <div className="rj-row-start">
          <Icon name="clock" size={20} />
          <div className="rj-stack-xs rj-flex-1">
            <SubHeadingTag className="sp-cmp-heading">{template.templateName}</SubHeadingTag>
            <p className="rj-mb-0">{blockedText}</p>
          </div>
        </div>
        <div className="rj-row">
          <button
            type="button"
            className="rj-btn rj-btn-secondary rj-btn-sm"
            onClick={onSwitchToComparison}
          >
            Xem so sánh
          </button>
        </div>
      </div>
    );
  }

  const unratedCount = template.criteria.filter(
    (criterion) => scores[criterion.skillId] == null,
  ).length;

  return (
    <div className="rj-stack-md">
      <div className="rj-stack-xs">
        <SubHeadingTag className="sp-cmp-heading">{template.templateName}</SubHeadingTag>
        <p className="rj-form-hint rj-mb-0">
          {template.position} — Đánh giá từng kỹ năng theo thang điểm từ 0 đến 100.
        </p>
      </div>

      {template.criteria.length === 0 ? (
        <EmptyState
          icon="sliders"
          headingLevel={nestedHeadingLevel}
          title="Mẫu tự đánh giá chưa có kỹ năng nào"
        />
      ) : (
        <form
          className="rj-stack-md"
          onSubmit={(event) => {
            event.preventDefault();
            if (unratedCount === 0 && !submitting) {
              skipFocusRestoreRef.current = false;
              setConfirmOpen(true);
            }
          }}
        >
          {template.criteria.map((criterion) => {
            const score = scores[criterion.skillId] ?? null;
            const note = notes[criterion.skillId] ?? '';
            const scoreInputId = `sp-self-score-${criterion.skillId}`;
            const noteInputId = `sp-self-note-${criterion.skillId}`;
            const noteHintId = `sp-self-note-hint-${criterion.skillId}`;
            const noteErrId = `sp-self-note-err-${criterion.skillId}`;
            const isNoteOverLimit = note.length > 500;

            return (
              <article className="rj-surface-card--inset rj-stack-sm" key={criterion.skillId}>
                <div className="sp-cmp-row-head">
                  <div className="sp-skill-name">
                    <span className="sp-skill-title">{criterion.skillName}</span>
                    <span className="sp-skill-code">{criterion.skillCode}</span>
                  </div>

                  <div className="rj-row">
                    {score === null ? (
                      <>
                        <span className="rj-badge rj-badge-neutral">Chưa chấm</span>
                        <button
                          type="button"
                          className="rj-btn rj-btn-ghost rj-btn-sm"
                          disabled={submitting}
                          onClick={() => rateSkill(criterion.skillId, 50)}
                        >
                          Chấm điểm
                        </button>
                      </>
                    ) : (
                      <strong className="rj-mono">{score}/100</strong>
                    )}
                  </div>
                </div>

                {criterion.description && (
                  <p className="rj-form-hint rj-mb-0">{criterion.description}</p>
                )}

                <div className="rj-stack-xs">
                  <label className="sp-field-label" htmlFor={scoreInputId}>
                    Mức độ thành thạo
                  </label>
                  <input
                    id={scoreInputId}
                    className={score === null ? 'sp-range sp-range--unrated' : 'sp-range'}
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={score ?? 50}
                    aria-valuetext={score === null ? 'Chưa chấm' : `${score}/100`}
                    disabled={submitting}
                    onChange={(event) => rateSkill(criterion.skillId, Number(event.target.value))}
                    onKeyDown={(event) => handleSliderKeyDown(event, criterion.skillId, score)}
                  />
                  <div className="sp-cmp-scale" aria-hidden="true">
                    <span>0</span>
                    <span>50</span>
                    <span>100</span>
                  </div>
                </div>

                <div className="rj-stack-xs">
                  <label className="sp-field-label" htmlFor={noteInputId}>
                    Ghi chú
                  </label>
                  <textarea
                    id={noteInputId}
                    className="rj-input sp-note"
                    rows={3}
                    maxLength={500}
                    value={note}
                    placeholder="Mô tả kinh nghiệm và khả năng của bạn..."
                    disabled={submitting}
                    aria-invalid={isNoteOverLimit ? 'true' : undefined}
                    aria-describedby={
                      isNoteOverLimit ? `${noteHintId} ${noteErrId}` : noteHintId
                    }
                    onChange={(event) => {
                      setNotes((current) => ({
                        ...current,
                        [criterion.skillId]: event.target.value,
                      }));
                    }}
                  />
                  <span id={noteHintId} className="rj-form-hint" aria-live="polite">
                    {note.length}/500
                  </span>
                  {isNoteOverLimit && (
                    <div id={noteErrId} className="rj-error-state" role="alert">
                      <div className="rj-error-state-body">
                        <Icon name="alert-circle" size={16} className="rj-error-state-icon" />
                        <p className="rj-error-state-message">
                          <span className="rj-error-state-prefix">Lỗi:</span> Ghi chú không được
                          vượt quá 500 ký tự.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}

          {submitError && <ErrorState message={submitError} headingLevel="none" />}

          <div className="rj-row-between">
            <p className="rj-form-hint rj-mb-0">
              Bạn chỉ được gửi một phiếu trong mỗi 7 ngày. Sau khi gửi, phiếu không thể chỉnh sửa.
            </p>
            <button
              type="submit"
              className="rj-btn rj-btn-primary"
              disabled={submitting || unratedCount > 0}
            >
              {submitting
                ? 'Đang gửi...'
                : unratedCount > 0
                  ? `Còn ${unratedCount} kỹ năng chưa chấm`
                  : 'Gửi đánh giá'}
            </button>
          </div>
        </form>
      )}

      {confirmOpen && (
        <ConfirmSubmitDialog
          busy={submitting}
          shouldRestoreFocus={() => !skipFocusRestoreRef.current}
          onClose={() => {
            if (!submitting) {
              skipFocusRestoreRef.current = false;
              setConfirmOpen(false);
            }
          }}
          onConfirm={() => void handleConfirmSubmit()}
        />
      )}
    </div>
  );
};
