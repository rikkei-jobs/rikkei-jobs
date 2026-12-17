import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../../../shared/components/Icon';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import {
  isAbortError,
  isRecruitmentConflictError,
  mapRecruitmentError,
  recruitmentApi,
} from '../api/recruitmentApi';
import type { OfferResponse } from '../types';
import {
  getFocusableElements,
  handleDialogTabTrap,
  restoreDialogFocus,
} from '../../../shared/utils/dialogFocusUtils';
import '../styles/recruitment.css';

export interface DeclineOfferCloseOptions {
  readonly shouldRefresh?: boolean;
}

export interface DeclineOfferModalProps {
  readonly offer: OfferResponse | null;
  readonly onClose: (options?: DeclineOfferCloseOptions) => void;
  readonly onSuccess: (updated: OfferResponse) => void;
  readonly onRefreshOffers?: () => Promise<readonly OfferResponse[]>;
  readonly onUnavailableAfterRefresh?: (notice: string) => void;
  readonly onResolveFallbackFocus?: () => HTMLElement | null;
}

const MAX_REASON_LENGTH = 1000;

interface DeclineOfferModalContentProps {
  readonly offer: OfferResponse;
  readonly onClose: (options?: DeclineOfferCloseOptions) => void;
  readonly onSuccess: (updated: OfferResponse) => void;
  readonly onRefreshOffers?: () => Promise<readonly OfferResponse[]>;
  readonly onUnavailableAfterRefresh?: (notice: string) => void;
  readonly onResolveFallbackFocus?: () => HTMLElement | null;
}

const DeclineOfferModalContent: React.FC<DeclineOfferModalContentProps> = ({
  offer,
  onClose,
  onSuccess,
  onRefreshOffers,
  onUnavailableAfterRefresh,
  onResolveFallbackFocus,
}) => {
  const titleId = useId();
  const descId = useId();
  const reasonId = useId();
  const reasonErrorId = useId();

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const reasonInputRef = useRef<HTMLTextAreaElement | null>(null);
  const reloadBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const busyRef = useRef(false);
  const hasConflictRef = useRef(false);
  const skipRestoreFocusRef = useRef(false);
  const isMountedRef = useRef(true);
  const onResolveFallbackFocusRef = useRef(onResolveFallbackFocus);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [hasConflict, setHasConflict] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshedNotice, setRefreshedNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorFocusSeq, setErrorFocusSeq] = useState(0);

  const isBusy = submitting || refreshing;

  useEffect(() => {
    onResolveFallbackFocusRef.current = onResolveFallbackFocus;
  }, [onResolveFallbackFocus]);

  useEffect(() => {
    busyRef.current = isBusy;
    hasConflictRef.current = hasConflict;
  }, [isBusy, hasConflict]);

  useScrollLock(true);

  useEffect(() => {
    isMountedRef.current = true;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const focusTimer = window.setTimeout(() => {
      if (reasonInputRef.current) {
        reasonInputRef.current.focus();
      } else {
        const focusable = getFocusableElements(dialogRef.current);
        if (focusable.length > 0) {
          focusable[0].focus();
        }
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
    if (errorFocusSeq === 0) {
      return;
    }
    if (reloadBtnRef.current && !reloadBtnRef.current.disabled) {
      reloadBtnRef.current.focus();
    }
  }, [errorFocusSeq]);

  const handleRefreshAfterConflict = async () => {
    if (busyRef.current) {
      return;
    }
    if (!onRefreshOffers) {
      onClose({ shouldRefresh: true });
      return;
    }
    setRefreshing(true);
    busyRef.current = true;
    setRefreshedNotice(null);
    try {
      const freshOffers = await onRefreshOffers();
      if (!isMountedRef.current) {
        return;
      }
      const freshOffer = freshOffers.find((item) => item.id === offer.id);
      const freshDeadlineMs = freshOffer ? new Date(freshOffer.responseDeadline).getTime() : 0;
      const isFreshExpired =
        !freshOffer ||
        freshOffer.status !== 'SENT' ||
        (Number.isFinite(freshDeadlineMs) && freshDeadlineMs <= Date.now());
      if (isFreshExpired) {
        skipRestoreFocusRef.current = true;
        onUnavailableAfterRefresh?.(
          'Offer này đã hết hạn phản hồi hoặc đã được xử lý ở phiên khác.',
        );
        return;
      }
      hasConflictRef.current = false;
      setHasConflict(false);
      setSubmitError(null);
      setRefreshedNotice('Đã tải dữ liệu mới nhất. Bạn có thể tiếp tục gửi phản hồi từ chối.');
      reasonInputRef.current?.focus();
    } catch (err: unknown) {
      if (!isMountedRef.current || isAbortError(err)) {
        return;
      }
      setSubmitError(mapRecruitmentError(err, 'offer'));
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

    const trimmed = reason.trim();
    if (!trimmed) {
      setReasonError('Lý do từ chối Offer là bắt buộc, không được để trống.');
      reasonInputRef.current?.focus();
      return;
    }
    if (trimmed.length > MAX_REASON_LENGTH) {
      setReasonError('Lý do từ chối không được vượt quá 1000 ký tự.');
      reasonInputRef.current?.focus();
      return;
    }

    setReasonError(null);
    setSubmitError(null);
    setSubmitting(true);
    busyRef.current = true;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const updated = await recruitmentApi.declineMyOffer(
        offer.id,
        { reason: trimmed },
        controller.signal,
      );
      if (!controller.signal.aborted && isMountedRef.current) {
        onSuccess(updated);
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

  const isReasonTooLong = reason.trim().length > MAX_REASON_LENGTH;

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
              Từ chối Offer — {offer.position}
            </h2>
            <p id={descId} className="rj-dialog-subtitle">
              Sau khi từ chối Offer tại <strong>{offer.companyName}</strong>, hồ sơ ứng tuyển tương
              ứng sẽ chuyển sang trạng thái Không đạt và HR sẽ xem được lý do phản hồi của bạn.
            </p>
          </div>

          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-dialog-close"
            aria-label="Đóng hộp thoại từ chối Offer"
            onClick={handleRequestClose}
            disabled={isBusy}
          >
            <Icon name="x" size={20} />
          </button>
        </div>

        <form className="rj-dialog-body" onSubmit={handleSubmit} noValidate>
          {submitError && (
            <div className="rj-alert rj-alert-danger" role="alert" aria-live="assertive">
              <Icon name="alert-circle" size={18} />
              <div className="rj-stack-2 rj-min-w-0">
                <span>
                  <span className="rj-error-state-prefix">Lỗi:</span> <span>{submitError}</span>
                </span>
                {hasConflict && (
                  <div className="rj-row rec-alert-actions">
                    <button
                      ref={reloadBtnRef}
                      type="button"
                      className="rj-btn rj-btn-secondary"
                      onClick={() => void handleRefreshAfterConflict()}
                      disabled={isBusy}
                    >
                      <Icon
                        name={refreshing ? 'spinner' : 'refresh'}
                        size={16}
                        className={refreshing ? 'rj-spin' : undefined}
                      />
                      <span>{refreshing ? 'Đang tải lại...' : 'Tải lại dữ liệu mới nhất'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {refreshedNotice && !submitError && (
            <div className="rj-alert rj-alert-success" role="status" aria-live="polite">
              <Icon name="check-circle" size={18} />
              <span>{refreshedNotice}</span>
            </div>
          )}

          <div className="rj-stack-xs">
            <div className="rj-row-between">
              <label htmlFor={reasonId} className="rj-label">
                Lý do từ chối Offer *
              </label>
              <span
                className={`rec-char-counter rj-tabular-nums ${isReasonTooLong ? 'is-over' : ''}`}
              >
                {reason.trim().length}/1000 ký tự
              </span>
            </div>
            <textarea
              ref={reasonInputRef}
              id={reasonId}
              rows={4}
              className="rj-input rec-textarea"
              value={reason}
              onChange={(event) => {
                const nextValue = event.target.value;
                setReason(nextValue);
                if (nextValue.trim().length > MAX_REASON_LENGTH) {
                  setReasonError('Lý do từ chối không được vượt quá 1000 ký tự.');
                } else if (reasonError) {
                  setReasonError(null);
                }
              }}
              placeholder="Vui lòng nêu rõ lý do từ chối (bắt buộc)..."
              disabled={isBusy}
              aria-invalid={reasonError ? 'true' : undefined}
              aria-describedby={reasonError ? reasonErrorId : undefined}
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
              onClick={handleRequestClose}
              disabled={isBusy}
            >
              Quay lại
            </button>
            <button
              type="submit"
              className="rj-btn rj-btn-destructive"
              disabled={isBusy || isReasonTooLong}
            >
              {submitting ? (
                <>
                  <Icon name="spinner" size={18} className="rj-spin" />
                  <span>Đang gửi...</span>
                </>
              ) : (
                <span>Xác nhận từ chối Offer</span>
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

export const DeclineOfferModal: React.FC<DeclineOfferModalProps> = ({
  offer,
  onClose,
  onSuccess,
  onRefreshOffers,
  onUnavailableAfterRefresh,
  onResolveFallbackFocus,
}) => {
  if (!offer) {
    return null;
  }

  return (
    <DeclineOfferModalContent
      key={offer.id}
      offer={offer}
      onClose={onClose}
      onSuccess={onSuccess}
      onRefreshOffers={onRefreshOffers}
      onUnavailableAfterRefresh={onUnavailableAfterRefresh}
      onResolveFallbackFocus={onResolveFallbackFocus}
    />
  );
};
