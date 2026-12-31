import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { CompanyAvatar } from '../../../shared/components/Avatar';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { PageHeader } from '../../../shared/components/PageHeader';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import {
  getFocusableElements,
  handleDialogTabTrap,
  restoreDialogFocus,
} from '../../../shared/utils/dialogFocusUtils';
import { getInterviewLapse, isJoinWindowClosed } from '../api/interviewLapse';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  formatApplicationDate,
  formatApplicationDateTime,
  formatApplicationTime,
  isAbortError,
  isRecruitmentConflictError,
  mapRecruitmentError,
  recruitmentApi,
} from '../api/recruitmentApi';
import {
  ApplicationStatusBadge,
  InterviewScheduleStatusBadge,
  InterviewSlotStatusBadge,
} from '../components/ApplicationStatusBadge';
import type {
  CandidateInterviewInvitationResponse,
  InterviewScheduleResponse,
  InterviewSlotResponse,
} from '../types';
import '../styles/recruitment.css';

function formatSlotWindow(startAt: string, endAt: string): string {
  const startTime = formatApplicationTime(startAt);
  const endTime = formatApplicationTime(endAt);
  const datePart = formatApplicationDate(startAt);
  if (startTime && endTime) {
    return `${startTime} – ${endTime} · ${datePart}`;
  }
  return formatApplicationDateTime(startAt);
}

interface PendingSlotConfirmation {
  readonly invitation: CandidateInterviewInvitationResponse;
  readonly slot: InterviewSlotResponse;
}

interface PickSlotConfirmModalProps {
  readonly pending: PendingSlotConfirmation | null;
  readonly onClose: (options?: { readonly shouldRefresh?: boolean }) => void;
  readonly onSuccess: (
    schedule: InterviewScheduleResponse,
    pending: PendingSlotConfirmation,
  ) => void;
  readonly onRefreshInterviews: () => Promise<readonly CandidateInterviewInvitationResponse[]>;
  readonly onUnavailableAfterRefresh: (notice: string) => void;
  readonly onResolveFallbackFocus: () => HTMLElement | null;
}

const PickSlotConfirmModalContent: React.FC<{
  readonly pending: PendingSlotConfirmation;
  readonly onClose: (options?: { readonly shouldRefresh?: boolean }) => void;
  readonly onSuccess: (
    schedule: InterviewScheduleResponse,
    pending: PendingSlotConfirmation,
  ) => void;
  readonly onRefreshInterviews: () => Promise<readonly CandidateInterviewInvitationResponse[]>;
  readonly onUnavailableAfterRefresh: (notice: string) => void;
  readonly onResolveFallbackFocus: () => HTMLElement | null;
}> = ({
  pending,
  onClose,
  onSuccess,
  onRefreshInterviews,
  onUnavailableAfterRefresh,
  onResolveFallbackFocus,
}) => {
  const titleId = useId();
  const descId = useId();

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);
  const reloadBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const busyRef = useRef(false);
  const hasConflictRef = useRef(false);
  const skipRestoreFocusRef = useRef(false);
  const isMountedRef = useRef(true);
  const abortControllerRef = useRef<AbortController | null>(null);
  const onResolveFallbackFocusRef = useRef(onResolveFallbackFocus);

  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [hasConflict, setHasConflict] = useState(false);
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
      if (confirmBtnRef.current) {
        confirmBtnRef.current.focus();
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
          () => onResolveFallbackFocusRef.current() ?? null,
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
      return;
    }
    const focusable = getFocusableElements(dialogRef.current);
    if (focusable.length > 0) {
      focusable[0].focus();
    }
  }, [errorFocusSeq]);

  const handleRefreshAfterConflict = async () => {
    if (busyRef.current) {
      return;
    }
    setRefreshing(true);
    busyRef.current = true;

    try {
      const freshList = await onRefreshInterviews();
      if (!isMountedRef.current) {
        return;
      }
      const freshInv = freshList.find((inv) => inv.roundId === pending.invitation.roundId);
      const freshSlot = freshInv?.slots.find((s) => s.id === pending.slot.id);
      const canPickStatus =
        freshInv?.applicationStatus === 'SCREENING' || freshInv?.applicationStatus === 'INTERVIEW';
      const isUnavailable =
        !freshInv ||
        !canPickStatus ||
        freshInv.activeSchedule !== null ||
        !freshSlot ||
        freshSlot.status !== 'OPEN' ||
        new Date(freshSlot.startAt).getTime() <= Date.now();

      if (isUnavailable) {
        skipRestoreFocusRef.current = true;
        onUnavailableAfterRefresh(
          'Khung giờ hoặc lời mời phỏng vấn này đã thay đổi ở phiên khác và không còn khả dụng.',
        );
        return;
      }

      hasConflictRef.current = false;
      setHasConflict(false);
      setSubmitError(null);
      confirmBtnRef.current?.focus();
    } catch (err: unknown) {
      if (!isMountedRef.current || isAbortError(err)) {
        return;
      }
      setSubmitError(mapRecruitmentError(err, 'interview'));
    } finally {
      busyRef.current = false;
      if (isMountedRef.current) {
        setRefreshing(false);
      }
    }
  };

  const handleConfirmPick = async () => {
    if (busyRef.current) {
      return;
    }

    setSubmitError(null);
    setSubmitting(true);
    busyRef.current = true;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const schedule = await recruitmentApi.pickInterviewSlot(
        pending.invitation.roundId,
        { slotId: pending.slot.id },
        controller.signal,
      );
      if (!controller.signal.aborted && isMountedRef.current) {
        skipRestoreFocusRef.current = true;
        onSuccess(schedule, pending);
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
              Xác nhận chọn khung giờ phỏng vấn
            </h2>
            <p id={descId} className="rj-dialog-subtitle">
              {pending.invitation.jobTitle} · {pending.invitation.companyName} (Vòng #
              {pending.invitation.roundNo})
            </p>
          </div>

          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-dialog-close"
            aria-label="Đóng hộp thoại xác nhận chọn khung giờ"
            onClick={handleRequestClose}
            disabled={isBusy}
          >
            <Icon name="x" size={20} />
          </button>
        </div>

        <div className="rj-dialog-body">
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

          <div className="rj-alert rj-alert-warning" role="note">
            <Icon name="alert-circle" size={18} />
            <div>
              Bạn sắp chọn khung giờ{' '}
              <strong className="rj-tabular-nums">
                {formatSlotWindow(pending.slot.startAt, pending.slot.endAt)}
              </strong>
              . Các khung giờ còn lại sẽ tự động bị hủy và hệ thống sẽ tạo phòng họp Rikkei Meet gửi
              qua email hai bên.
            </div>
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
              ref={confirmBtnRef}
              type="button"
              className="rj-btn rj-btn-primary"
              onClick={() => void handleConfirmPick()}
              disabled={isBusy}
            >
              <Icon
                name={submitting ? 'spinner' : 'check'}
                size={16}
                className={submitting ? 'rj-spin' : undefined}
              />
              <span>{submitting ? 'Đang tạo phòng họp...' : 'Xác nhận chốt lịch'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(dialogTree, document.body);
};

const PickSlotConfirmModal: React.FC<PickSlotConfirmModalProps> = ({
  pending,
  onClose,
  onSuccess,
  onRefreshInterviews,
  onUnavailableAfterRefresh,
  onResolveFallbackFocus,
}) => {
  if (!pending) {
    return null;
  }

  return (
    <PickSlotConfirmModalContent
      key={`${pending.invitation.roundId}-${pending.slot.id}`}
      pending={pending}
      onClose={onClose}
      onSuccess={onSuccess}
      onRefreshInterviews={onRefreshInterviews}
      onUnavailableAfterRefresh={onUnavailableAfterRefresh}
      onResolveFallbackFocus={onResolveFallbackFocus}
    />
  );
};

export const CandidateInterviewsPage: React.FC = () => {
  const [invitations, setInvitations] = useState<readonly CandidateInterviewInvitationResponse[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [pendingPick, setPendingPick] = useState<PendingSlotConfirmation | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [closeRefreshSeq, setCloseRefreshSeq] = useState(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const isMountedRef = useRef(true);
  const pendingFocusCheckRef = useRef(false);
  const pageSectionRef = useRef<HTMLElement | null>(null);
  const successBannerRef = useRef<HTMLDivElement | null>(null);
  const noticeBannerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (actionSuccess && successBannerRef.current) {
      successBannerRef.current.focus();
    }
  }, [actionSuccess]);

  useEffect(() => {
    if (actionNotice && noticeBannerRef.current) {
      noticeBannerRef.current.focus();
    }
  }, [actionNotice]);

  useEffect(() => {
    if (closeRefreshSeq === 0 || !pendingFocusCheckRef.current || pendingPick !== null) {
      return;
    }
    pendingFocusCheckRef.current = false;
    const active = document.activeElement;
    const isLostFocus =
      !active ||
      active === document.body ||
      active === document.documentElement ||
      ('disabled' in active && Boolean((active as HTMLButtonElement).disabled));
    if (isLostFocus) {
      const target = noticeBannerRef.current ?? successBannerRef.current ?? pageSectionRef.current;
      target?.focus();
    }
  }, [closeRefreshSeq, pendingPick]);

  const loadInterviews = useCallback(
    async (
      signal?: AbortSignal,
      background = false,
    ): Promise<readonly CandidateInterviewInvitationResponse[]> => {
      if (!background) {
        setLoading(true);
      }
      setError(null);
      try {
        const data = await recruitmentApi.getMyInterviews(signal);
        const list = Array.isArray(data) ? data : [];
        if (!signal?.aborted && isMountedRef.current) {
          setInvitations(list);
          setNowMs(Date.now());
        }
        return list;
      } catch (err: unknown) {
        if (signal?.aborted || isAbortError(err)) {
          return [];
        }
        if (isMountedRef.current) {
          setError(mapRecruitmentError(err, 'interview'));
        }
        return [];
      } finally {
        if (!signal?.aborted && isMountedRef.current) {
          setLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await recruitmentApi.getMyInterviews(controller.signal);
        if (!controller.signal.aborted && isMountedRef.current) {
          setInvitations(Array.isArray(data) ? data : []);
          setNowMs(Date.now());
        }
      } catch (err: unknown) {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        if (isMountedRef.current) {
          setError(mapRecruitmentError(err, 'interview'));
        }
      } finally {
        if (!controller.signal.aborted && isMountedRef.current) {
          setLoading(false);
        }
      }
    };
    void run();
    return () => controller.abort();
  }, [reloadCount]);

  return (
    <RoleHomeLayout
      roleTitle="Ứng viên"
      roleBadgeClass="rj-role-candidate"
      roleIcon="user"
      description="Lời mời và lịch phỏng vấn của tôi"
      density="airy"
      hideAccountCard
    >
      <section
        ref={pageSectionRef}
        className="rj-stack-lg rj-page"
        aria-label="Lời mời và lịch phỏng vấn"
        tabIndex={-1}
      >
        <PageHeader
          headingLevel={1}
          title="Lời mời & Lịch phỏng vấn"
          subtitle="Chọn khung giờ phù hợp để hệ thống tự động tạo phòng họp Rikkei Meet và gửi lịch hẹn qua email."
          actions={
            <div className="rj-row">
              <Link to="/candidate/applications" className="rj-btn rj-btn-secondary">
                <Icon name="file-check" size={16} />
                <span>Đơn ứng tuyển</span>
              </Link>
              <button
                type="button"
                className="rj-btn rj-btn-secondary"
                onClick={() => setReloadCount((count) => count + 1)}
              >
                <Icon name="refresh" size={16} />
                <span>Làm mới</span>
              </button>
            </div>
          }
        />

        {actionNotice && (
          <div
            ref={noticeBannerRef}
            className="rj-alert rj-alert-warning"
            role="alert"
            aria-live="assertive"
            tabIndex={-1}
          >
            <Icon name="alert-circle" size={18} />
            <span>{actionNotice}</span>
          </div>
        )}

        {actionSuccess && (
          <div
            ref={successBannerRef}
            className="rj-alert rj-alert-success"
            role="status"
            aria-live="polite"
            tabIndex={-1}
          >
            <Icon name="check-circle" size={18} />
            <span>{actionSuccess}</span>
          </div>
        )}

        {loading && (
          <div
            className="rj-stack-md"
            role="status"
            aria-live="polite"
            aria-label="Đang tải danh sách lời mời phỏng vấn"
          >
            <span className="rj-sr-only">Đang tải danh sách lời mời phỏng vấn...</span>
            <div aria-hidden="true">
              <ListSkeleton variant="card" count={2} />
            </div>
          </div>
        )}

        {!loading && error && (
          <ErrorState
            title="Không thể tải danh sách lịch phỏng vấn"
            message={error}
            onRetry={() => setReloadCount((count) => count + 1)}
          />
        )}

        {!loading && !error && invitations.length === 0 && (
          <EmptyState
            icon="calendar"
            title="Bạn chưa có lời mời phỏng vấn nào"
            description="Khi doanh nghiệp đề xuất khung giờ phỏng vấn cho hồ sơ ứng tuyển của bạn, lời mời sẽ hiển thị tại đây."
            action={
              <Link to="/candidate/applications" className="rj-btn rj-btn-primary">
                <span>Xem đơn ứng tuyển</span>
                <Icon name="arrow-right" size={16} />
              </Link>
            }
          />
        )}

        {!loading && !error && invitations.length > 0 && (
          <div className="rj-stack-md">
            {invitations.map((inv) => {
              const cancelledOrPast = inv.scheduleHistory.filter(
                (item) => item.id !== inv.activeSchedule?.id,
              );
              const lapse = getInterviewLapse(inv.slots, inv.scheduleHistory, inv.activeSchedule);
              const joinClosed = isJoinWindowClosed(inv.activeSchedule?.endAt, nowMs);

              return (
                <article
                  key={inv.roundId}
                  className="rj-surface-card rj-stack-md rec-card"
                  aria-label={`${inv.jobTitle} - Vòng ${inv.roundNo}`}
                >
                  <div className="rj-row-between rec-card-header">
                    <div className="rj-row-start rj-flex-1">
                      <CompanyAvatar name={inv.companyName} size="md" />
                      <div className="rj-min-w-0 rj-flex-1">
                        <h2 className="rec-card-title">
                          {inv.jobTitle} — {inv.companyName}
                        </h2>
                        <p className="rec-card-company">
                          <Icon name="calendar" size={16} />
                          <span>
                            Vòng #{inv.roundNo}: {inv.roundName}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="rj-row">
                      <ApplicationStatusBadge status={inv.applicationStatus} />
                      {inv.activeSchedule && (
                        <InterviewScheduleStatusBadge status={inv.activeSchedule.status} />
                      )}
                    </div>
                  </div>

                  <dl className="rj-spec-dl rec-cand-spec-dl">
                    <div className="rj-spec-row">
                      <dt>Đơn ứng tuyển</dt>
                      <dd className="rj-mono rj-tabular-nums">#{inv.applicationId}</dd>
                    </div>
                    <div className="rj-spec-row">
                      <dt>Người phỏng vấn</dt>
                      <dd className="rj-mono rec-inspector-email">{inv.interviewerEmail}</dd>
                    </div>
                    {inv.roundNote && (
                      <div className="rj-spec-row">
                        <dt>Ghi chú vòng phỏng vấn</dt>
                        <dd>{inv.roundNote}</dd>
                      </div>
                    )}
                  </dl>

                  {inv.activeSchedule && (
                    <div className="rj-alert rj-alert-success" role="status">
                      <Icon name="check-circle" size={18} />
                      <div className="rj-row-between rj-flex-1 rj-min-w-0">
                        <div className="rj-stack-xs rj-min-w-0">
                          <strong>
                            Lịch phỏng vấn đã chốt:{' '}
                            <span className="rj-tabular-nums">
                              {formatSlotWindow(
                                inv.activeSchedule.startAt,
                                inv.activeSchedule.endAt,
                              )}
                            </span>
                          </strong>
                          <span className="rj-mono rec-cell-subtext">
                            Phòng họp: {inv.activeSchedule.meetUrl}
                          </span>
                        </div>
                        {joinClosed ? (
                          <span className="rec-status-badge rj-badge-neutral">
                            Đã quá giờ phỏng vấn
                          </span>
                        ) : (
                          <a
                            href={inv.activeSchedule.meetUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rj-btn rj-btn-primary"
                          >
                            <Icon name="eye" size={16} />
                            <span>Vào phòng họp</span>
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {lapse && (
                    <div className="rj-alert rj-alert-danger" role="status">
                      <Icon name="alert-circle" size={18} />
                      <span>
                        {lapse === 'NO_SHOW'
                          ? 'Buổi phỏng vấn đã quá giờ mà chưa có kết quả. Nhà tuyển dụng có thể đề xuất khung giờ mới.'
                          : 'Lời mời đã hết hạn vì không có khung giờ nào được chọn. Nhà tuyển dụng có thể đề xuất khung giờ mới.'}
                      </span>
                    </div>
                  )}

                  {inv.slots.length > 0 && (
                    <div className="rj-stack-sm">
                      <strong className="rec-section-heading">
                        {inv.activeSchedule || lapse
                          ? 'Danh sách khung giờ đã đề xuất'
                          : 'Vui lòng chọn 1 khung giờ phỏng vấn'}
                      </strong>
                      <ul className="rj-list-reset rj-stack-xs">
                        {inv.slots.map((slot) => {
                          const isExpired = new Date(slot.startAt).getTime() <= nowMs;
                          const canPickStatus =
                            inv.applicationStatus === 'SCREENING' ||
                            inv.applicationStatus === 'INTERVIEW';
                          const canPick =
                            canPickStatus &&
                            inv.activeSchedule === null &&
                            slot.status === 'OPEN' &&
                            !isExpired;

                          return (
                            <li
                              key={slot.id}
                              className="rj-surface-card--inset rj-row-between rj-tabular-nums"
                            >
                              <div className="rj-row">
                                <Icon name="clock" size={16} />
                                <strong>{formatSlotWindow(slot.startAt, slot.endAt)}</strong>
                                <InterviewSlotStatusBadge status={slot.status} />
                              </div>

                              {canPick && (
                                <button
                                  type="button"
                                  className="rj-btn rj-btn-primary rj-btn-sm"
                                  onClick={() => setPendingPick({ invitation: inv, slot })}
                                >
                                  <Icon name="check" size={15} />
                                  <span>Chọn khung giờ</span>
                                </button>
                              )}

                              {inv.activeSchedule === null &&
                                slot.status === 'OPEN' &&
                                isExpired && (
                                  <span className="rec-status-badge rj-badge-neutral">
                                    Đã quá hạn
                                  </span>
                                )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {cancelledOrPast.length > 0 && (
                    <section
                      className="rj-surface-card--inset rj-stack-xs"
                      aria-label={`Lịch sử lịch phỏng vấn vòng ${inv.roundNo}`}
                    >
                      <strong className="rj-kpi-label rj-tabular-nums">
                        Lịch sử lịch phỏng vấn ({cancelledOrPast.length})
                      </strong>
                      <ul className="rj-list-reset rj-spec-dl">
                        {cancelledOrPast.map((item) => (
                          <li key={item.id} className="rj-spec-row rj-tabular-nums">
                            <span>{formatSlotWindow(item.startAt, item.endAt)}</span>
                            <InterviewScheduleStatusBadge status={item.status} />
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </article>
              );
            })}
          </div>
        )}

        <PickSlotConfirmModal
          pending={pendingPick}
          onClose={(options) => {
            setPendingPick(null);
            if (options?.shouldRefresh) {
              pendingFocusCheckRef.current = true;
              void loadInterviews(undefined, true).finally(() => {
                if (isMountedRef.current) {
                  setCloseRefreshSeq((count) => count + 1);
                }
              });
            }
          }}
          onSuccess={(schedule, picked) => {
            setPendingPick(null);
            setActionNotice(null);
            setActionSuccess(
              `Đã xác nhận lịch phỏng vấn cho "${picked.invitation.jobTitle}" (${picked.invitation.roundName}). Phòng họp Rikkei Meet: ${schedule.meetUrl}`,
            );
            void loadInterviews(undefined, true);
          }}
          onRefreshInterviews={() => loadInterviews(undefined, true)}
          onUnavailableAfterRefresh={(notice) => {
            setPendingPick(null);
            setActionSuccess(null);
            setActionNotice(notice);
          }}
          onResolveFallbackFocus={() =>
            noticeBannerRef.current ?? successBannerRef.current ?? pageSectionRef.current
          }
        />
      </section>
    </RoleHomeLayout>
  );
};

export default CandidateInterviewsPage;
