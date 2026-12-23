import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiError } from '../../../shared/api/auth';
import { UserAvatar } from '../../../shared/components/Avatar';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { Pagination } from '../../../shared/components/Pagination';
import { SectionTitle } from '../../../shared/components/SectionTitle';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { formatDisplayDate, formatDisplayDateRange } from '../../../shared/utils/dateFormat';
import { handleDialogTabTrap } from '../../../shared/utils/dialogFocusUtils';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  approveStaffProfile,
  editStaffSelfDeclared,
  fetchStaffPreview,
  fetchStaffQueue,
  mapStaffReviewError,
  rejectStaffProfile,
} from '../api/staffProfileReviewApi';
import type {
  StaffProfileEditField,
  StaffProfilePage,
  StaffProfilePreview,
  StaffSelfDeclaredPayload,
} from '../api/staffProfileReviewTypes';

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;
const MAX_HEADLINE_LENGTH = 200;
const MAX_SUMMARY_LENGTH = 2000;
const MAX_REASON_LENGTH = 500;
const DECIMAL_SCORE_PATTERN = /^-?\d+(?:\.\d+)?$/;

const VN_DATE_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const VISIBILITY_LABELS: Readonly<Record<string, string>> = {
  PRIVATE: 'Riêng tư',
  PENDING: 'Đang chờ duyệt',
  PUBLIC: 'Đã công khai',
  REJECTED: 'Bị trả lại',
};

const VISIBILITY_BADGE_CLASSES: Readonly<Record<string, string>> = {
  PRIVATE: 'rj-badge rj-badge-neutral',
  PENDING: 'rj-badge rj-badge-warning',
  PUBLIC: 'rj-badge rj-badge-success',
  REJECTED: 'rj-badge rj-badge-error',
};

const GENDER_LABELS: Readonly<Record<string, string>> = {
  MALE: 'Nam',
  FEMALE: 'Nữ',
  OTHER: 'Khác',
};

const EDIT_FIELD_LABELS: Readonly<Record<StaffProfileEditField, string>> = {
  HEADLINE: 'Tiêu đề nghề nghiệp',
  SUMMARY: 'Giới thiệu bản thân',
  SELF_SKILL: 'Kỹ năng tự khai',
};

function formatDateTime(iso: string | null): string {
  if (!iso) {
    return '—';
  }
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : VN_DATE_TIME.format(date);
}

function formatVisibilityLabel(visibility: string): string {
  return VISIBILITY_LABELS[visibility] ?? 'Không xác định';
}

function formatGenderLabel(gender: string | null): string {
  if (!gender) {
    return 'Chưa cập nhật';
  }
  return GENDER_LABELS[gender.trim().toUpperCase()] ?? 'Chưa cập nhật';
}

function formatCandidateName(fullName: string | null, userId: number): string {
  const trimmed = fullName?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : `Ứng viên #${userId}`;
}

function isAbort(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

function isConflictError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 409;
}

type DialogState =
  | { readonly kind: 'none' }
  | { readonly kind: 'reject'; readonly userId: number; readonly triggerEl: HTMLElement | null }
  | {
      readonly kind: 'edit';
      readonly userId: number;
      readonly field: StaffProfileEditField;
      readonly initialValue: string;
      readonly skillId?: number;
      readonly skillName?: string;
      readonly triggerEl: HTMLElement | null;
    };

interface Feedback {
  readonly kind: 'success' | 'error';
  readonly message: string;
}

interface StaffReviewActionDialogProps {
  readonly dialog: Exclude<DialogState, { readonly kind: 'none' }>;
  readonly busy: boolean;
  readonly shouldSuppressFocusRestore: () => boolean;
  readonly onClose: () => void;
  readonly onSubmitReject: (targetUserId: number, reason: string) => Promise<string | null>;
  readonly onSubmitEdit: (
    targetUserId: number,
    payload: StaffSelfDeclaredPayload,
  ) => Promise<string | null>;
}

const StaffReviewActionDialogContent: React.FC<StaffReviewActionDialogProps> = ({
  dialog,
  busy,
  shouldSuppressFocusRestore,
  onClose,
  onSubmitReject,
  onSubmitEdit,
}) => {
  const titleId = useId();
  const subtitleId = useId();
  const valueId = useId();
  const valueErrorId = useId();
  const reasonId = useId();
  const reasonErrorId = useId();

  const [valueInput, setValueInput] = useState<string>(() =>
    dialog.kind === 'edit' ? dialog.initialValue : '',
  );
  const [reasonInput, setReasonInput] = useState<string>('');
  const [valueError, setValueError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const valueRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const reasonRef = useRef<HTMLTextAreaElement | null>(null);
  const busyRef = useRef(busy);
  const skipFocusRestoreRef = useRef(false);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  useScrollLock(true);

  useLayoutEffect(() => {
    const triggerEl = dialog.triggerEl;
    if (dialog.kind === 'edit' && valueRef.current) {
      valueRef.current.focus();
    } else {
      reasonRef.current?.focus();
    }

    return () => {
      if (skipFocusRestoreRef.current || shouldSuppressFocusRestore()) {
        return;
      }
      if (
        triggerEl &&
        document.contains(triggerEl) &&
        !('disabled' in triggerEl && Boolean((triggerEl as HTMLButtonElement).disabled))
      ) {
        triggerEl.focus();
      }
    };
  }, [dialog, shouldSuppressFocusRestore]);

  const handleRequestClose = useCallback(() => {
    if (busyRef.current) {
      return;
    }
    onClose();
  }, [onClose]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        if (!busyRef.current) {
          event.preventDefault();
          handleRequestClose();
        }
        return;
      }
      handleDialogTabTrap(event, dialogRef.current);
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleRequestClose]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busyRef.current) {
      return;
    }

    let nextValueError: string | null = null;
    const trimmedValue = valueInput.trim();

    if (dialog.kind === 'edit') {
      if (dialog.field === 'HEADLINE' && trimmedValue.length > MAX_HEADLINE_LENGTH) {
        nextValueError = 'Tiêu đề nghề nghiệp không được vượt quá 200 ký tự.';
      } else if (dialog.field === 'SUMMARY' && trimmedValue.length > MAX_SUMMARY_LENGTH) {
        nextValueError = 'Giới thiệu bản thân không được vượt quá 2000 ký tự.';
      } else if (dialog.field === 'SELF_SKILL') {
        if (!trimmedValue || !DECIMAL_SCORE_PATTERN.test(trimmedValue)) {
          nextValueError = 'Điểm tự khai phải từ 0 đến 100.';
        } else {
          const parsed = Number(trimmedValue);
          if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
            nextValueError = 'Điểm tự khai phải từ 0 đến 100.';
          }
        }
      }
    }

    const trimmedReason = reasonInput.trim();
    let nextReasonError: string | null = null;
    if (!trimmedReason) {
      nextReasonError = 'Vui lòng nhập lý do.';
    } else if (trimmedReason.length > MAX_REASON_LENGTH) {
      nextReasonError = 'Lý do không được vượt quá 500 ký tự.';
    }

    setValueError(nextValueError);
    setReasonError(nextReasonError);
    setSubmitError(null);

    if (nextValueError || nextReasonError) {
      return;
    }

    if (dialog.kind === 'reject') {
      // Do not restore focus to the unmounted preview reject button when advancing to the next candidate.
      skipFocusRestoreRef.current = true;
      const errMsg = await onSubmitReject(dialog.userId, trimmedReason);
      if (errMsg) {
        skipFocusRestoreRef.current = false;
        setSubmitError(errMsg);
      }
      return;
    }

    const errMsg = await onSubmitEdit(dialog.userId, {
      field: dialog.field,
      value: trimmedValue,
      reason: trimmedReason,
      ...(dialog.skillId !== undefined ? { skillId: dialog.skillId } : {}),
    });
    if (errMsg) {
      setSubmitError(errMsg);
    }
  };

  const title =
    dialog.kind === 'reject'
      ? 'Trả lại hồ sơ'
      : dialog.field === 'HEADLINE'
        ? 'Sửa tiêu đề nghề nghiệp'
        : dialog.field === 'SELF_SKILL'
          ? `Sửa điểm tự khai${dialog.skillName ? ` · ${dialog.skillName}` : ''}`
          : 'Sửa giới thiệu bản thân';

  const subtitle =
    dialog.kind === 'edit'
      ? 'Chỉ sửa phần ứng viên tự khai; điểm đã xác thực không thay đổi.'
      : 'Hồ sơ sẽ chuyển về trạng thái bị trả lại và ứng viên sẽ thấy lý do này.';

  const tree = (
    <div
      className="rj-dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) {
          handleRequestClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitleId}
        className="rj-dialog"
      >
        <div className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <h2 id={titleId} className="rj-dialog-title">
              {title}
            </h2>
            <p id={subtitleId} className="rj-dialog-subtitle">
              {subtitle}
            </p>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-dialog-close"
            onClick={handleRequestClose}
            disabled={busy}
            aria-label="Đóng hộp thoại"
          >
            <Icon name="x" size={20} />
          </button>
        </div>

        <form className="rj-dialog-body" onSubmit={(event) => void handleSubmit(event)} noValidate>
          {submitError && (
            <div className="rj-alert rj-alert-danger rj-mb-0" role="alert">
              <Icon name="alert-circle" size={18} />
              <span>
                <span className="rj-error-state-prefix">Lỗi:</span> {submitError}
              </span>
            </div>
          )}

          {dialog.kind === 'edit' && (
            <div className="rj-form-group">
              <label htmlFor={valueId} className="rj-label">
                <span>
                  Nội dung mới
                  {dialog.field === 'SELF_SKILL' ? ' (điểm 0–100)' : ''}
                </span>
              </label>
              {dialog.field === 'SUMMARY' ? (
                <textarea
                  id={valueId}
                  ref={(node) => {
                    valueRef.current = node;
                  }}
                  className="rj-input hs-textarea"
                  value={valueInput}
                  disabled={busy}
                  onChange={(event) => {
                    setValueInput(event.target.value);
                    if (valueError) {
                      setValueError(null);
                    }
                  }}
                  aria-invalid={valueError ? 'true' : undefined}
                  aria-describedby={valueError ? valueErrorId : undefined}
                  placeholder="Nhập nội dung mới"
                />
              ) : (
                <input
                  id={valueId}
                  ref={(node) => {
                    valueRef.current = node;
                  }}
                  type={dialog.field === 'SELF_SKILL' ? 'number' : 'text'}
                  min={dialog.field === 'SELF_SKILL' ? 0 : undefined}
                  max={dialog.field === 'SELF_SKILL' ? 100 : undefined}
                  step={dialog.field === 'SELF_SKILL' ? '0.01' : undefined}
                  className={
                    dialog.field === 'SELF_SKILL' ? 'rj-input rj-tabular-nums' : 'rj-input'
                  }
                  value={valueInput}
                  disabled={busy}
                  onChange={(event) => {
                    setValueInput(event.target.value);
                    if (valueError) {
                      setValueError(null);
                    }
                  }}
                  aria-invalid={valueError ? 'true' : undefined}
                  aria-describedby={valueError ? valueErrorId : undefined}
                  placeholder={
                    dialog.field === 'SELF_SKILL'
                      ? 'Nhập điểm tự khai từ 0 đến 100'
                      : 'Nhập tiêu đề nghề nghiệp mới'
                  }
                />
              )}
              {valueError && (
                <p id={valueErrorId} className="rj-field-error" aria-live="polite">
                  <Icon name="alert-circle" size={14} />
                  <span className="rj-error-state-prefix">Lỗi:</span> <span>{valueError}</span>
                </p>
              )}
            </div>
          )}

          <div className="rj-form-group">
            <label htmlFor={reasonId} className="rj-label">
              <span>
                Lý do <span aria-hidden="true">*</span>
              </span>
              <span className="rj-form-hint rj-tabular-nums">
                {reasonInput.trim().length}/{MAX_REASON_LENGTH} ký tự
              </span>
            </label>
            <textarea
              id={reasonId}
              ref={reasonRef}
              className="rj-input hs-textarea"
              value={reasonInput}
              disabled={busy}
              onChange={(event) => {
                setReasonInput(event.target.value);
                if (reasonError) {
                  setReasonError(null);
                }
              }}
              aria-invalid={reasonError ? 'true' : undefined}
              aria-describedby={reasonError ? reasonErrorId : undefined}
              placeholder="Nhập lý do bắt buộc"
            />
            {reasonError && (
              <p id={reasonErrorId} className="rj-field-error" aria-live="polite">
                <Icon name="alert-circle" size={14} />
                <span className="rj-error-state-prefix">Lỗi:</span> <span>{reasonError}</span>
              </p>
            )}
          </div>

          <div className="rj-dialog-actions">
            <button
              type="button"
              className="rj-btn rj-btn-secondary"
              disabled={busy}
              onClick={handleRequestClose}
            >
              <Icon name="x" size={16} />
              <span>Hủy</span>
            </button>
            <button type="submit" className="rj-btn rj-btn-primary" disabled={busy}>
              <Icon name="check" size={16} />
              <span>{busy ? 'Đang xử lý...' : 'Xác nhận'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return null;
  }
  return createPortal(tree, document.body);
};

/** HS-06 staff review queue + recruiter-identical preview with approve/reject/correct actions. */
export const StaffProfileReviewPage: React.FC = () => {
  const searchId = useId();
  const classId = useId();
  const courseId = useId();

  const [queue, setQueue] = useState<StaffProfilePage | null>(null);
  const [queueLoading, setQueueLoading] = useState(true);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [classCode, setClassCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [appliedFilters, setAppliedFilters] = useState({
    q: '',
    classCode: '',
    courseName: '',
  });

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [preview, setPreview] = useState<StaffProfilePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [dialog, setDialog] = useState<DialogState>({ kind: 'none' });
  const [dialogSeq, setDialogSeq] = useState(0);

  const queueAbortRef = useRef<AbortController | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);
  const selectedIdRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const isMountedRef = useRef(true);
  const feedbackRef = useRef<HTMLDivElement | null>(null);
  const shouldFocusFeedbackRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      inFlightRef.current = false;
    };
  }, []);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    if (shouldFocusFeedbackRef.current && feedback && feedbackRef.current) {
      shouldFocusFeedbackRef.current = false;
      feedbackRef.current.focus();
    }
  }, [feedback]);

  // Debounced server-side queue filters (q, classCode, courseName); also applied immediately on submit.
  useEffect(() => {
    const nextQ = searchInput.trim();
    const nextClass = classCode.trim();
    const nextCourse = courseName.trim();
    if (
      nextQ === appliedFilters.q &&
      nextClass === appliedFilters.classCode &&
      nextCourse === appliedFilters.courseName
    ) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setAppliedFilters({ q: nextQ, classCode: nextClass, courseName: nextCourse });
      setPageNumber(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput, classCode, courseName, appliedFilters]);

  const loadQueue = useCallback(
    async (
      signal?: AbortSignal,
      preferredSelectedId?: number | null,
      filtersOverride?: {
        readonly q: string;
        readonly classCode: string;
        readonly courseName: string;
      },
    ): Promise<number | null | undefined> => {
      setQueueLoading(true);
      setQueueError(null);
      setPreviewError(null);
      const effectiveFilters = filtersOverride ?? appliedFilters;
      try {
        const data = await fetchStaffQueue(
          {
            page: pageNumber,
            size: PAGE_SIZE,
            q: effectiveFilters.q || undefined,
            classCode: effectiveFilters.classCode || undefined,
            courseName: effectiveFilters.courseName || undefined,
          },
          signal,
        );
        if (!signal?.aborted && isMountedRef.current) {
          // Clamp back to the last valid page when the final item on page >= 2 is decided.
          if (data.items.length === 0 && data.totalPages > 0 && pageNumber > data.totalPages) {
            setPageNumber(data.totalPages);
            return undefined;
          }
          setQueue(data);
          const currentSelected = selectedIdRef.current;
          let nextSelectedId: number | null;
          if (preferredSelectedId !== undefined) {
            nextSelectedId =
              preferredSelectedId !== null &&
              data.items.some((item) => item.userId === preferredSelectedId)
                ? preferredSelectedId
                : (data.items[0]?.userId ?? null);
          } else if (
            currentSelected !== null &&
            data.items.some((item) => item.userId === currentSelected)
          ) {
            nextSelectedId = currentSelected;
          } else {
            nextSelectedId = data.items[0]?.userId ?? null;
          }
          selectedIdRef.current = nextSelectedId;
          setSelectedId(nextSelectedId);
          if (nextSelectedId === null) {
            // Clear stale preview synchronously when the queue becomes empty so no outdated profile lingers.
            previewAbortRef.current?.abort();
            setPreview(null);
            setPreviewError(null);
            setPreviewLoading(false);
          }
          return nextSelectedId;
        }
      } catch (err: unknown) {
        if (!signal?.aborted && !isAbort(err) && isMountedRef.current) {
          setQueueError(mapStaffReviewError(err) || 'Không tải được hàng chờ duyệt hồ sơ.');
        }
      } finally {
        if (!signal?.aborted && isMountedRef.current) {
          setQueueLoading(false);
        }
      }
      return undefined;
    },
    [pageNumber, appliedFilters],
  );

  useEffect(() => {
    queueAbortRef.current?.abort();
    const controller = new AbortController();
    queueAbortRef.current = controller;
    const run = async () => {
      await loadQueue(controller.signal);
    };
    void run();
    return () => controller.abort();
  }, [loadQueue]);

  const loadPreview = useCallback(async (userId: number, signal?: AbortSignal) => {
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const data = await fetchStaffPreview(userId, signal);
      if (!signal?.aborted && isMountedRef.current) {
        setPreview(data);
      }
    } catch (err: unknown) {
      if (!signal?.aborted && !isAbort(err) && isMountedRef.current) {
        setPreviewError(mapStaffReviewError(err) || 'Không tải được bản xem trước hồ sơ.');
        setPreview(null);
      }
    } finally {
      if (!signal?.aborted && isMountedRef.current) {
        setPreviewLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (selectedId === null) {
      previewAbortRef.current?.abort();
      return undefined;
    }
    previewAbortRef.current?.abort();
    const controller = new AbortController();
    previewAbortRef.current = controller;
    const run = async () => {
      await loadPreview(selectedId, controller.signal);
    };
    void run();
    return () => controller.abort();
  }, [selectedId, loadPreview]);

  const nextPreferredAfter = useCallback(
    (decidedId: number): number | null => {
      const list = queue?.items ?? [];
      const index = list.findIndex((item) => item.userId === decidedId);
      if (index >= 0 && list[index + 1]) {
        return list[index + 1].userId;
      }
      return list.find((item) => item.userId !== decidedId)?.userId ?? null;
    },
    [queue],
  );

  const refreshAfterDecision = useCallback(
    async (decidedId: number) => {
      const preferredId = nextPreferredAfter(decidedId);
      setPreview(null);
      await loadQueue(undefined, preferredId);
    },
    [loadQueue, nextPreferredAfter],
  );

  const openDialog = (next: Exclude<DialogState, { readonly kind: 'none' }>) => {
    if (inFlightRef.current) {
      return;
    }
    setDialogSeq((seq) => seq + 1);
    setDialog(next);
  };

  const shouldSuppressFocusRestore = useCallback(() => shouldFocusFeedbackRef.current, []);

  const closeDialog = useCallback(() => {
    if (inFlightRef.current) {
      return;
    }
    setDialog({ kind: 'none' });
  }, []);

  const handleApprove = async () => {
    if (selectedId === null || inFlightRef.current) {
      return;
    }
    inFlightRef.current = true;
    setBusy(true);
    setFeedback(null);
    const targetId = selectedId;
    try {
      await approveStaffProfile(targetId);
      if (!isMountedRef.current) {
        return;
      }
      shouldFocusFeedbackRef.current = true;
      setFeedback({ kind: 'success', message: 'Đã duyệt hồ sơ. Chuyển sang hồ sơ kế tiếp.' });
      await refreshAfterDecision(targetId);
    } catch (err: unknown) {
      if (!isMountedRef.current) {
        return;
      }
      shouldFocusFeedbackRef.current = true;
      setFeedback({
        kind: 'error',
        message: mapStaffReviewError(err) || 'Duyệt hồ sơ không thành công.',
      });
      if (isConflictError(err)) {
        await loadQueue();
      }
    } finally {
      inFlightRef.current = false;
      if (isMountedRef.current) {
        setBusy(false);
      }
    }
  };

  const handleSubmitReject = async (targetId: number, reason: string): Promise<string | null> => {
    if (inFlightRef.current) {
      return null;
    }
    inFlightRef.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      await rejectStaffProfile(targetId, reason);
      if (!isMountedRef.current) {
        return null;
      }
      shouldFocusFeedbackRef.current = true;
      setFeedback({ kind: 'success', message: 'Đã trả lại hồ sơ kèm lý do.' });
      setDialog({ kind: 'none' });
      await refreshAfterDecision(targetId);
      return null;
    } catch (err: unknown) {
      if (!isMountedRef.current) {
        return null;
      }
      if (isConflictError(err)) {
        shouldFocusFeedbackRef.current = true;
        setFeedback({
          kind: 'error',
          message:
            mapStaffReviewError(err) ||
            'Trạng thái hồ sơ đã thay đổi. Hệ thống đã tải lại hàng chờ mới nhất.',
        });
        setDialog({ kind: 'none' });
        await loadQueue();
        return null;
      }
      return mapStaffReviewError(err) || 'Trả lại hồ sơ không thành công. Vui lòng thử lại.';
    } finally {
      inFlightRef.current = false;
      if (isMountedRef.current) {
        setBusy(false);
      }
    }
  };

  const handleSubmitEdit = async (
    targetId: number,
    payload: StaffSelfDeclaredPayload,
  ): Promise<string | null> => {
    if (inFlightRef.current) {
      return null;
    }
    inFlightRef.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await editStaffSelfDeclared(targetId, payload);
      if (!isMountedRef.current) {
        return null;
      }
      setPreview(updated);
      setFeedback({ kind: 'success', message: 'Đã sửa phần tự khai và ghi lịch sử sửa.' });
      setDialog({ kind: 'none' });
      return null;
    } catch (err: unknown) {
      if (!isMountedRef.current) {
        return null;
      }
      if (isConflictError(err)) {
        shouldFocusFeedbackRef.current = true;
        setFeedback({
          kind: 'error',
          message:
            mapStaffReviewError(err) ||
            'Trạng thái hồ sơ đã thay đổi. Hệ thống đã tải lại hàng chờ mới nhất.',
        });
        setDialog({ kind: 'none' });
        const nextSelectedId = await loadQueue();
        if (nextSelectedId === targetId && isMountedRef.current) {
          await loadPreview(targetId);
        }
        return null;
      }
      return mapStaffReviewError(err) || 'Sửa phần tự khai không thành công. Vui lòng thử lại.';
    } finally {
      inFlightRef.current = false;
      if (isMountedRef.current) {
        setBusy(false);
      }
    }
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setClassCode('');
    setCourseName('');
    setAppliedFilters({ q: '', classCode: '', courseName: '' });
    setPageNumber(1);
  };

  const items = queue?.items ?? [];
  const hasActiveFilters = Boolean(searchInput.trim() || classCode.trim() || courseName.trim());

  return (
    <RoleHomeLayout
      roleTitle="Nhân viên"
      roleBadgeClass="rj-role-staff"
      roleIcon="briefcase"
      density="dense"
      hideAccountCard
    >
      <section className="rj-stack-md rj-page" aria-labelledby="spr-heading">
        <header className="rj-cmd-header">
          <div className="rj-cmd-header-main">
            <span className="rj-cmd-kicker">Quản trị hồ sơ</span>
            <h1 id="spr-heading" className="rj-cmd-title">
              Duyệt hồ sơ
            </h1>
            <p className="rj-cmd-sub">
              Hàng chờ hồ sơ chờ duyệt, gửi sớm nhất lên đầu. Xem trước đúng những gì nhà tuyển dụng
              sẽ thấy; thông tin liên hệ luôn được che.
            </p>
          </div>
          <div className="rj-cmd-actions">
            <span className="rj-role-badge rj-role-staff">Nhân viên</span>
            {queue && (
              <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                {queue.totalItems} hồ sơ chờ duyệt
              </span>
            )}
          </div>
        </header>

        {feedback && (
          <div
            ref={feedbackRef}
            tabIndex={-1}
            role={feedback.kind === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            className={
              feedback.kind === 'error'
                ? 'rj-alert rj-alert-danger rj-mb-0'
                : 'rj-alert rj-alert-success rj-mb-0'
            }
          >
            <Icon name={feedback.kind === 'error' ? 'alert-circle' : 'check-circle'} size={18} />
            <span>
              {feedback.kind === 'error' ? (
                <>
                  <span className="rj-error-state-prefix">Lỗi:</span> {feedback.message}
                </>
              ) : (
                feedback.message
              )}
            </span>
          </div>
        )}

        <section className="rj-docked-panel" aria-labelledby="spr-queue-heading">
          <div className="rj-docked-panel-head">
            <SectionTitle
              id="spr-queue-heading"
              title="Hồ sơ chờ duyệt"
              count={queue?.totalItems}
              headingLevel={2}
              className="rj-mb-0"
            />
          </div>

          <form
            className="rj-docked-toolbar"
            aria-label="Lọc hàng chờ duyệt hồ sơ"
            onSubmit={(event) => {
              event.preventDefault();
              if (queueLoading) {
                return;
              }
              const nextFilters = {
                q: searchInput.trim(),
                classCode: classCode.trim(),
                courseName: courseName.trim(),
              };
              const unchanged =
                nextFilters.q === appliedFilters.q &&
                nextFilters.classCode === appliedFilters.classCode &&
                nextFilters.courseName === appliedFilters.courseName &&
                pageNumber === 1;
              setAppliedFilters(nextFilters);
              setPageNumber(1);
              if (unchanged) {
                void loadQueue(undefined, undefined, nextFilters);
              }
            }}
          >
            <div className="rj-form-group rj-flex-1">
              <label htmlFor={searchId} className="rj-label">
                Tìm theo tên
              </label>
              <input
                id={searchId}
                className="rj-input"
                type="search"
                value={searchInput}
                onChange={(event) => {
                  setSearchInput(event.target.value);
                }}
                placeholder="Nhập họ tên ứng viên"
              />
            </div>

            <div className="rj-form-group">
              <label htmlFor={classId} className="rj-label">
                Lớp
              </label>
              <input
                id={classId}
                className="rj-input"
                type="text"
                value={classCode}
                onChange={(event) => {
                  setClassCode(event.target.value);
                }}
                placeholder="KS25-CNTT1"
              />
            </div>

            <div className="rj-form-group">
              <label htmlFor={courseId} className="rj-label">
                Khoá
              </label>
              <input
                id={courseId}
                className="rj-input"
                type="text"
                value={courseName}
                onChange={(event) => {
                  setCourseName(event.target.value);
                }}
                placeholder="K25"
              />
            </div>

            <div className="rj-row">
              <button type="submit" className="rj-btn rj-btn-primary" disabled={queueLoading}>
                <Icon name="search" size={16} />
                <span>Lọc</span>
              </button>
              {hasActiveFilters && (
                <button
                  type="button"
                  className="rj-btn rj-btn-secondary"
                  disabled={queueLoading}
                  onClick={handleResetFilters}
                >
                  Đặt lại
                </button>
              )}
            </div>
          </form>

          <div className="rj-docked-panel-body">
            {queueLoading && (
              <ListSkeleton
                variant="table-row"
                columns={6}
                count={4}
                label="Đang tải hàng chờ duyệt hồ sơ..."
              />
            )}

            {!queueLoading && queueError && (
              <ErrorState
                headingLevel="none"
                message={queueError}
                onRetry={() => void loadQueue()}
              />
            )}

            {!queueLoading && !queueError && queue && items.length === 0 && (
              <EmptyState
                icon="user-check"
                headingLevel={3}
                title="Hàng chờ trống"
                description={
                  hasActiveFilters
                    ? 'Không tìm thấy hồ sơ chờ duyệt phù hợp với bộ lọc hiện tại.'
                    : 'Chưa có hồ sơ nào đang chờ duyệt.'
                }
                action={
                  hasActiveFilters ? (
                    <button
                      type="button"
                      className="rj-btn rj-btn-secondary"
                      onClick={handleResetFilters}
                    >
                      Xóa bộ lọc
                    </button>
                  ) : undefined
                }
              />
            )}

            {!queueLoading && !queueError && queue && items.length > 0 && (
              <>
                <div className="rj-table-wrap">
                  <table className="rj-data-table">
                    <thead>
                      <tr>
                        <th scope="col">Ứng viên</th>
                        <th scope="col">Lớp</th>
                        <th scope="col">Khoá</th>
                        <th scope="col">Ngày gửi</th>
                        <th scope="col" className="is-numeric">
                          Số lần bị trả lại
                        </th>
                        <th scope="col">Xem trước</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item) => {
                        const isSelected = item.userId === selectedId;
                        return (
                          <tr key={item.userId}>
                            <td>{formatCandidateName(item.fullName, item.userId)}</td>
                            <td>{item.classCode ?? '—'}</td>
                            <td>{item.courseName ?? '—'}</td>
                            <td className="rj-tabular-nums">{formatDateTime(item.submittedAt)}</td>
                            <td className="is-numeric rj-tabular-nums">{item.rejectedTimes}</td>
                            <td>
                              <button
                                type="button"
                                className={
                                  isSelected
                                    ? 'rj-btn rj-btn-primary rj-btn-sm'
                                    : 'rj-btn rj-btn-secondary rj-btn-sm'
                                }
                                onClick={() => {
                                  selectedIdRef.current = item.userId;
                                  setSelectedId(item.userId);
                                }}
                                aria-pressed={isSelected}
                              >
                                Xem hồ sơ
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <Pagination
                  currentPage={queue.page}
                  totalPages={queue.totalPages}
                  totalItems={queue.totalItems}
                  disabled={queueLoading}
                  ariaLabel="Phân trang hàng chờ"
                  onPageChange={(page) => setPageNumber(page)}
                />
              </>
            )}
          </div>
        </section>

        <section aria-labelledby="spr-preview-heading" className="rj-stack-md">
          <SectionTitle
            id="spr-preview-heading"
            title="Xem trước như nhà tuyển dụng"
            subtitle="Hiển thị đúng dữ liệu doanh nghiệp được phép xem; thông tin liên hệ luôn được che."
            headingLevel={2}
            className="rj-mb-0"
          />

          {selectedId === null && !queueLoading && (
            <EmptyState
              icon="user-check"
              headingLevel={3}
              title="Chưa chọn hồ sơ"
              description="Chọn một hồ sơ trong hàng chờ để xem trước và thực hiện duyệt."
            />
          )}

          {selectedId !== null && previewLoading && (
            <ListSkeleton variant="card" count={2} label="Đang tải bản xem trước..." />
          )}

          {selectedId !== null && !previewLoading && previewError && (
            <ErrorState
              headingLevel="none"
              message={previewError}
              onRetry={() => void loadPreview(selectedId)}
            />
          )}

          {selectedId !== null &&
            !previewLoading &&
            !previewError &&
            preview &&
            preview.userId === selectedId && (
              <div className="rj-split-console rj-split-62-38">
                <article className="rj-surface-card rj-stack-md">
                  <div className="rj-row-between rj-items-start">
                    <div className="rj-row-start rj-flex-1 rj-min-w-0">
                      <UserAvatar
                        name={formatCandidateName(preview.fullName, preview.userId)}
                        avatarUrl={preview.avatarUrl}
                        size="md"
                      />
                      <div className="rj-stack-xs rj-min-w-0">
                        <h3 className="rj-section-title-heading">
                          {formatCandidateName(preview.fullName, preview.userId)}
                        </h3>
                        <p className="rj-section-title-subtitle">
                          {preview.headline?.trim() || 'Chưa có tiêu đề nghề nghiệp'}
                        </p>
                      </div>
                    </div>
                    <span
                      className={
                        VISIBILITY_BADGE_CLASSES[preview.visibility] ?? 'rj-badge rj-badge-neutral'
                      }
                    >
                      {formatVisibilityLabel(preview.visibility)}
                    </span>
                  </div>

                  <p className="rj-surface-card--inset rj-mb-0">
                    {preview.summary?.trim() || 'Chưa có giới thiệu bản thân.'}
                  </p>

                  <dl className="rj-spec-dl">
                    <div className="rj-spec-row">
                      <dt>Ngày sinh</dt>
                      <dd className="rj-tabular-nums">
                        {formatDisplayDate(preview.dob, 'Chưa cập nhật')}
                      </dd>
                    </div>
                    <div className="rj-spec-row">
                      <dt>Giới tính</dt>
                      <dd>{formatGenderLabel(preview.gender)}</dd>
                    </div>
                    <div className="rj-spec-row">
                      <dt>Lớp / Khoá</dt>
                      <dd>
                        {preview.classCode ?? '—'} / {preview.courseName ?? '—'}
                      </dd>
                    </div>
                    <div className="rj-spec-row">
                      <dt>Hệ đào tạo</dt>
                      <dd>{preview.program ?? 'Chưa cập nhật'}</dd>
                    </div>
                    <div className="rj-spec-row">
                      <dt>Ngày gửi duyệt</dt>
                      <dd className="rj-tabular-nums">{formatDateTime(preview.submittedAt)}</dd>
                    </div>
                    <div className="rj-spec-row">
                      <dt>Số lần bị trả lại</dt>
                      <dd className="rj-tabular-nums">{preview.rejectedTimes}</dd>
                    </div>
                    <div className="rj-spec-row">
                      <dt>Liên hệ</dt>
                      <dd>Đã che theo quy tắc bảo vệ thông tin liên hệ</dd>
                    </div>
                  </dl>

                  <div className="rj-row">
                    <button
                      type="button"
                      className="rj-btn rj-btn-primary"
                      disabled={busy || preview.visibility !== 'PENDING'}
                      onClick={() => void handleApprove()}
                    >
                      <Icon name="check" size={16} />
                      <span>Duyệt hồ sơ</span>
                    </button>
                    <button
                      type="button"
                      className="rj-btn rj-btn-destructive"
                      disabled={busy || preview.visibility !== 'PENDING'}
                      onClick={(event) =>
                        openDialog({
                          kind: 'reject',
                          userId: preview.userId,
                          triggerEl: event.currentTarget,
                        })
                      }
                    >
                      <Icon name="x" size={16} />
                      <span>Trả lại hồ sơ</span>
                    </button>
                  </div>

                  <div className="rj-row">
                    <button
                      type="button"
                      className="rj-btn rj-btn-secondary rj-btn-sm"
                      disabled={busy}
                      onClick={(event) =>
                        openDialog({
                          kind: 'edit',
                          userId: preview.userId,
                          field: 'HEADLINE',
                          initialValue: preview.headline ?? '',
                          triggerEl: event.currentTarget,
                        })
                      }
                    >
                      <Icon name="pencil" size={16} />
                      <span>Sửa tiêu đề tự khai</span>
                    </button>
                    <button
                      type="button"
                      className="rj-btn rj-btn-secondary rj-btn-sm"
                      disabled={busy}
                      onClick={(event) =>
                        openDialog({
                          kind: 'edit',
                          userId: preview.userId,
                          field: 'SUMMARY',
                          initialValue: preview.summary ?? '',
                          triggerEl: event.currentTarget,
                        })
                      }
                    >
                      <Icon name="pencil" size={16} />
                      <span>Sửa giới thiệu tự khai</span>
                    </button>
                  </div>

                  {preview.edits.length > 0 && (
                    <div className="rj-divider-top rj-stack-sm">
                      <h4 className="rj-section-title-heading">Lịch sử sửa phần tự khai</h4>
                      <ul className="rj-list-reset rj-stack-2">
                        {preview.edits.map((edit) => (
                          <li key={edit.id} className="rj-surface-card--inset rj-stack-xs">
                            <div className="rj-row-between">
                              <span className="rj-badge rj-badge-neutral">
                                {EDIT_FIELD_LABELS[edit.field]}
                              </span>
                              <span className="rj-form-hint rj-tabular-nums">
                                {formatDateTime(edit.createdAt)}
                              </span>
                            </div>
                            <div>
                              {edit.oldValue ?? '—'} → {edit.newValue ?? '—'}
                            </div>
                            <div className="rj-form-hint">
                              {edit.staffName || `Nhân viên #${edit.staffId}`} • Lý do:{' '}
                              {edit.reason}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </article>

                <aside className="rj-surface-card rj-stack-md" aria-label="Năng lực và quá trình">
                  <div className="rj-stack-sm">
                    <h3 className="rj-section-title-heading">Kỹ năng</h3>
                    {preview.skills.length === 0 ? (
                      <p className="rj-form-hint rj-mb-0">Ứng viên chưa có kỹ năng nào.</p>
                    ) : (
                      <ul className="rj-list-reset rj-stack-2">
                        {preview.skills.map((item) => (
                          <li key={item.skill.id} className="rj-surface-card--inset rj-row-between">
                            <div className="rj-stack-xs rj-min-w-0">
                              <div>
                                <strong>{item.skill.name}</strong>{' '}
                                <span className="rj-mono rj-form-hint">({item.skill.code})</span>
                              </div>
                              <div className="rj-row">
                                {item.verifiedScore !== null ? (
                                  <span className="rj-badge rj-badge-success rj-tabular-nums">
                                    <Icon name="badge-check" size={14} />
                                    <span>Đã xác thực: {item.verifiedScore}</span>
                                  </span>
                                ) : (
                                  <span className="rj-badge rj-badge-neutral">Chưa xác thực</span>
                                )}
                                {item.selfScore !== null && (
                                  <span className="rj-badge rj-badge-info rj-tabular-nums">
                                    Tự khai: {item.selfScore}
                                  </span>
                                )}
                              </div>
                            </div>
                            {item.selfScore !== null && (
                              <button
                                type="button"
                                className="rj-btn rj-btn-secondary rj-btn-sm"
                                disabled={busy}
                                onClick={(event) =>
                                  openDialog({
                                    kind: 'edit',
                                    userId: preview.userId,
                                    field: 'SELF_SKILL',
                                    initialValue: String(item.selfScore),
                                    skillId: item.skill.id,
                                    skillName: item.skill.name,
                                    triggerEl: event.currentTarget,
                                  })
                                }
                              >
                                <Icon name="pencil" size={14} />
                                <span>Sửa tự khai</span>
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rj-divider-top rj-stack-sm">
                    <h3 className="rj-section-title-heading">Học vấn</h3>
                    {preview.educations.length === 0 ? (
                      <p className="rj-form-hint rj-mb-0">Chưa có thông tin học vấn.</p>
                    ) : (
                      <ul className="rj-list-reset rj-stack-2">
                        {preview.educations.map((edu) => {
                          const period = formatDisplayDateRange(edu.fromDate, edu.toDate);
                          return (
                            <li key={edu.id} className="rj-surface-card--inset rj-stack-xs">
                              <strong>{edu.school}</strong>
                              {(edu.major || period) && (
                                <span className="rj-form-hint">
                                  {[edu.major, period].filter(Boolean).join(' · ')}
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  <div className="rj-divider-top rj-stack-sm">
                    <h3 className="rj-section-title-heading">Chứng chỉ</h3>
                    {preview.certificates.length === 0 ? (
                      <p className="rj-form-hint rj-mb-0">Chưa có chứng chỉ.</p>
                    ) : (
                      <ul className="rj-list-reset rj-stack-2">
                        {preview.certificates.map((cert) => (
                          <li key={cert.id} className="rj-surface-card--inset rj-stack-xs">
                            <strong>{cert.name}</strong>
                            {(cert.issuer || cert.issuedAt) && (
                              <span className="rj-form-hint">
                                {[
                                  cert.issuer,
                                  cert.issuedAt ? formatDisplayDate(cert.issuedAt) : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </aside>
              </div>
            )}
        </section>
      </section>

      {dialog.kind !== 'none' && (
        <StaffReviewActionDialogContent
          key={`${dialogSeq}-${dialog.kind}-${dialog.userId}-${dialog.kind === 'edit' ? `${dialog.field}-${dialog.skillId ?? ''}` : ''}`}
          dialog={dialog}
          busy={busy}
          shouldSuppressFocusRestore={shouldSuppressFocusRestore}
          onClose={closeDialog}
          onSubmitReject={handleSubmitReject}
          onSubmitEdit={handleSubmitEdit}
        />
      )}
    </RoleHomeLayout>
  );
};

export default StaffProfileReviewPage;
