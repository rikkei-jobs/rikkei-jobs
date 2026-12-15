import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { MatchScoreBadge } from '../../../shared/components/MatchScoreBadge';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { handleDialogTabTrap, restoreDialogFocus } from '../../../shared/utils/dialogFocusUtils';
import { isAbortError, mapRecruitmentError, recruitmentApi } from '../api/recruitmentApi';
import type { ApplicationProcessDetailResponse, InterviewRoundResponse } from '../types';
import { AddInterviewRoundModal } from './AddInterviewRoundModal';
import { ApplicationStatusBadge } from './ApplicationStatusBadge';
import { ApplicationTimeline } from './ApplicationTimeline';
import { getFocusableElements } from './dialogFocusUtils';
import { HrOfferSection } from './HrOfferSection';
import { InterviewRoundsSection } from './InterviewRoundsSection';
import { ProposeSlotsModal } from './ProposeSlotsModal';
import { SendOfferModal } from './SendOfferModal';
import { StatusTransitionModal } from './StatusTransitionModal';
import { UpdateRoundModal } from './UpdateRoundModal';

export interface BoardApplicationDrawerProps {
  readonly applicationId: number | null;
  readonly readOnly: boolean;
  readonly onClose: () => void;
  readonly onBoardChanged: () => void;
}

export const BoardApplicationDrawer: React.FC<BoardApplicationDrawerProps> = ({
  applicationId,
  readOnly,
  onClose,
  onBoardChanged,
}) => {
  const titleId = useId();
  const isOpen = applicationId !== null;

  const drawerRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const lastChildTriggerRef = useRef<HTMLElement | null>(null);
  const prevHasOpenChildModalRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const isMountedRef = useRef(true);

  const [detail, setDetail] = useState<ApplicationProcessDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [downloadingCv, setDownloadingCv] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const [isAddRoundOpen, setIsAddRoundOpen] = useState(false);
  const [roundToUpdate, setRoundToUpdate] = useState<InterviewRoundResponse | null>(null);
  const [slotModalState, setSlotModalState] = useState<{
    readonly round: InterviewRoundResponse;
    readonly mode: 'propose' | 'reschedule';
  } | null>(null);
  const [isTransitionOpen, setIsTransitionOpen] = useState(false);
  const [isSendOfferOpen, setIsSendOfferOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const hasOpenChildModal =
    isAddRoundOpen ||
    roundToUpdate !== null ||
    slotModalState !== null ||
    isTransitionOpen ||
    isSendOfferOpen;
  const hasOpenChildModalRef = useRef(hasOpenChildModal);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    hasOpenChildModalRef.current = hasOpenChildModal;
  }, [hasOpenChildModal]);

  const captureChildTrigger = useCallback(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && drawerRef.current?.contains(active)) {
      lastChildTriggerRef.current = active;
    } else {
      lastChildTriggerRef.current = null;
    }
  }, []);

  // Restore focus inside the drawer when a child modal closes because restoreDialogFocus
  // returns early whenever any [role="dialog"] (the drawer itself) remains in the DOM.
  useEffect(() => {
    const wasOpen = prevHasOpenChildModalRef.current;
    prevHasOpenChildModalRef.current = hasOpenChildModal;
    if (!wasOpen || hasOpenChildModal || !isOpen) {
      return undefined;
    }

    const restoreFocusInsideDrawer = (clearTrigger: boolean) => {
      if (!isMountedRef.current || !drawerRef.current || hasOpenChildModalRef.current) {
        return;
      }
      const active = document.activeElement;
      const focusInsideDrawer =
        active instanceof HTMLElement &&
        drawerRef.current.contains(active) &&
        active !== drawerRef.current;
      if (focusInsideDrawer) {
        if (clearTrigger) {
          lastChildTriggerRef.current = null;
        }
        return;
      }

      const trigger = lastChildTriggerRef.current;
      if (clearTrigger) {
        lastChildTriggerRef.current = null;
      }
      const isTriggerUsable =
        trigger !== null &&
        document.contains(trigger) &&
        drawerRef.current.contains(trigger) &&
        !('disabled' in trigger && Boolean((trigger as HTMLButtonElement).disabled)) &&
        trigger.getAttribute('aria-disabled') !== 'true';

      const target = isTriggerUsable ? trigger : (closeBtnRef.current ?? drawerRef.current);
      target.focus();
    };

    restoreFocusInsideDrawer(false);
    const timer = window.setTimeout(() => restoreFocusInsideDrawer(true), 0);
    return () => window.clearTimeout(timer);
  }, [hasOpenChildModal, isOpen]);

  useScrollLock(isOpen);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const timer = window.setTimeout(() => {
      const focusable = getFocusableElements(drawerRef.current);
      if (focusable.length > 0) {
        focusable[0].focus();
      } else {
        drawerRef.current?.focus();
      }
    }, 0);

    return () => {
      window.clearTimeout(timer);
      restoreDialogFocus(previousFocusRef.current);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (hasOpenChildModalRef.current || event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      handleDialogTabTrap(event, drawerRef.current);
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const reloadDetailAndBoard = useCallback(() => {
    setRefreshKey((k) => k + 1);
    onBoardChanged();
  }, [onBoardChanged]);

  const refreshDetailInPlace = useCallback(async (): Promise<ApplicationProcessDetailResponse> => {
    if (applicationId === null) {
      throw new Error('Không có hồ sơ ứng tuyển đang mở.');
    }
    const fresh = await recruitmentApi.getApplicationProcessDetail(applicationId);
    if (isMountedRef.current) {
      setDetail(fresh);
      setError(null);
    }
    return fresh;
  }, [applicationId]);

  const handleUnavailableAfterRefresh = useCallback(
    (notice: string) => {
      setIsAddRoundOpen(false);
      setRoundToUpdate(null);
      setSlotModalState(null);
      setIsTransitionOpen(false);
      setIsSendOfferOpen(false);
      setActionNotice(notice);
      onBoardChanged();
    },
    [onBoardChanged],
  );

  useEffect(() => {
    if (applicationId === null) {
      return undefined;
    }

    const controller = new AbortController();
    let active = true;

    const loadDetail = async () => {
      setLoading(true);
      setError(null);
      setDownloadError(null);
      try {
        const data = await recruitmentApi.getApplicationProcessDetail(
          applicationId,
          controller.signal,
        );
        if (!active || controller.signal.aborted) {
          return;
        }
        setDetail(data);
        setLoading(false);
      } catch (err: unknown) {
        if (!active || controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setError(mapRecruitmentError(err, 'detail'));
        setLoading(false);
      }
    };

    void loadDetail();
    return () => {
      active = false;
      controller.abort();
    };
  }, [applicationId, refreshKey]);

  const handleDownloadCv = async () => {
    if (!detail || downloadingCv) {
      return;
    }
    setDownloadingCv(true);
    setDownloadError(null);

    try {
      const { blob, filename } = await recruitmentApi.downloadApplicationProcessCvSnapshot(
        detail.id,
      );
      const objectUrl = URL.createObjectURL(blob);
      try {
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = filename || `cv-don-ung-tuyen-${detail.id}.pdf`;
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch (err: unknown) {
      if (isAbortError(err)) {
        return;
      }
      setDownloadError(mapRecruitmentError(err, 'download'));
    } finally {
      if (isMountedRef.current) {
        setDownloadingCv(false);
      }
    }
  };

  if (applicationId === null) {
    return null;
  }

  const canManage = !readOnly;

  const drawerTree = (
    <div
      className="rj-drawer-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !hasOpenChildModal) {
          onClose();
        }
      }}
    >
      <div
        ref={drawerRef}
        className="rj-drawer rec-drawer-wide rj-stack-md"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <div className="rj-row">
              <h2 id={titleId} className="rj-dialog-title">
                {detail
                  ? detail.candidateName || `Ứng viên #${detail.candidateUserId}`
                  : `Đơn ứng tuyển #${applicationId}`}
              </h2>
              {detail && <ApplicationStatusBadge status={detail.status} />}
              {detail && <MatchScoreBadge score={detail.matchScore} />}
            </div>
            {detail && (
              <p className="rj-dialog-subtitle">
                {detail.jobTitle} • {detail.candidateEmail}
              </p>
            )}
          </div>

          <div className="rj-row">
            {detail && (
              <Link
                to={readOnly ? `/staff/applications/${detail.id}` : `/hr/applications/${detail.id}`}
                state={{ backTo: readOnly ? '/staff/board' : '/hr/board' }}
                className="rj-btn rj-btn-secondary rj-btn-sm"
              >
                <Icon name="eye" size={14} />
                <span>Mở trang chi tiết</span>
              </Link>
            )}
            <button
              ref={closeBtnRef}
              type="button"
              className="rj-btn rj-btn-ghost rj-dialog-close"
              onClick={onClose}
              aria-label="Đóng ngăn chi tiết"
            >
              <Icon name="x" size={18} />
            </button>
          </div>
        </div>

        {loading && (
          <ListSkeleton variant="card" count={2} label="Đang tải hồ sơ chi tiết ứng viên" />
        )}

        {error && (
          <ErrorState
            title="Không thể tải chi tiết đơn ứng tuyển"
            headingLevel={3}
            message={error}
            onRetry={() => setRefreshKey((k) => k + 1)}
          />
        )}

        {!loading && !error && detail && (
          <div className="rj-stack-md">
            {readOnly && (
              <div className="rj-alert rj-alert-info" role="note">
                <Icon name="eye" size={18} />
                <span>
                  Chế độ chỉ đọc (Cán bộ): bạn chỉ có quyền xem thông tin hồ sơ, vòng phỏng vấn và
                  Offer, không thể thao tác chỉnh sửa.
                </span>
              </div>
            )}

            {actionNotice && (
              <div className="rj-alert rj-alert-warning" role="status">
                <Icon name="alert-circle" size={18} />
                <span>{actionNotice}</span>
              </div>
            )}

            <section className="rj-docked-panel" aria-label="Thông tin hồ sơ ứng viên">
              <div className="rj-docked-panel-head">
                <h3 className="rj-docked-panel-title">Hồ sơ &amp; Thao tác nhanh</h3>
                <div className="rj-row">
                  {detail.cvSnapshotUrl && (
                    <button
                      type="button"
                      className="rj-btn rj-btn-secondary rj-btn-sm"
                      onClick={() => void handleDownloadCv()}
                      disabled={downloadingCv}
                    >
                      <Icon
                        name={downloadingCv ? 'spinner' : 'download'}
                        size={14}
                        className={downloadingCv ? 'rj-spin' : undefined}
                      />
                      <span>{downloadingCv ? 'Đang tải CV...' : 'Xem CV PDF'}</span>
                    </button>
                  )}
                  {canManage && detail.allowedTransitions.length > 0 && (
                    <button
                      type="button"
                      className="rj-btn rj-btn-primary rj-btn-sm"
                      onClick={() => {
                        captureChildTrigger();
                        setIsTransitionOpen(true);
                      }}
                    >
                      <Icon name="arrow-right" size={14} />
                      <span>Chuyển trạng thái</span>
                    </button>
                  )}
                </div>
              </div>

              {(downloadError || detail.coverLetter) && (
                <div className="rj-docked-panel-body rj-stack-sm">
                  {downloadError && (
                    <div className="rj-alert rj-alert-danger" role="alert">
                      <Icon name="alert-circle" size={18} />
                      <span>
                        <span className="rj-error-state-prefix">Lỗi:</span>{' '}
                        <span>{downloadError}</span>
                      </span>
                    </div>
                  )}

                  {detail.coverLetter && (
                    <div className="rj-surface-card--inset">
                      <p className="rec-cover-letter-box">
                        <strong>Thư giới thiệu:</strong> {detail.coverLetter}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </section>

            <InterviewRoundsSection
              rounds={detail.rounds}
              applicationStatus={detail.status}
              canManage={canManage}
              canSendOffer={detail.canSendOffer}
              candidateName={detail.candidateName}
              candidateEmail={detail.candidateEmail}
              onAddRound={() => {
                captureChildTrigger();
                setIsAddRoundOpen(true);
              }}
              onUpdateRound={(r) => {
                captureChildTrigger();
                setRoundToUpdate(r);
              }}
              onProposeSlots={(r) => {
                captureChildTrigger();
                setSlotModalState({ round: r, mode: 'propose' });
              }}
              onRescheduleRound={(r) => {
                captureChildTrigger();
                setSlotModalState({ round: r, mode: 'reschedule' });
              }}
            />

            <HrOfferSection
              detail={detail}
              canManage={canManage}
              onOpenSendOffer={() => {
                captureChildTrigger();
                setIsSendOfferOpen(true);
              }}
              onOfferUpdated={() => {
                reloadDetailAndBoard();
              }}
              onRefreshDetail={refreshDetailInPlace}
            />

            <ApplicationTimeline
              applicationId={detail.id}
              currentStatus={detail.status}
              histories={detail.histories}
              showStepper={false}
            />

            {canManage && (
              <>
                <AddInterviewRoundModal
                  applicationId={detail.id}
                  isOpen={isAddRoundOpen}
                  onClose={(opts) => {
                    setIsAddRoundOpen(false);
                    if (opts?.shouldRefresh) {
                      reloadDetailAndBoard();
                    }
                  }}
                  onSuccess={() => {
                    setIsAddRoundOpen(false);
                    reloadDetailAndBoard();
                  }}
                  onRefreshDetail={refreshDetailInPlace}
                  onUnavailableAfterRefresh={handleUnavailableAfterRefresh}
                />
                <UpdateRoundModal
                  isOpen={roundToUpdate !== null}
                  applicationId={detail.id}
                  round={roundToUpdate}
                  onClose={(opts) => {
                    setRoundToUpdate(null);
                    if (opts?.shouldRefresh) {
                      reloadDetailAndBoard();
                    }
                  }}
                  onSuccess={() => {
                    setRoundToUpdate(null);
                    reloadDetailAndBoard();
                  }}
                  onRefreshDetail={refreshDetailInPlace}
                  onUnavailableAfterRefresh={handleUnavailableAfterRefresh}
                />
                <ProposeSlotsModal
                  key={
                    slotModalState
                      ? `${slotModalState.round.id}-${slotModalState.mode}`
                      : 'drawer-propose-closed'
                  }
                  isOpen={slotModalState !== null}
                  round={slotModalState?.round ?? null}
                  mode={slotModalState?.mode ?? 'propose'}
                  onClose={(opts) => {
                    setSlotModalState(null);
                    if (opts?.shouldRefresh) {
                      reloadDetailAndBoard();
                    }
                  }}
                  onSuccess={() => {
                    setSlotModalState(null);
                    reloadDetailAndBoard();
                  }}
                  onRefreshDetail={refreshDetailInPlace}
                  onUnavailableAfterRefresh={handleUnavailableAfterRefresh}
                  onResolveFallbackFocus={() => closeBtnRef.current ?? drawerRef.current}
                />
                <StatusTransitionModal
                  detail={detail}
                  isOpen={isTransitionOpen}
                  onClose={(opts) => {
                    setIsTransitionOpen(false);
                    if (opts?.shouldRefresh) {
                      reloadDetailAndBoard();
                    }
                  }}
                  onSuccess={(updated) => {
                    setIsTransitionOpen(false);
                    setDetail(updated);
                    onBoardChanged();
                  }}
                  onRefreshDetail={refreshDetailInPlace}
                  onUnavailableAfterRefresh={handleUnavailableAfterRefresh}
                />
                <SendOfferModal
                  applicationId={detail.id}
                  defaultPosition={detail.jobTitle}
                  isOpen={isSendOfferOpen}
                  onClose={(opts) => {
                    setIsSendOfferOpen(false);
                    if (opts?.shouldRefresh) {
                      reloadDetailAndBoard();
                    }
                  }}
                  onSuccess={() => {
                    setIsSendOfferOpen(false);
                    reloadDetailAndBoard();
                  }}
                  onRefreshDetail={refreshDetailInPlace}
                  onUnavailableAfterRefresh={handleUnavailableAfterRefresh}
                />
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return drawerTree;
  }

  return createPortal(drawerTree, document.body);
};
