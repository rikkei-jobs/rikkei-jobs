import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../../../shared/components/Icon';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import {
  getFocusableElements,
  handleDialogTabTrap,
  restoreDialogFocus,
} from '../../../shared/utils/dialogFocusUtils';
import {
  getStatusMeta,
  isAbortError,
  isRecruitmentConflictError,
  mapRecruitmentError,
  recruitmentApi,
} from '../api/recruitmentApi';
import type {
  ApplicationProcessDetailResponse,
  InterviewRoundResponse,
  InterviewSlotInputPayload,
  InterviewSlotResponse,
} from '../types';
import '../styles/recruitment.css';

export interface ProposeSlotsCloseOptions {
  readonly shouldRefresh?: boolean;
}

export interface ProposeSlotsModalProps {
  readonly isOpen: boolean;
  readonly round: InterviewRoundResponse | null;
  readonly mode: 'propose' | 'reschedule';
  readonly onClose: (options?: ProposeSlotsCloseOptions) => void;
  readonly onSuccess: (
    slots: readonly InterviewSlotResponse[],
    mode: 'propose' | 'reschedule',
  ) => void;
  readonly onRefreshDetail?: () => Promise<ApplicationProcessDetailResponse>;
  readonly onUnavailableAfterRefresh?: (notice: string) => void;
  readonly onNavigateBack?: () => void;
  readonly onResolveFallbackFocus?: () => HTMLElement | null;
}

interface SlotDraftRow {
  readonly key: string;
  readonly startAt: string;
  readonly endAt: string;
}

const MAX_SLOTS = 5;
const MIN_DURATION_MS = 30 * 60 * 1000;

function formatLocalDateTimeInput(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function createDefaultRow(index: number, seedCounter: number): SlotDraftRow {
  const baseStart = new Date(Date.now() + (index + 1) * 24 * 60 * 60 * 1000);
  baseStart.setHours(9 + index, 0, 0, 0);
  const baseEnd = new Date(baseStart.getTime() + 60 * 60 * 1000);
  return {
    key: `slot-${seedCounter}-${index}`,
    startAt: formatLocalDateTimeInput(baseStart),
    endAt: formatLocalDateTimeInput(baseEnd),
  };
}

interface ProposeSlotsModalContentProps {
  readonly round: InterviewRoundResponse;
  readonly mode: 'propose' | 'reschedule';
  readonly onClose: (options?: ProposeSlotsCloseOptions) => void;
  readonly onSuccess: (
    slots: readonly InterviewSlotResponse[],
    mode: 'propose' | 'reschedule',
  ) => void;
  readonly onRefreshDetail?: () => Promise<ApplicationProcessDetailResponse>;
  readonly onUnavailableAfterRefresh?: (notice: string) => void;
  readonly onNavigateBack?: () => void;
  readonly onResolveFallbackFocus?: () => HTMLElement | null;
}

const ProposeSlotsModalContent: React.FC<ProposeSlotsModalContentProps> = ({
  round,
  mode,
  onClose,
  onSuccess,
  onRefreshDetail,
  onUnavailableAfterRefresh,
  onNavigateBack,
  onResolveFallbackFocus,
}) => {
  const titleId = useId();
  const descId = useId();

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const reloadBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const busyRef = useRef(false);
  const hasConflictRef = useRef(false);
  const skipRestoreFocusRef = useRef(false);
  const isMountedRef = useRef(true);
  const abortControllerRef = useRef<AbortController | null>(null);
  const onResolveFallbackFocusRef = useRef(onResolveFallbackFocus);
  const rowSeqRef = useRef(1);

  const [rows, setRows] = useState<readonly SlotDraftRow[]>(() => [createDefaultRow(0, 0)]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [hasConflict, setHasConflict] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [refreshedNotice, setRefreshedNotice] = useState<string | null>(null);
  const [refreshFocusSeq, setRefreshFocusSeq] = useState(0);
  const [errorFocusSeq, setErrorFocusSeq] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const isReschedule = mode === 'reschedule';
  const isBusy = submitting || refreshing;

  useEffect(() => {
    onResolveFallbackFocusRef.current = onResolveFallbackFocus;
  }, [onResolveFallbackFocus]);

  useEffect(() => {
    busyRef.current = isBusy;
    hasConflictRef.current = hasConflict || Boolean(refreshError);
  }, [isBusy, hasConflict, refreshError]);

  useScrollLock(true);

  useEffect(() => {
    isMountedRef.current = true;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const focusTimer = window.setTimeout(() => {
      const focusable = getFocusableElements(dialogRef.current);
      if (focusable.length > 0) {
        focusable[0].focus();
      }
    }, 0);

    return () => {
      isMountedRef.current = false;
      window.clearTimeout(focusTimer);
      abortControllerRef.current?.abort();
      if (!skipRestoreFocusRef.current) {
        restoreDialogFocus(
          previousFocusRef.current,
          () => onResolveFallbackFocusRef.current?.() ?? null,
        );
      }
    };
  }, []);

  const handleRequestClose = useCallback(() => {
    if (busyRef.current) {
      return;
    }
    onClose(hasConflictRef.current ? { shouldRefresh: true } : undefined);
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

  useEffect(() => {
    if (refreshFocusSeq === 0) {
      return;
    }
    const firstInput = dialogRef.current?.querySelector<HTMLInputElement>('input:not(:disabled)');
    if (firstInput) {
      firstInput.focus();
      return;
    }
    const focusable = getFocusableElements(dialogRef.current);
    if (focusable.length > 0) {
      focusable[0].focus();
    }
  }, [refreshFocusSeq]);

  useEffect(() => {
    if (errorFocusSeq === 0) {
      return;
    }
    if (reloadBtnRef.current && !reloadBtnRef.current.disabled) {
      reloadBtnRef.current.focus();
      return;
    }
    const focusable = getFocusableElements(dialogRef.current);
    if (focusable.length > 0) {
      focusable[0].focus();
    }
  }, [errorFocusSeq]);

  const handleAddRow = () => {
    if (isBusy) {
      return;
    }
    if (rows.length >= MAX_SLOTS) {
      setValidationError('Tối đa chỉ được đề xuất 5 khung giờ cho mỗi vòng phỏng vấn.');
      return;
    }
    setValidationError(null);
    const seq = rowSeqRef.current;
    rowSeqRef.current += 1;
    setRows((prev) => [...prev, createDefaultRow(prev.length, seq)]);
  };

  const handleRemoveRow = (key: string) => {
    if (isBusy) {
      return;
    }
    if (rows.length <= 1) {
      setValidationError('Phải có ít nhất 1 khung giờ phỏng vấn.');
      return;
    }
    setValidationError(null);
    setRows((prev) => prev.filter((item) => item.key !== key));
  };

  const handleChangeRow = (key: string, field: 'startAt' | 'endAt', value: string) => {
    if (validationError) {
      setValidationError(null);
    }
    if (submitError) {
      setSubmitError(null);
    }
    setRows((prev) => prev.map((item) => (item.key === key ? { ...item, [field]: value } : item)));
  };

  const validateRows = (): readonly InterviewSlotInputPayload[] | null => {
    if (rows.length < 1 || rows.length > MAX_SLOTS) {
      setValidationError('Cần nhập từ 1 đến 5 khung giờ phỏng vấn.');
      return null;
    }

    const nowMs = Date.now();
    const parsedIntervals: Array<{
      readonly startMs: number;
      readonly endMs: number;
      readonly payload: InterviewSlotInputPayload;
    }> = [];

    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      if (!row.startAt || !row.endAt) {
        setValidationError(
          `Khung giờ #${i + 1}: Vui lòng nhập đầy đủ thời gian bắt đầu và kết thúc.`,
        );
        return null;
      }

      const startDate = new Date(row.startAt);
      const endDate = new Date(row.endAt);
      const startMs = startDate.getTime();
      const endMs = endDate.getTime();

      if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
        setValidationError(`Khung giờ #${i + 1}: Định dạng thời gian không hợp lệ.`);
        return null;
      }

      if (startMs <= nowMs) {
        setValidationError(`Khung giờ #${i + 1}: Thời gian bắt đầu phải nằm trong tương lai.`);
        return null;
      }

      if (endMs <= startMs) {
        setValidationError(`Khung giờ #${i + 1}: Thời gian kết thúc phải sau thời gian bắt đầu.`);
        return null;
      }

      if (endMs - startMs < MIN_DURATION_MS) {
        setValidationError(
          `Khung giờ #${i + 1}: Thời lượng phỏng vấn tối thiểu phải từ 30 phút trở lên.`,
        );
        return null;
      }

      parsedIntervals.push({
        startMs,
        endMs,
        payload: {
          startAt: startDate.toISOString(),
          endAt: endDate.toISOString(),
        },
      });
    }

    const sorted = [...parsedIntervals].sort((a, b) => a.startMs - b.startMs);
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i - 1].endMs > sorted[i].startMs) {
        setValidationError('Các khung giờ đề xuất không được trùng hoặc giao nhau.');
        return null;
      }
    }

    return parsedIntervals.map((item) => item.payload);
  };

  const handleRefreshLatest = async () => {
    if (busyRef.current) {
      return;
    }
    if (!onRefreshDetail) {
      hasConflictRef.current = false;
      setHasConflict(false);
      setSubmitError(null);
      setRefreshError(null);
      setRefreshedNotice('Đã làm mới trạng thái biểu mẫu.');
      setRefreshFocusSeq((n) => n + 1);
      return;
    }

    setRefreshing(true);
    busyRef.current = true;
    setRefreshError(null);
    setRefreshedNotice(null);

    try {
      const fresh = await onRefreshDetail();
      if (!isMountedRef.current) {
        return;
      }
      const freshRound = fresh.rounds.find((item) => item.id === round.id);
      const canScheduleStatus = fresh.status === 'SCREENING' || fresh.status === 'INTERVIEW';
      const isUnavailable =
        !canScheduleStatus ||
        !freshRound ||
        freshRound.result !== 'PENDING' ||
        (!isReschedule && freshRound.activeSchedule != null);

      if (isUnavailable) {
        skipRestoreFocusRef.current = true;
        onUnavailableAfterRefresh?.(
          'Hồ sơ hoặc vòng phỏng vấn đã thay đổi và không còn khả dụng cho thao tác xếp lịch này.',
        );
        return;
      }

      hasConflictRef.current = false;
      setHasConflict(false);
      setSubmitError(null);
      setRefreshError(null);
      setRefreshedNotice(
        `Đã tải dữ liệu mới nhất. Hồ sơ đang ở trạng thái ${getStatusMeta(fresh.status).label}.`,
      );
      setRefreshFocusSeq((n) => n + 1);
    } catch (err: unknown) {
      if (!isMountedRef.current) {
        return;
      }
      if (isAbortError(err)) {
        if (!dialogRef.current?.contains(document.activeElement)) {
          setErrorFocusSeq((n) => n + 1);
        }
        return;
      }
      setRefreshError(mapRecruitmentError(err, 'detail'));
      setErrorFocusSeq((n) => n + 1);
    } finally {
      busyRef.current = false;
      if (isMountedRef.current) {
        setRefreshing(false);
      }
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busyRef.current) {
      return;
    }

    const slots = validateRows();
    if (!slots) {
      return;
    }

    setValidationError(null);
    setSubmitError(null);
    setRefreshError(null);
    setRefreshedNotice(null);
    setSubmitting(true);
    busyRef.current = true;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const savedSlots = isReschedule
        ? await recruitmentApi.rescheduleInterviewRound(round.id, { slots }, controller.signal)
        : await recruitmentApi.proposeInterviewSlots(round.id, { slots }, controller.signal);

      if (!controller.signal.aborted && isMountedRef.current) {
        skipRestoreFocusRef.current = true;
        onSuccess(savedSlots, mode);
      }
    } catch (err: unknown) {
      if (controller.signal.aborted || isAbortError(err)) {
        return;
      }
      if (isRecruitmentConflictError(err)) {
        hasConflictRef.current = true;
        setHasConflict(true);
        setErrorFocusSeq((n) => n + 1);
      }
      setSubmitError(mapRecruitmentError(err, 'interview'));
    } finally {
      busyRef.current = false;
      if (isMountedRef.current) {
        setSubmitting(false);
      }
    }
  };

  const activeError = refreshError || submitError || validationError;

  const dialogTree = (
    <div
      className="rj-dialog-backdrop rec-dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isBusy) {
          handleRequestClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="rj-dialog rec-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
      >
        <div className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <h2 id={titleId} className="rj-dialog-title">
              {isReschedule ? 'Đổi lịch phỏng vấn' : 'Đề xuất lịch phỏng vấn'} — Vòng #
              {round.roundNo}
            </h2>
            <p id={descId} className="rj-dialog-subtitle">
              {round.name} • Người phỏng vấn: {round.interviewerEmail}
            </p>
          </div>

          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-dialog-close"
            aria-label={
              isReschedule
                ? 'Đóng hộp thoại đổi lịch phỏng vấn'
                : 'Đóng hộp thoại đề xuất lịch phỏng vấn'
            }
            onClick={handleRequestClose}
            disabled={isBusy}
          >
            <Icon name="x" size={20} />
          </button>
        </div>

        <form className="rj-dialog-body" onSubmit={handleSubmit} noValidate>
          <div className="rj-alert rj-alert-info" role="note">
            <Icon name="calendar" size={18} />
            <span>
              {isReschedule
                ? 'Đổi lịch sẽ hủy lịch họp hiện tại cùng các khung giờ cũ, sau đó gửi đề xuất khung giờ mới cho ứng viên.'
                : 'Chọn 1 đến 5 khung giờ trong tương lai (mỗi khung tối thiểu 30 phút và không giao nhau) để ứng viên lựa chọn.'}
            </span>
          </div>

          {activeError && (
            <div className="rj-alert rj-alert-danger" role="alert" aria-live="assertive">
              <Icon name="alert-circle" size={18} />
              <div className="rj-stack-2 rj-min-w-0">
                <span>
                  <span className="rj-error-state-prefix">Lỗi:</span> <span>{activeError}</span>
                </span>
                {(hasConflict || Boolean(refreshError)) && (
                  <div className="rj-row rec-alert-actions">
                    <button
                      ref={reloadBtnRef}
                      type="button"
                      className="rj-btn rj-btn-secondary"
                      onClick={() => void handleRefreshLatest()}
                      disabled={isBusy}
                    >
                      <Icon
                        name={refreshing ? 'spinner' : 'refresh'}
                        size={16}
                        className={refreshing ? 'rj-spin' : undefined}
                      />
                      <span>{refreshing ? 'Đang tải lại...' : 'Tải lại dữ liệu mới nhất'}</span>
                    </button>
                    {refreshError && onNavigateBack && (
                      <button
                        type="button"
                        className="rj-btn rj-btn-ghost"
                        onClick={onNavigateBack}
                        disabled={isBusy}
                      >
                        <span>Về danh sách</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {refreshedNotice && !activeError && (
            <div className="rj-alert rj-alert-success" role="status" aria-live="polite">
              <Icon name="check-circle" size={18} />
              <span>{refreshedNotice}</span>
            </div>
          )}

          <div className="rj-stack-sm">
            {rows.map((row, index) => (
              <div key={row.key} className="rj-surface-card--inset rj-stack-sm">
                <div className="rj-row-between">
                  <strong className="rec-section-heading">Khung giờ #{index + 1}</strong>
                  {rows.length > 1 && (
                    <button
                      type="button"
                      className="rj-btn rj-btn-destructive rj-btn-sm"
                      onClick={() => handleRemoveRow(row.key)}
                      disabled={isBusy}
                      aria-label={`Xóa khung giờ ${index + 1}`}
                    >
                      <Icon name="trash" size={14} />
                      <span>Xóa khung</span>
                    </button>
                  )}
                </div>

                <div className="rj-split-console rj-split-50-50">
                  <div className="rj-stack-xs">
                    <label htmlFor={`${row.key}-start`} className="rj-label">
                      Thời gian bắt đầu #{index + 1} *
                    </label>
                    <input
                      id={`${row.key}-start`}
                      type="datetime-local"
                      className="rj-input rj-tabular-nums"
                      value={row.startAt}
                      onChange={(e) => handleChangeRow(row.key, 'startAt', e.target.value)}
                      disabled={isBusy}
                      required
                    />
                  </div>

                  <div className="rj-stack-xs">
                    <label htmlFor={`${row.key}-end`} className="rj-label">
                      Thời gian kết thúc #{index + 1} *
                    </label>
                    <input
                      id={`${row.key}-end`}
                      type="datetime-local"
                      className="rj-input rj-tabular-nums"
                      value={row.endAt}
                      onChange={(e) => handleChangeRow(row.key, 'endAt', e.target.value)}
                      disabled={isBusy}
                      required
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="rj-row">
            <button
              type="button"
              className="rj-btn rj-btn-secondary rj-btn-sm"
              onClick={handleAddRow}
              disabled={isBusy || rows.length >= MAX_SLOTS}
            >
              <Icon name="calendar" size={15} />
              <span className="rj-tabular-nums">
                Thêm khung giờ ({rows.length}/{MAX_SLOTS})
              </span>
            </button>
          </div>

          <div className="rj-dialog-actions">
            <button
              type="button"
              className="rj-btn rj-btn-secondary"
              onClick={handleRequestClose}
              disabled={isBusy}
            >
              Hủy bỏ
            </button>
            <button type="submit" className="rj-btn rj-btn-primary" disabled={isBusy}>
              {submitting ? (
                <>
                  <Icon name="spinner" size={18} className="rj-spin" />
                  <span>Đang gửi...</span>
                </>
              ) : (
                <>
                  <Icon name="mail" size={16} />
                  <span>
                    {isReschedule ? 'Hủy lịch cũ & gửi khung mới' : 'Gửi lời mời phỏng vấn'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(dialogTree, document.body);
};

export const ProposeSlotsModal: React.FC<ProposeSlotsModalProps> = ({
  isOpen,
  round,
  mode,
  onClose,
  onSuccess,
  onRefreshDetail,
  onUnavailableAfterRefresh,
  onNavigateBack,
  onResolveFallbackFocus,
}) => {
  if (!isOpen || !round) {
    return null;
  }

  return (
    <ProposeSlotsModalContent
      key={`${round.id}-${mode}`}
      round={round}
      mode={mode}
      onClose={onClose}
      onSuccess={onSuccess}
      onRefreshDetail={onRefreshDetail}
      onUnavailableAfterRefresh={onUnavailableAfterRefresh}
      onNavigateBack={onNavigateBack}
      onResolveFallbackFocus={onResolveFallbackFocus}
    />
  );
};
