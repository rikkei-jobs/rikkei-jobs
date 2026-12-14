import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../../../shared/components/Icon';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import {
  getStatusMeta,
  isAbortError,
  isRecruitmentConflictError,
  mapRecruitmentError,
  recruitmentApi,
} from '../api/recruitmentApi';
import type { ApplicationProcessDetailResponse, OfferResponse } from '../types';
import { getFocusableElements, handleDialogTabTrap } from './dialogFocusUtils';
import '../styles/recruitment.css';

export interface SendOfferCloseOptions {
  readonly shouldRefresh?: boolean;
}

export interface SendOfferModalProps {
  readonly isOpen: boolean;
  readonly applicationId: number;
  readonly defaultPosition: string;
  readonly onClose: (options?: SendOfferCloseOptions) => void;
  readonly onSuccess: (offer: OfferResponse) => void;
  readonly onRefreshDetail?: () => Promise<ApplicationProcessDetailResponse>;
  readonly onUnavailableAfterRefresh?: (notice: string) => void;
  readonly onNavigateBack?: () => void;
}

const MAX_NOTE_LENGTH = 2000;

function getDefaultDeadlineInput(): string {
  const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${future.getFullYear()}-${pad(future.getMonth() + 1)}-${pad(future.getDate())}T17:00`;
}

function getDefaultStartDateInput(): string {
  const future = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${future.getFullYear()}-${pad(future.getMonth() + 1)}-${pad(future.getDate())}`;
}

interface SendOfferModalContentProps {
  readonly applicationId: number;
  readonly defaultPosition: string;
  readonly onClose: (options?: SendOfferCloseOptions) => void;
  readonly onSuccess: (offer: OfferResponse) => void;
  readonly onRefreshDetail?: () => Promise<ApplicationProcessDetailResponse>;
  readonly onUnavailableAfterRefresh?: (notice: string) => void;
  readonly onNavigateBack?: () => void;
}

const SendOfferModalContent: React.FC<SendOfferModalContentProps> = ({
  applicationId,
  defaultPosition,
  onClose,
  onSuccess,
  onRefreshDetail,
  onUnavailableAfterRefresh,
  onNavigateBack,
}) => {
  const titleId = useId();
  const descId = useId();
  const positionId = useId();
  const positionErrorId = useId();
  const salaryId = useId();
  const salaryErrorId = useId();
  const startDateId = useId();
  const startDateErrorId = useId();
  const locationId = useId();
  const locationErrorId = useId();
  const deadlineId = useId();
  const deadlineErrorId = useId();
  const noteId = useId();
  const noteErrorId = useId();

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const positionInputRef = useRef<HTMLInputElement | null>(null);
  const reloadBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const busyRef = useRef(false);
  const hasConflictRef = useRef(false);
  const skipRestoreFocusRef = useRef(false);
  const isMountedRef = useRef(true);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [position, setPosition] = useState(defaultPosition);
  const [salary, setSalary] = useState('');
  const [startDate, setStartDate] = useState(getDefaultStartDateInput);
  const [workLocation, setWorkLocation] = useState('');
  const [responseDeadline, setResponseDeadline] = useState(getDefaultDeadlineInput);
  const [note, setNote] = useState('');

  const [positionError, setPositionError] = useState<string | null>(null);
  const [salaryError, setSalaryError] = useState<string | null>(null);
  const [startDateError, setStartDateError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [deadlineError, setDeadlineError] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [hasConflict, setHasConflict] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [refreshedNotice, setRefreshedNotice] = useState<string | null>(null);
  const [refreshFocusSeq, setRefreshFocusSeq] = useState(0);
  const [errorFocusSeq, setErrorFocusSeq] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const isBusy = submitting || refreshing;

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
        const triggerEl = previousFocusRef.current;
        if (
          triggerEl &&
          document.contains(triggerEl) &&
          !('disabled' in triggerEl && Boolean((triggerEl as HTMLButtonElement).disabled))
        ) {
          triggerEl.focus();
        }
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
    if (positionInputRef.current) {
      positionInputRef.current.focus();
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

  const handleRefreshLatest = async () => {
    if (busyRef.current) {
      return;
    }
    if (!onRefreshDetail) {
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
      if (fresh.offer != null || !fresh.canSendOffer) {
        skipRestoreFocusRef.current = true;
        onUnavailableAfterRefresh?.(
          'Hồ sơ đã được cập nhật ở phiên khác và không còn đủ điều kiện gửi Offer mới.',
        );
        return;
      }
      setSubmitError(null);
      setHasConflict(false);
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
      if (isMountedRef.current) {
        setRefreshing(false);
      }
      busyRef.current = false;
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busyRef.current) {
      return;
    }

    const trimmedPosition = position.trim();
    const trimmedSalary = salary.trim();
    const trimmedLocation = workLocation.trim();
    const trimmedNote = note.trim();

    let nextPositionError: string | null = null;
    if (!trimmedPosition) {
      nextPositionError = 'Vị trí công việc không được để trống.';
    } else if (trimmedPosition.length > 200) {
      nextPositionError = 'Vị trí công việc không được vượt quá 200 ký tự.';
    }

    let nextSalaryError: string | null = null;
    if (!trimmedSalary) {
      nextSalaryError = 'Mức lương đề nghị không được để trống.';
    } else if (trimmedSalary.length > 150) {
      nextSalaryError = 'Mức lương đề nghị không được vượt quá 150 ký tự.';
    }

    let nextStartDateError: string | null = null;
    if (!startDate) {
      nextStartDateError = 'Ngày bắt đầu làm việc không được để trống.';
    }

    let nextLocationError: string | null = null;
    if (!trimmedLocation) {
      nextLocationError = 'Địa điểm làm việc không được để trống.';
    } else if (trimmedLocation.length > 255) {
      nextLocationError = 'Địa điểm làm việc không được vượt quá 255 ký tự.';
    }

    let nextDeadlineError: string | null = null;
    const deadlineDate = new Date(responseDeadline);
    if (!responseDeadline) {
      nextDeadlineError = 'Hạn cuối phản hồi Offer không được để trống.';
    } else if (Number.isNaN(deadlineDate.getTime()) || deadlineDate.getTime() <= Date.now()) {
      nextDeadlineError = 'Hạn cuối phản hồi Offer phải ở thời điểm trong tương lai.';
    }

    let nextNoteError: string | null = null;
    if (trimmedNote.length > MAX_NOTE_LENGTH) {
      nextNoteError = 'Ghi chú không được vượt quá 2000 ký tự.';
    }

    setPositionError(nextPositionError);
    setSalaryError(nextSalaryError);
    setStartDateError(nextStartDateError);
    setLocationError(nextLocationError);
    setDeadlineError(nextDeadlineError);
    setNoteError(nextNoteError);

    if (
      nextPositionError ||
      nextSalaryError ||
      nextStartDateError ||
      nextLocationError ||
      nextDeadlineError ||
      nextNoteError
    ) {
      return;
    }

    setSubmitError(null);
    setRefreshError(null);
    setRefreshedNotice(null);
    setSubmitting(true);
    busyRef.current = true;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const created = await recruitmentApi.sendOffer(
        applicationId,
        {
          position: trimmedPosition,
          salary: trimmedSalary,
          startDate,
          workLocation: trimmedLocation,
          note: trimmedNote || undefined,
          responseDeadline: deadlineDate.toISOString(),
        },
        controller.signal,
      );
      if (!controller.signal.aborted && isMountedRef.current) {
        onSuccess(created);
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
      setSubmitError(mapRecruitmentError(err, 'offer'));
    } finally {
      busyRef.current = false;
      if (isMountedRef.current) {
        setSubmitting(false);
      }
    }
  };

  const isNoteTooLong = note.trim().length > MAX_NOTE_LENGTH;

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
              Gửi Offer tuyển dụng
            </h2>
            <p id={descId} className="rj-dialog-subtitle">
              Nhập thông tin đề nghị nhận việc và hạn cuối phản hồi để gửi tới ứng viên.
            </p>
          </div>

          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-dialog-close"
            aria-label="Đóng hộp thoại gửi Offer"
            onClick={handleRequestClose}
            disabled={isBusy}
          >
            <Icon name="x" size={20} />
          </button>
        </div>

        <form className="rj-dialog-body" onSubmit={handleSubmit} noValidate>
          {(submitError || refreshError) && (
            <div className="rj-alert rj-alert-danger" role="alert" aria-live="assertive">
              <Icon name="alert-circle" size={18} />
              <div className="rj-stack-2 rj-min-w-0">
                <span>
                  <span className="rj-error-state-prefix">Lỗi:</span>{' '}
                  <span>{refreshError || submitError}</span>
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

          {refreshedNotice && !submitError && !refreshError && (
            <div className="rj-alert rj-alert-success" role="status" aria-live="polite">
              <Icon name="check-circle" size={18} />
              <span>{refreshedNotice}</span>
            </div>
          )}

          <div className="rj-stack-xs">
            <label htmlFor={positionId} className="rj-label">
              Vị trí công việc *
            </label>
            <input
              ref={positionInputRef}
              id={positionId}
              type="text"
              className="rj-input"
              value={position}
              onChange={(event) => {
                setPosition(event.target.value);
                if (positionError) {
                  setPositionError(null);
                }
              }}
              maxLength={200}
              placeholder="Ví dụ: Backend Developer"
              disabled={isBusy}
              aria-invalid={positionError ? 'true' : undefined}
              aria-describedby={positionError ? positionErrorId : undefined}
            />
            {positionError && (
              <p id={positionErrorId} className="rj-field-error" aria-live="polite">
                <Icon name="alert-circle" size={14} />
                <span className="rj-error-state-prefix">Lỗi:</span> <span>{positionError}</span>
              </p>
            )}
          </div>

          <div className="rj-stack-xs">
            <label htmlFor={salaryId} className="rj-label">
              Mức lương đề nghị *
            </label>
            <input
              id={salaryId}
              type="text"
              className="rj-input"
              value={salary}
              onChange={(event) => {
                setSalary(event.target.value);
                if (salaryError) {
                  setSalaryError(null);
                }
              }}
              maxLength={150}
              placeholder="Ví dụ: 22.000.000 VND / tháng"
              disabled={isBusy}
              aria-invalid={salaryError ? 'true' : undefined}
              aria-describedby={salaryError ? salaryErrorId : undefined}
            />
            {salaryError && (
              <p id={salaryErrorId} className="rj-field-error" aria-live="polite">
                <Icon name="alert-circle" size={14} />
                <span className="rj-error-state-prefix">Lỗi:</span> <span>{salaryError}</span>
              </p>
            )}
          </div>

          <div className="rj-stack-xs">
            <label htmlFor={startDateId} className="rj-label">
              Ngày bắt đầu làm việc *
            </label>
            <input
              id={startDateId}
              type="date"
              className="rj-input"
              value={startDate}
              onChange={(event) => {
                setStartDate(event.target.value);
                if (startDateError) {
                  setStartDateError(null);
                }
              }}
              disabled={isBusy}
              aria-invalid={startDateError ? 'true' : undefined}
              aria-describedby={startDateError ? startDateErrorId : undefined}
            />
            {startDateError && (
              <p id={startDateErrorId} className="rj-field-error" aria-live="polite">
                <Icon name="alert-circle" size={14} />
                <span className="rj-error-state-prefix">Lỗi:</span> <span>{startDateError}</span>
              </p>
            )}
          </div>

          <div className="rj-stack-xs">
            <label htmlFor={locationId} className="rj-label">
              Địa điểm làm việc *
            </label>
            <input
              id={locationId}
              type="text"
              className="rj-input"
              value={workLocation}
              onChange={(event) => {
                setWorkLocation(event.target.value);
                if (locationError) {
                  setLocationError(null);
                }
              }}
              maxLength={255}
              placeholder="Ví dụ: Tầng 8, Tòa nhà Sông Đà, Hà Nội"
              disabled={isBusy}
              aria-invalid={locationError ? 'true' : undefined}
              aria-describedby={locationError ? locationErrorId : undefined}
            />
            {locationError && (
              <p id={locationErrorId} className="rj-field-error" aria-live="polite">
                <Icon name="alert-circle" size={14} />
                <span className="rj-error-state-prefix">Lỗi:</span> <span>{locationError}</span>
              </p>
            )}
          </div>

          <div className="rj-stack-xs">
            <label htmlFor={deadlineId} className="rj-label">
              Hạn cuối phản hồi Offer *
            </label>
            <input
              id={deadlineId}
              type="datetime-local"
              className="rj-input"
              value={responseDeadline}
              onChange={(event) => {
                setResponseDeadline(event.target.value);
                if (deadlineError) {
                  setDeadlineError(null);
                }
              }}
              disabled={isBusy}
              aria-invalid={deadlineError ? 'true' : undefined}
              aria-describedby={deadlineError ? deadlineErrorId : undefined}
            />
            {deadlineError && (
              <p id={deadlineErrorId} className="rj-field-error" aria-live="polite">
                <Icon name="alert-circle" size={14} />
                <span className="rj-error-state-prefix">Lỗi:</span> <span>{deadlineError}</span>
              </p>
            )}
          </div>

          <div className="rj-stack-xs">
            <div className="rj-row-between">
              <label htmlFor={noteId} className="rj-label">
                Ghi chú (không bắt buộc)
              </label>
              <span
                className={`rec-char-counter rj-tabular-nums ${isNoteTooLong ? 'is-over' : ''}`}
              >
                {note.trim().length}/2000 ký tự
              </span>
            </div>
            <textarea
              id={noteId}
              rows={3}
              className="rj-input rec-textarea"
              value={note}
              onChange={(event) => {
                const nextValue = event.target.value;
                setNote(nextValue);
                if (nextValue.trim().length > MAX_NOTE_LENGTH) {
                  setNoteError('Ghi chú không được vượt quá 2000 ký tự.');
                } else if (noteError) {
                  setNoteError(null);
                }
              }}
              placeholder="Thông tin phúc lợi, thời gian thử việc hoặc hướng dẫn onboarding..."
              disabled={isBusy}
              aria-invalid={noteError ? 'true' : undefined}
              aria-describedby={noteError ? noteErrorId : undefined}
            />
            {noteError && (
              <p id={noteErrorId} className="rj-field-error" aria-live="polite">
                <Icon name="alert-circle" size={14} />
                <span className="rj-error-state-prefix">Lỗi:</span> <span>{noteError}</span>
              </p>
            )}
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
            <button
              type="submit"
              className="rj-btn rj-btn-primary"
              disabled={isBusy || isNoteTooLong}
            >
              {submitting ? (
                <>
                  <Icon name="spinner" size={18} className="rj-spin" />
                  <span>Đang gửi Offer...</span>
                </>
              ) : (
                <span>Xác nhận gửi Offer</span>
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

export const SendOfferModal: React.FC<SendOfferModalProps> = ({
  isOpen,
  applicationId,
  defaultPosition,
  onClose,
  onSuccess,
  onRefreshDetail,
  onUnavailableAfterRefresh,
  onNavigateBack,
}) => {
  if (!isOpen) {
    return null;
  }

  return (
    <SendOfferModalContent
      key={applicationId}
      applicationId={applicationId}
      defaultPosition={defaultPosition}
      onClose={onClose}
      onSuccess={onSuccess}
      onRefreshDetail={onRefreshDetail}
      onUnavailableAfterRefresh={onUnavailableAfterRefresh}
      onNavigateBack={onNavigateBack}
    />
  );
};
