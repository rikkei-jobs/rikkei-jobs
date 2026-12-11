import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { ApiError } from '../../../shared/api/auth';
import { UserAvatar } from '../../../shared/components/Avatar';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { Select } from '../../../shared/components/Select';
import { useUnsavedChanges } from '../../../shared/context/useUnsavedChanges';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { formatSkillScore, getSkillLevelLabel } from '../../../shared/i18n/skillLabels';
import { handleDialogTabTrap } from '../../../shared/utils/dialogFocusUtils';
import { fetchEvaluationTemplates } from '../api/evaluationTemplates';
import {
  createEvaluation,
  fetchEvaluation,
  fetchMentorCandidateSummary,
  submitEvaluation,
  updateEvaluation,
} from '../api/mentorEvaluationsApi';
import type {
  EvaluationContext,
  EvaluationResponse,
  EvaluationTemplate,
  MentorCandidateSummaryResponse,
  MentorEvaluationTask,
} from '../types';
import {
  formatEvaluationDeadline,
  formatEvaluationTaskContext,
  formatMissingCriteriaMessage,
} from '../utils/evaluationFormatters';

export interface MentorEvaluationWorkspaceProps {
  readonly task: MentorEvaluationTask;
  readonly context: EvaluationContext;
  readonly mode: 'CREATE' | 'EDIT' | 'VIEW';
  readonly headingLevel?: 1 | 2;
  readonly initialEvaluation?: EvaluationResponse | null;
  readonly onClose: () => void;
  readonly onSubmitted: () => void;
  readonly onCreated?: (created: EvaluationResponse) => void;
}

interface ScoreState {
  readonly criterionId: number;
  readonly score: number | null;
  readonly comment: string;
}

interface MissingCriteriaNotice {
  readonly firstCriterionId: number;
  readonly message: string;
}

const SAVE_RETRY_BACKOFF_MS = [5_000, 10_000, 20_000, 30_000] as const;

function buildEffectiveTemplate(
  detail: EvaluationResponse,
  templates: readonly EvaluationTemplate[],
): EvaluationTemplate | null {
  const matched = templates.find((item) => item.id === detail.templateId);
  if (matched && matched.criteria.length > 0) {
    return matched;
  }

  if (Array.isArray(detail.templateCriteria) && detail.templateCriteria.length > 0) {
    return {
      id: detail.templateId,
      name: detail.templateName || matched?.name || 'Mẫu đánh giá',
      position: detail.templatePosition ?? matched?.position ?? null,
      context: detail.context,
      active: detail.templateActive ?? matched?.active ?? false,
      criteria: detail.templateCriteria.map((criterion) => ({
        id: criterion.criterionId,
        skillId: criterion.skillId,
        description: criterion.description,
        weight: criterion.weight,
      })),
    };
  }

  if (Array.isArray(detail.scores) && detail.scores.length > 0) {
    return {
      id: detail.templateId,
      name: detail.templateName || 'Mẫu đánh giá',
      position: detail.templatePosition ?? null,
      context: detail.context,
      active: detail.templateActive ?? false,
      criteria: detail.scores.map((item) => ({
        id: item.criterionId,
        skillId: item.skillId ?? null,
        description: item.criterionDescription || `Tiêu chí #${item.criterionId}`,
        weight: item.weight ?? 0,
      })),
    };
  }

  return matched ?? null;
}

function buildInitialScores(
  template: EvaluationTemplate,
  detail: EvaluationResponse,
): ScoreState[] {
  const existingMap = new Map(
    (detail.scores ?? []).map((item) => [item.criterionId, item] as const),
  );
  return template.criteria.map((criterion) => {
    const existing = existingMap.get(criterion.id);
    return {
      criterionId: criterion.id,
      score: existing?.score ?? null,
      comment: existing?.comment ?? '',
    };
  });
}

function formatAcceptedAt(iso?: string | null): string {
  if (!iso) {
    return '—';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date);
}

interface SubmitConfirmModalProps {
  readonly submitting: boolean;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

const SubmitConfirmModal: React.FC<SubmitConfirmModalProps> = ({
  submitting,
  onCancel,
  onConfirm,
}) => {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useScrollLock(true);

  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    cancelBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        if (!submitting) {
          event.preventDefault();
          event.stopPropagation();
          onCancel();
        }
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
  }, [onCancel, submitting]);

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className="rj-dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onCancel();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="rj-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
      >
        <div className="rj-row-start">
          <span className="rj-unsaved-dialog-icon" aria-hidden="true">
            <Icon name="send" size={20} />
          </span>
          <div className="rj-min-w-0">
            <h3 id={titleId} className="rj-dialog-title">
              Xác nhận gửi phiếu?
            </h3>
            <p id={descId} className="rj-dialog-subtitle">
              Gửi xong không sửa được.
            </p>
          </div>
        </div>

        <div className="rj-dialog-actions">
          <button
            ref={cancelBtnRef}
            type="button"
            className="rj-btn rj-btn-secondary"
            disabled={submitting}
            onClick={onCancel}
          >
            Quay lại
          </button>

          <button
            type="button"
            className="rj-btn rj-btn-primary"
            disabled={submitting}
            onClick={onConfirm}
          >
            {submitting ? (
              <>
                <Icon name="spinner" size={16} className="rj-spin" />
                <span>Đang gửi...</span>
              </>
            ) : (
              <span>Xác nhận gửi</span>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

interface StandaloneLeaveModalProps {
  readonly onStay: () => void;
  readonly onLeave: () => void;
}

const StandaloneLeaveModal: React.FC<StandaloneLeaveModalProps> = ({ onStay, onLeave }) => {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const stayBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useScrollLock(true);

  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    stayBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onStay();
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
  }, [onStay]);

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className="rj-dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onStay();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="rj-dialog rj-unsaved-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
      >
        <div className="rj-row-start">
          <span className="rj-unsaved-dialog-icon" aria-hidden="true">
            <Icon name="alert-circle" size={20} />
          </span>
          <div className="rj-min-w-0">
            <h3 id={titleId} className="rj-dialog-title">
              Rời trang khi chưa lưu thay đổi?
            </h3>
            <p id={descId} className="rj-dialog-subtitle">
              Bạn có thay đổi chưa được lưu. Nếu rời trang lúc này, các chỉnh sửa chưa lưu sẽ bị
              mất.
            </p>
          </div>
        </div>

        <div className="rj-dialog-actions">
          <button
            ref={stayBtnRef}
            type="button"
            className="rj-btn rj-btn-secondary"
            onClick={onStay}
          >
            Ở lại
          </button>
          <button type="button" className="rj-btn rj-btn-destructive" onClick={onLeave}>
            Rời trang
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export const MentorEvaluationWorkspace: React.FC<MentorEvaluationWorkspaceProps> = ({
  task,
  context,
  mode,
  headingLevel = 1,
  initialEvaluation = null,
  onClose,
  onSubmitted,
  onCreated,
}) => {
  const HeadingTag = headingLevel === 1 ? 'h1' : 'h2';
  const SectionHeadingTag = headingLevel === 1 ? 'h2' : 'h3';

  const unsavedSourceId = useId();
  const { hasProvider, setSourceDirty, requestNavigation } = useUnsavedChanges();

  const [templates, setTemplates] = useState<readonly EvaluationTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [template, setTemplate] = useState<EvaluationTemplate | null>(null);
  const [evaluation, setEvaluation] = useState<EvaluationResponse | null>(null);
  const [conflictLocked, setConflictLocked] = useState(false);

  const [scores, setScores] = useState<ScoreState[]>([]);
  const [overallComment, setOverallComment] = useState('');

  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [dirty, setDirty] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [missingCriteriaNotice, setMissingCriteriaNotice] = useState<MissingCriteriaNotice | null>(
    null,
  );
  const [missingScrollSeq, setMissingScrollSeq] = useState(0);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [showStandaloneLeave, setShowStandaloneLeave] = useState(false);

  // Candidate summary (K14 + K26)
  const [summary, setSummary] = useState<MentorCandidateSummaryResponse | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [summaryRetry, setSummaryRetry] = useState(0);

  // Versioned serialized save state (K18, K19)
  const evaluationRef = useRef<EvaluationResponse | null>(null);
  const scoresRef = useRef<ScoreState[]>([]);
  const overallCommentRef = useRef<string>('');
  const editVersionRef = useRef<number>(0);
  const savedVersionRef = useRef<number>(0);
  const dirtyRef = useRef<boolean>(false);
  const inFlightSavePromiseRef = useRef<Promise<boolean> | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const saveRetryAttemptRef = useRef<number>(0);
  const flushSavesRef = useRef<() => Promise<boolean>>(async () => true);
  const isMountedRef = useRef<boolean>(true);
  const scoreInputRefs = useRef<Map<number, HTMLInputElement>>(new Map());
  const missingAlertRef = useRef<HTMLDivElement | null>(null);
  const latestMissingCriterionIdRef = useRef<number | null>(null);

  const isReadOnly = mode === 'VIEW' || evaluation?.status === 'SUBMITTED' || conflictLocked;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      setSourceDirty(unsavedSourceId, false);
    };
  }, [setSourceDirty, unsavedSourceId]);

  const syncDirtyState = useCallback(
    (nextDirty: boolean) => {
      dirtyRef.current = nextDirty;
      setDirty(nextDirty);
      setSourceDirty(unsavedSourceId, nextDirty);
    },
    [setSourceDirty, unsavedSourceId],
  );

  const markEdited = useCallback(() => {
    editVersionRef.current += 1;
    syncDirtyState(true);
  }, [syncDirtyState]);

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  // Load evaluation form & templates
  useEffect(() => {
    const controller = new AbortController();

    const load = async () => {
      try {
        setError(null);
        setSaveError(null);
        setMissingCriteriaNotice(null);
        setConflictLocked(false);
        saveRetryAttemptRef.current = 0;

        if (mode === 'CREATE') {
          setLoading(true);
          const templateResult = await fetchEvaluationTemplates(context, controller.signal);
          if (controller.signal.aborted) {
            return;
          }
          setTemplates(templateResult);
          setLoading(false);
          return;
        }

        if (!task.evaluationId) {
          throw new Error('Không tìm thấy mã phiếu đánh giá.');
        }

        // Reuse already-created evaluation in memory when transitioning /new -> /:id
        if (evaluationRef.current && evaluationRef.current.id === task.evaluationId) {
          setLoading(false);
          return;
        }

        setLoading(true);
        const detail =
          initialEvaluation && initialEvaluation.id === task.evaluationId
            ? initialEvaluation
            : await fetchEvaluation(task.evaluationId, controller.signal);
        if (controller.signal.aborted) {
          return;
        }

        let templateResult: readonly EvaluationTemplate[] = [];
        if (!Array.isArray(detail.templateCriteria) || detail.templateCriteria.length === 0) {
          templateResult = await fetchEvaluationTemplates(detail.context, controller.signal);
          if (controller.signal.aborted) {
            return;
          }
        }

        const effectiveTemplate = buildEffectiveTemplate(detail, templateResult);
        if (!effectiveTemplate) {
          throw new Error('Không tìm thấy mẫu đánh giá của phiếu này.');
        }

        const initialScores = buildInitialScores(effectiveTemplate, detail);
        const initialComment = detail.overallComment ?? '';

        evaluationRef.current = detail;
        scoresRef.current = initialScores;
        overallCommentRef.current = initialComment;
        editVersionRef.current = 0;
        savedVersionRef.current = 0;

        setTemplates(templateResult);
        setTemplate(effectiveTemplate);
        setSelectedTemplateId(String(effectiveTemplate.id));
        setEvaluation(detail);
        setScores(initialScores);
        setOverallComment(initialComment);
        syncDirtyState(false);
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : 'Không thể tải phiếu đánh giá.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => controller.abort();
  }, [task.evaluationId, mode, context, initialEvaluation, syncDirtyState]);

  // Load candidate summary (K14 + K26)
  useEffect(() => {
    const controller = new AbortController();

    const loadSummary = async () => {
      try {
        setSummaryLoading(true);
        setSummaryError(null);

        const result = await fetchMentorCandidateSummary(
          {
            context,
            userId: task.userId,
            batchId: task.batchId,
            interviewRoundId: task.interviewRoundId,
          },
          controller.signal,
        );

        if (!controller.signal.aborted) {
          setSummary(result);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setSummaryError(
            err instanceof Error ? err.message : 'Không thể tải tóm tắt năng lực ứng viên.',
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setSummaryLoading(false);
        }
      }
    };

    void loadSummary();

    return () => controller.abort();
  }, [context, task.userId, task.batchId, task.interviewRoundId, summaryRetry]);

  const flushSaves = useCallback(async (): Promise<boolean> => {
    const currentEval = evaluationRef.current;
    if (!currentEval || currentEval.status === 'SUBMITTED' || isReadOnly) {
      return true;
    }
    if (editVersionRef.current <= savedVersionRef.current) {
      return true;
    }
    if (inFlightSavePromiseRef.current) {
      return inFlightSavePromiseRef.current;
    }

    const runLoop = async (): Promise<boolean> => {
      clearRetryTimer();
      if (isMountedRef.current) {
        setSaving(true);
        setError(null);
        setSaveError(null);
      }

      let allSaved = true;
      try {
        while (editVersionRef.current > savedVersionRef.current) {
          const targetEval = evaluationRef.current;
          if (!targetEval || targetEval.status === 'SUBMITTED') {
            break;
          }
          const sentVersion = editVersionRef.current;
          const payload = {
            overallComment: overallCommentRef.current,
            scores: scoresRef.current.map((item) => ({
              criterionId: item.criterionId,
              score: item.score,
              comment: item.comment,
            })),
          };

          await updateEvaluation(targetEval.id, payload);
          savedVersionRef.current = Math.max(savedVersionRef.current, sentVersion);
          saveRetryAttemptRef.current = 0;

          if (isMountedRef.current) {
            if (editVersionRef.current === savedVersionRef.current) {
              syncDirtyState(false);
              setLastSaved(new Date());
              setError(null);
              setSaveError(null);
            } else {
              syncDirtyState(true);
            }
          }
        }
      } catch (err) {
        allSaved = false;
        if (isMountedRef.current) {
          const isConflict = err instanceof ApiError && err.status === 409;
          if (isConflict) {
            saveRetryAttemptRef.current = 0;
            setConflictLocked(true);
            syncDirtyState(false);
            setSaveError(null);
            setMissingCriteriaNotice(null);
            setError('Phiếu đánh giá đã được gửi trước đó và không thể chỉnh sửa.');
          } else {
            syncDirtyState(true);
            setError(null);
            setMissingCriteriaNotice(null);
            const message =
              err instanceof Error
                ? err.message
                : 'Không thể lưu bản nháp. Hệ thống sẽ tự động thử lại.';
            setSaveError(`Lưu nháp thất bại: ${message}`);

            const attemptIndex = Math.min(
              saveRetryAttemptRef.current,
              SAVE_RETRY_BACKOFF_MS.length - 1,
            );
            const retryDelayMs = SAVE_RETRY_BACKOFF_MS[attemptIndex];
            saveRetryAttemptRef.current += 1;

            retryTimerRef.current = window.setTimeout(() => {
              retryTimerRef.current = null;
              void flushSavesRef.current();
            }, retryDelayMs);
          }
        }
      } finally {
        inFlightSavePromiseRef.current = null;
        if (isMountedRef.current) {
          setSaving(false);
        }
      }

      return allSaved;
    };

    const promise = runLoop();
    inFlightSavePromiseRef.current = promise;
    return promise;
  }, [clearRetryTimer, isReadOnly, syncDirtyState]);

  useEffect(() => {
    flushSavesRef.current = flushSaves;
  }, [flushSaves]);

  const handleManualRetrySave = useCallback(() => {
    clearRetryTimer();
    saveRetryAttemptRef.current = 0;
    void flushSaves();
  }, [clearRetryTimer, flushSaves]);

  // Fixed 30s interval that never resets on keystrokes (K18); skips when retry timer is pending
  useEffect(() => {
    if (!evaluation?.id || isReadOnly) {
      return undefined;
    }

    const intervalId = window.setInterval(() => {
      if (retryTimerRef.current !== null) {
        return;
      }
      if (editVersionRef.current > savedVersionRef.current) {
        void flushSaves();
      }
    }, 30_000);

    return () => window.clearInterval(intervalId);
  }, [evaluation?.id, isReadOnly, flushSaves]);

  const handleCreate = async () => {
    const selected = templates.find((item) => String(item.id) === selectedTemplateId);
    if (!selected) {
      setError('Vui lòng chọn mẫu đánh giá.');
      return;
    }

    try {
      setCreating(true);
      setError(null);
      setSaveError(null);
      setMissingCriteriaNotice(null);
      saveRetryAttemptRef.current = 0;

      const created = await createEvaluation({
        templateId: selected.id,
        userId: task.userId,
        context,
        batchId: context === 'INTERNSHIP' ? task.batchId : null,
        interviewRoundId: context === 'INTERVIEW' ? task.interviewRoundId : null,
        overallComment: null,
        scores: [],
      });

      const effectiveTemplate = buildEffectiveTemplate(created, [selected]) ?? selected;
      const initialScores = buildInitialScores(effectiveTemplate, created);
      const initialComment = created.overallComment ?? '';

      evaluationRef.current = created;
      scoresRef.current = initialScores;
      overallCommentRef.current = initialComment;
      editVersionRef.current = 0;
      savedVersionRef.current = 0;

      setTemplate(effectiveTemplate);
      setEvaluation(created);
      setScores(initialScores);
      setOverallComment(initialComment);
      setLastSaved(new Date());
      syncDirtyState(false);

      onCreated?.(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo phiếu đánh giá.');
    } finally {
      setCreating(false);
    }
  };

  const handleScoreChange = useCallback(
    (criterionId: number, nextScore: number | null) => {
      if (isReadOnly) {
        return;
      }
      const nextScores = scoresRef.current.map((item) =>
        item.criterionId === criterionId ? { ...item, score: nextScore } : item,
      );
      scoresRef.current = nextScores;
      setScores(nextScores);
      if (missingCriteriaNotice && template) {
        const stillMissing = template.criteria.filter((criterion) => {
          const entry = nextScores.find((item) => item.criterionId === criterion.id);
          return !entry || entry.score === null;
        });
        if (stillMissing.length === 0) {
          setMissingCriteriaNotice(null);
        } else {
          setMissingCriteriaNotice({
            firstCriterionId: stillMissing[0].id,
            message: formatMissingCriteriaMessage(stillMissing.map((item) => item.description)),
          });
        }
      }
      markEdited();
    },
    [isReadOnly, markEdited, missingCriteriaNotice, template],
  );

  const handleCommentChange = useCallback(
    (criterionId: number, comment: string) => {
      if (isReadOnly) {
        return;
      }
      const nextScores = scoresRef.current.map((item) =>
        item.criterionId === criterionId ? { ...item, comment } : item,
      );
      scoresRef.current = nextScores;
      setScores(nextScores);
      markEdited();
    },
    [isReadOnly, markEdited],
  );

  const handleOverallCommentChange = useCallback(
    (value: string) => {
      if (isReadOnly) {
        return;
      }
      overallCommentRef.current = value;
      setOverallComment(value);
      markEdited();
    },
    [isReadOnly, markEdited],
  );

  const validateMissingCriteria = useCallback((): boolean => {
    if (!template) {
      return false;
    }
    const missingCriteria = template.criteria.filter((criterion) => {
      const entry = scoresRef.current.find((item) => item.criterionId === criterion.id);
      return !entry || entry.score === null;
    });

    if (missingCriteria.length === 0) {
      setMissingCriteriaNotice(null);
      return true;
    }

    const firstCriterionId = missingCriteria[0].id;
    latestMissingCriterionIdRef.current = firstCriterionId;
    setError(null);
    setSaveError(null);
    setMissingCriteriaNotice({
      firstCriterionId,
      message: formatMissingCriteriaMessage(missingCriteria.map((item) => item.description)),
    });
    setMissingScrollSeq((seq) => seq + 1);
    setShowSubmitConfirm(false);
    return false;
  }, [template]);

  // Focus and scroll after missing-criteria alert commits so sticky header clearance applies reliably
  useLayoutEffect(() => {
    if (missingScrollSeq === 0) {
      return;
    }
    const targetCriterionId = latestMissingCriterionIdRef.current;
    if (targetCriterionId === null) {
      return;
    }
    const firstMissingInput = scoreInputRefs.current.get(targetCriterionId);
    firstMissingInput?.focus({ preventScroll: true });
    const scrollTarget = missingAlertRef.current ?? firstMissingInput;
    scrollTarget?.scrollIntoView?.({ block: 'start', behavior: 'instant' });
  }, [missingScrollSeq]);

  const handleRequestSubmit = () => {
    if (!evaluation || isReadOnly) {
      return;
    }
    if (!validateMissingCriteria()) {
      return;
    }
    setError(null);
    setMissingCriteriaNotice(null);
    setShowSubmitConfirm(true);
  };

  const handleSubmit = async () => {
    const currentEval = evaluationRef.current;
    if (!currentEval || isReadOnly) {
      return;
    }
    if (!validateMissingCriteria()) {
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      setSaveError(null);
      setMissingCriteriaNotice(null);

      // Await any in-flight autosave and flush pending changes before submitting (K19)
      if (inFlightSavePromiseRef.current) {
        const prevSaved = await inFlightSavePromiseRef.current;
        if (!prevSaved && editVersionRef.current > savedVersionRef.current) {
          setShowSubmitConfirm(false);
          return;
        }
      }

      if (editVersionRef.current > savedVersionRef.current) {
        const flushed = await flushSaves();
        if (!flushed) {
          setShowSubmitConfirm(false);
          return;
        }
      }

      await submitEvaluation(currentEval.id);

      clearRetryTimer();
      saveRetryAttemptRef.current = 0;
      editVersionRef.current = savedVersionRef.current;
      syncDirtyState(false);
      setShowSubmitConfirm(false);
      onSubmitted();
    } catch (err) {
      setSaveError(null);
      setMissingCriteriaNotice(null);
      if (err instanceof ApiError && err.status === 409) {
        setConflictLocked(true);
        syncDirtyState(false);
        setError('Phiếu đánh giá đã được gửi trước đó và không thể chỉnh sửa.');
      } else {
        setError(err instanceof Error ? err.message : 'Không thể gửi phiếu đánh giá.');
      }
      setShowSubmitConfirm(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestClose = useCallback(() => {
    if (hasProvider) {
      requestNavigation(onClose);
      return;
    }
    if (dirtyRef.current) {
      setShowStandaloneLeave(true);
      return;
    }
    onClose();
  }, [hasProvider, onClose, requestNavigation]);

  const savedLabel = useMemo(() => {
    if (!lastSaved) {
      return null;
    }
    return lastSaved.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [lastSaved]);

  const contextLabel = formatEvaluationTaskContext(task, context);
  const deadlineLabel = formatEvaluationDeadline(task.deadline);
  const hasWorkspaceAlert = Boolean(error || saveError || missingCriteriaNotice);

  const renderCandidateSummary = () => {
    const hasSkills = (summary?.skills.length ?? 0) > 0;
    const hasTasks = context === 'INTERNSHIP' && (summary?.internshipTasks.length ?? 0) > 0;
    const isSummaryEmpty =
      !summaryLoading && !summaryError && summary !== null && !hasSkills && !hasTasks;

    return (
      <section
        className="rj-docked-panel me-candidate-summary"
        aria-labelledby="me-candidate-summary-heading"
      >
        <div className="rj-docked-panel-head">
          <div className="rj-row rj-min-w-0 rj-flex-1">
            <UserAvatar name={task.fullName} size="md" />
            <div className="rj-min-w-0 rj-flex-1">
              <SectionHeadingTag
                id="me-candidate-summary-heading"
                className="rj-docked-panel-title"
              >
                Tóm tắt ứng viên
              </SectionHeadingTag>
              <p className="rj-cmd-sub">
                {context === 'INTERNSHIP'
                  ? 'Năng lực hiện tại và hạng mục thực tập trong đợt'
                  : 'Năng lực hiện tại của ứng viên'}
              </p>
            </div>
          </div>
        </div>

        <div className="rj-docked-panel-body rj-stack-md">
          {summaryLoading && (
            <ListSkeleton variant="card" count={2} label="Đang tải tóm tắt ứng viên" />
          )}

          {!summaryLoading && summaryError && (
            <div
              className="rj-alert rj-alert-danger rj-row me-summary-error"
              role={hasWorkspaceAlert ? 'status' : 'alert'}
            >
              <Icon name="alert-circle" size={18} />
              <span className="rj-flex-1">
                <span className="rj-error-state-prefix">Lỗi:</span> <span>{summaryError}</span>
              </span>
              <button
                type="button"
                className="rj-btn rj-btn-secondary rj-btn-sm me-summary-retry-btn"
                onClick={() => setSummaryRetry((prev) => prev + 1)}
              >
                <Icon name="refresh" size={16} />
                <span>Thử lại</span>
              </button>
            </div>
          )}

          {isSummaryEmpty && (
            <EmptyState
              compact
              icon="file-check"
              headingLevel={headingLevel === 1 ? 3 : 4}
              title="Chưa có dữ liệu tóm tắt"
              description="Chưa có dữ liệu kỹ năng hoặc hạng mục thực tập cho ứng viên này."
            />
          )}

          {!summaryLoading && !summaryError && summary && !isSummaryEmpty && (
            <div className="me-summary-grid">
              <div className="rj-min-w-0 rj-stack-sm">
                <h3 className="rj-kpi-label rj-mb-0">Kỹ năng hiện có</h3>
                {hasSkills ? (
                  <ul className="rj-list-reset rj-stack-2">
                    {summary.skills.map((skill) => (
                      <li
                        key={skill.skillId}
                        className="rj-surface-card--inset rj-stack-xs me-summary-item"
                      >
                        <div className="rj-row-between">
                          <strong className="me-skill-name">{skill.skillName}</strong>
                          {skill.level !== null && skill.level !== undefined && (
                            <span className="rj-badge rj-badge-neutral">
                              {getSkillLevelLabel(skill.level)}
                            </span>
                          )}
                        </div>
                        <div className="me-skill-scores rj-tabular-nums">
                          <span>
                            Xác thực:{' '}
                            {skill.verifiedScore !== null
                              ? formatSkillScore(skill.verifiedScore)
                              : 'Chưa có'}
                          </span>
                          <span>
                            Tự đánh giá:{' '}
                            {skill.selfScore !== null
                              ? formatSkillScore(skill.selfScore)
                              : 'Chưa có'}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="rj-role-card-desc">Chưa có hồ sơ kỹ năng được ghi nhận.</p>
                )}
              </div>

              {context === 'INTERNSHIP' && (
                <div className="rj-min-w-0 rj-stack-sm">
                  <h3 className="rj-kpi-label rj-mb-0">Công việc thực tập ({contextLabel})</h3>
                  {hasTasks ? (
                    <ul className="rj-list-reset rj-stack-2">
                      {summary.internshipTasks.map((internTask) => (
                        <li
                          key={internTask.id}
                          className="rj-surface-card--inset rj-stack-xs me-summary-item"
                        >
                          <span className="me-task-title">{internTask.title}</span>
                          <span className="me-task-meta rj-tabular-nums">
                            {internTask.acceptedScore !== null
                              ? `${formatSkillScore(internTask.acceptedScore)} điểm`
                              : 'Chưa nghiệm thu'}
                            {internTask.acceptedAt
                              ? ` · ${formatAcceptedAt(internTask.acceptedAt)}`
                              : ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="rj-role-card-desc">
                      Chưa có công việc thực tập nào được ghi nhận trong đợt này.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    );
  };

  if (loading) {
    return (
      <section className="me-page" aria-busy="true" aria-label="Đang tải phiếu đánh giá">
        <ListSkeleton variant="card" count={2} label="Đang tải phiếu đánh giá" />
      </section>
    );
  }

  if (error && mode !== 'CREATE' && !evaluation) {
    return (
      <section className="me-page rj-stack-md">
        <ErrorState
          headingLevel={headingLevel}
          title="Không thể tải phiếu đánh giá"
          message={error}
        />
        <div>
          <button type="button" className="rj-btn rj-btn-secondary" onClick={onClose}>
            <Icon name="arrow-left" size={16} />
            <span>Quay lại danh sách</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="me-page me-workspace rj-stack-md" aria-labelledby="me-workspace-title">
      <header className="rj-cmd-header me-studio-header">
        <div className="me-studio-header-left">
          <button
            type="button"
            className="rj-btn rj-btn-secondary me-back-btn"
            onClick={handleRequestClose}
          >
            <Icon name="arrow-left" size={18} />
            <span>Quay lại danh sách</span>
          </button>

          <div className="rj-min-w-0">
            <div className="rj-cmd-kicker">
              <Icon name={context === 'INTERNSHIP' ? 'graduation-cap' : 'briefcase'} size={14} />
              <span>
                {context === 'INTERNSHIP' ? 'Đánh giá thực tập IOC' : 'Đánh giá phỏng vấn'} ·{' '}
                {contextLabel}
              </span>
            </div>
            <HeadingTag id="me-workspace-title" className="rj-cmd-title">
              {isReadOnly ? 'Chi tiết phiếu đánh giá' : 'Phiếu đánh giá'}: {task.fullName}
            </HeadingTag>
            <p className="rj-cmd-sub rj-tabular-nums">
              Hạn: {deadlineLabel}
              {task.email ? ` · ${task.email}` : ''}
            </p>
          </div>
        </div>

        <div className="rj-cmd-actions">
          {evaluation && (
            <span
              className={`rj-badge ${
                evaluation.status === 'SUBMITTED' || conflictLocked
                  ? 'rj-badge-success'
                  : 'rj-badge-warning'
              }`}
            >
              <Icon
                name={
                  evaluation.status === 'SUBMITTED' || conflictLocked ? 'check-circle' : 'pencil'
                }
                size={14}
              />
              <span>{evaluation.status === 'SUBMITTED' || conflictLocked ? 'Đã gửi' : 'Nháp'}</span>
            </span>
          )}

          {!isReadOnly && template && evaluation && (
            <span className="me-save-status rj-tabular-nums" aria-live="polite">
              {saving
                ? 'Đang lưu...'
                : dirty
                  ? 'Có thay đổi chưa lưu'
                  : savedLabel
                    ? `Đã lưu lúc ${savedLabel}`
                    : 'Chưa có thay đổi'}
            </span>
          )}

          <button
            type="button"
            className="rj-btn rj-btn-secondary rj-btn-icon"
            onClick={handleRequestClose}
            aria-label="Đóng phiếu đánh giá"
          >
            <Icon name="x" size={20} />
          </button>
        </div>
      </header>

      {error && (
        <div className="rj-alert rj-alert-danger rj-mb-0" role="alert">
          <Icon name="alert-circle" size={18} />
          <span>
            <span className="rj-error-state-prefix">Lỗi:</span> <span>{error}</span>
          </span>
        </div>
      )}

      <div className="me-workspace-grid">
        {!template && mode === 'CREATE' && (
          <section
            className="rj-docked-panel me-template-picker"
            aria-labelledby="me-picker-heading"
          >
            <div className="rj-docked-panel-head">
              <div>
                <SectionHeadingTag id="me-picker-heading" className="rj-docked-panel-title">
                  Chọn mẫu đánh giá
                </SectionHeadingTag>
                <p className="rj-cmd-sub">Chọn bộ tiêu chí phù hợp trước khi bắt đầu chấm điểm.</p>
              </div>
            </div>

            <div className="rj-docked-panel-body rj-stack-md">
              {templates.length === 0 ? (
                <EmptyState
                  compact
                  icon="file-check"
                  headingLevel={headingLevel === 1 ? 3 : 4}
                  title="Không có mẫu đánh giá"
                  description="Không có mẫu đánh giá phù hợp."
                />
              ) : (
                <Select
                  id="me-template-select"
                  label="Mẫu đánh giá"
                  placeholder="-- Chọn mẫu đánh giá --"
                  value={selectedTemplateId}
                  onChange={(event) => setSelectedTemplateId(event.target.value)}
                >
                  {templates.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </Select>
              )}

              <footer className="rj-row me-picker-footer">
                <button
                  type="button"
                  className="rj-btn rj-btn-secondary"
                  onClick={handleRequestClose}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="rj-btn rj-btn-primary"
                  disabled={!selectedTemplateId || creating}
                  onClick={() => void handleCreate()}
                >
                  {creating ? 'Đang tạo...' : 'Tạo phiếu'}
                </button>
              </footer>
            </div>
          </section>
        )}

        {renderCandidateSummary()}

        {template && evaluation && (
          <div className="rj-stack-md me-scoring-panel">
            <div className="rj-docked-panel rj-docked-panel-body me-workspace-meta">
              <div>
                <span>Mẫu đánh giá</span>
                <strong>{template.name}</strong>
              </div>

              <div>
                <span>Trạng thái</span>
                <strong>
                  {evaluation.status === 'SUBMITTED' || conflictLocked ? 'Đã gửi' : 'Nháp'}
                </strong>
              </div>

              {template.active === false && (
                <div>
                  <span>Lưu ý mẫu</span>
                  <strong>Mẫu đã ngừng kích hoạt (vẫn giữ dữ liệu phiếu)</strong>
                </div>
              )}
            </div>

            <section
              className="rj-docked-panel me-rubric-panel"
              aria-labelledby="me-rubric-heading"
            >
              <div className="rj-docked-panel-head">
                <SectionHeadingTag id="me-rubric-heading" className="rj-docked-panel-title">
                  Bảng tiêu chí chấm điểm
                </SectionHeadingTag>
                <span className="me-rubric-scale rj-tabular-nums">
                  Thang 0–100 · {template.criteria.length} tiêu chí
                </span>
              </div>

              <div className="me-criteria-list">
                {template.criteria.map((criterion) => {
                  const current = scores.find((item) => item.criterionId === criterion.id);
                  const currentScore = current?.score ?? null;
                  const sliderId = `criterion-slider-${criterion.id}`;
                  const numInputId = `criterion-score-${criterion.id}`;
                  const commentId = `criterion-comment-${criterion.id}`;
                  const isUnscored = currentScore === null;

                  return (
                    <article className="me-criterion" key={criterion.id}>
                      <div className="rj-row-between rj-items-start me-criterion-heading">
                        <strong>{criterion.description}</strong>
                        <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                          Trọng số: {criterion.weight}%
                        </span>
                      </div>

                      <div className="me-score-row">
                        <label htmlFor={numInputId} className="me-score-label">
                          Điểm
                        </label>
                        <span aria-hidden="true">:</span>{' '}
                        <span className="me-score-value-text rj-tabular-nums">
                          {isUnscored ? 'Chưa chấm' : `${currentScore} / 100`}
                        </span>
                      </div>

                      {missingCriteriaNotice &&
                        missingCriteriaNotice.firstCriterionId === criterion.id && (
                          <div
                            ref={missingAlertRef}
                            className="rj-alert rj-alert-danger me-criterion-alert"
                            role="alert"
                          >
                            <Icon name="alert-circle" size={18} />
                            <span>{missingCriteriaNotice.message}</span>
                          </div>
                        )}

                      <div className="me-score-controls">
                        <input
                          id={sliderId}
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={currentScore ?? 0}
                          disabled={isReadOnly}
                          className={`me-score-slider${isUnscored ? ' is-unscored' : ''}`}
                          aria-label={`Thanh trượt điểm ${criterion.description}`}
                          aria-valuetext={isUnscored ? 'Chưa chấm' : `${currentScore} trên 100`}
                          onChange={(event) =>
                            handleScoreChange(criterion.id, Number(event.target.value))
                          }
                          onKeyDown={(event) => {
                            if (
                              !isReadOnly &&
                              isUnscored &&
                              (event.key === 'Home' ||
                                event.key === '0' ||
                                event.key === 'ArrowLeft' ||
                                event.key === 'ArrowDown' ||
                                event.key === 'PageDown')
                            ) {
                              event.preventDefault();
                              handleScoreChange(criterion.id, 0);
                            }
                          }}
                          onPointerUp={(event) => {
                            if (
                              !isReadOnly &&
                              isUnscored &&
                              Number(event.currentTarget.value) === 0
                            ) {
                              handleScoreChange(criterion.id, 0);
                            }
                          }}
                          onClick={(event) => {
                            if (
                              !isReadOnly &&
                              isUnscored &&
                              Number(event.currentTarget.value) === 0
                            ) {
                              handleScoreChange(criterion.id, 0);
                            }
                          }}
                          onBlur={() => void flushSaves()}
                        />

                        <input
                          ref={(el) => {
                            if (el) {
                              scoreInputRefs.current.set(criterion.id, el);
                            } else {
                              scoreInputRefs.current.delete(criterion.id);
                            }
                          }}
                          id={numInputId}
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={100}
                          step={1}
                          disabled={isReadOnly}
                          className="rj-input me-score-number rj-tabular-nums"
                          value={currentScore === null ? '' : String(currentScore)}
                          placeholder="Chưa chấm"
                          aria-label={`Điểm ${criterion.description}`}
                          onKeyDown={(event) => {
                            if (
                              !event.ctrlKey &&
                              !event.metaKey &&
                              !event.altKey &&
                              ['e', 'E', '+', '-', '.', ','].includes(event.key)
                            ) {
                              event.preventDefault();
                            }
                          }}
                          onChange={(event) => {
                            if (event.target.validity?.badInput) {
                              return;
                            }
                            const raw = event.target.value.trim();
                            if (raw === '') {
                              handleScoreChange(criterion.id, null);
                              return;
                            }
                            const parsed = Number(raw);
                            if (!Number.isFinite(parsed)) {
                              return;
                            }
                            const clamped = Math.max(0, Math.min(100, Math.round(parsed)));
                            handleScoreChange(criterion.id, clamped);
                          }}
                          onBlur={(event) => {
                            if (event.currentTarget.validity?.badInput) {
                              event.currentTarget.value =
                                currentScore === null ? '' : String(currentScore);
                            }
                            void flushSaves();
                          }}
                        />
                      </div>

                      <label htmlFor={commentId} className="me-field-label">
                        Nhận xét
                      </label>

                      <textarea
                        id={commentId}
                        className="rj-input me-textarea"
                        aria-label={`Nhận xét (${criterion.description})`}
                        value={current?.comment ?? ''}
                        disabled={isReadOnly}
                        maxLength={2000}
                        rows={3}
                        onChange={(event) => handleCommentChange(criterion.id, event.target.value)}
                        onBlur={() => void flushSaves()}
                      />
                    </article>
                  );
                })}
              </div>

              <div className="me-overall-comment">
                <label htmlFor="me-overall-comment" className="me-field-label">
                  Nhận xét chung
                </label>

                <textarea
                  id="me-overall-comment"
                  className="rj-input me-textarea"
                  value={overallComment}
                  disabled={isReadOnly}
                  maxLength={5000}
                  rows={4}
                  onChange={(event) => handleOverallCommentChange(event.target.value)}
                  onBlur={() => void flushSaves()}
                />
              </div>
            </section>

            {!isReadOnly && saveError && (
              <div className="me-save-error">
                <div className="rj-alert rj-alert-danger rj-row rj-mb-0" role="alert">
                  <Icon name="alert-circle" size={18} />
                  <span className="rj-flex-1">
                    <span className="rj-error-state-prefix">Lỗi:</span> <span>{saveError}</span>
                  </span>
                  <button
                    type="button"
                    className="rj-btn rj-btn-secondary rj-btn-sm me-save-retry-btn"
                    disabled={saving}
                    onClick={handleManualRetrySave}
                  >
                    <Icon name="refresh" size={16} />
                    <span>Thử lại</span>
                  </button>
                </div>
              </div>
            )}

            <footer className="rj-sticky-bar me-workspace-footer">
              <span className="me-footer-hint">
                {isReadOnly
                  ? 'Phiếu đã gửi chỉ hỗ trợ chế độ xem.'
                  : 'Dữ liệu nháp tự động lưu định kỳ mỗi 30 giây.'}
              </span>
              <div className="rj-row me-footer-actions">
                <button
                  type="button"
                  className="rj-btn rj-btn-secondary"
                  onClick={handleRequestClose}
                >
                  Đóng
                </button>

                {!isReadOnly && (
                  <>
                    <button
                      type="button"
                      className="rj-btn rj-btn-secondary"
                      disabled={saving || !dirty}
                      onClick={handleManualRetrySave}
                    >
                      Lưu nháp
                    </button>

                    <button
                      type="button"
                      className="rj-btn rj-btn-primary"
                      disabled={submitting}
                      onClick={handleRequestSubmit}
                    >
                      Gửi phiếu
                    </button>
                  </>
                )}
              </div>
            </footer>
          </div>
        )}
      </div>

      {showSubmitConfirm && (
        <SubmitConfirmModal
          submitting={submitting}
          onCancel={() => setShowSubmitConfirm(false)}
          onConfirm={() => void handleSubmit()}
        />
      )}

      {showStandaloneLeave && (
        <StandaloneLeaveModal
          onStay={() => setShowStandaloneLeave(false)}
          onLeave={() => {
            syncDirtyState(false);
            setShowStandaloneLeave(false);
            onClose();
          }}
        />
      )}
    </section>
  );
};
