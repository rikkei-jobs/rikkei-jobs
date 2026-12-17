import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { jobMatchApi, type JobMatchResponse } from '../../../shared/api/jobMatch';
import { UserAvatar } from '../../../shared/components/Avatar';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { MatchScoreBadge } from '../../../shared/components/MatchScoreBadge';
import { MatchScoreCard } from '../../../shared/components/MatchScoreCard';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import {
  HTTP_URL_PATTERN,
  mapPortfolioError,
  portfolioApi,
} from '../../candidate/api/portfolioApi';
import type { PortfolioProject } from '../../candidate/api/portfolioTypes';
import { AuthenticatedImage } from '../../candidate/components/portfolio/AuthenticatedImage';
import { useAuth } from '../../identity/context/useAuth';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  formatApplicationDateTime,
  getStatusMeta,
  isAbortError,
  mapRecruitmentError,
  recruitmentApi,
} from '../api/recruitmentApi';
import { AddInterviewRoundModal } from '../components/AddInterviewRoundModal';
import { ApplicationProgressStepper } from '../components/ApplicationProgressStepper';
import { ApplicationStatusBadge } from '../components/ApplicationStatusBadge';
import { ApplicationTimeline } from '../components/ApplicationTimeline';
import { formatDisplayDate } from '../../../shared/utils/dateFormat';
import {
  getFocusableElements,
  handleDialogTabTrap,
  restoreDialogFocus,
} from '../../../shared/utils/dialogFocusUtils';
import { HrOfferSection } from '../components/HrOfferSection';
import { InterviewRoundsSection } from '../components/InterviewRoundsSection';
import { ProposeSlotsModal } from '../components/ProposeSlotsModal';
import { SendOfferModal } from '../components/SendOfferModal';
import { StatusTransitionModal } from '../components/StatusTransitionModal';
import { UpdateRoundModal } from '../components/UpdateRoundModal';
import type { ApplicationProcessDetailResponse, InterviewRoundResponse } from '../types';
import { CandidateInternships } from '../../internship';
import '../styles/recruitment.css';

export interface ApplicationDetailPageProps {
  readonly applicationId?: number;
  readonly userRole?: 'HR' | 'STAFF';
  readonly backTo?: string;
  readonly onBack?: () => void;
}

function computeCanSendOffer(
  status: ApplicationProcessDetailResponse['status'],
  rounds: readonly InterviewRoundResponse[],
): boolean {
  if (status !== 'INTERVIEW' || rounds.length === 0) {
    return false;
  }
  if (rounds.some((round) => round.result === 'PENDING')) {
    return false;
  }
  const lastRound = [...rounds].sort((a, b) => a.roundNo - b.roundNo || a.id - b.id).at(-1);
  return lastRound?.result === 'PASS';
}

function resolveSafeBackPath(
  locationState: unknown,
  backToProp: string | undefined,
  effectiveRole: 'HR' | 'STAFF',
): string {
  if (
    locationState &&
    typeof locationState === 'object' &&
    'backTo' in locationState &&
    typeof (locationState as { backTo?: unknown }).backTo === 'string'
  ) {
    const candidatePath = (locationState as { backTo: string }).backTo;
    if (
      (effectiveRole === 'HR' && candidatePath.startsWith('/hr')) ||
      (effectiveRole === 'STAFF' && candidatePath.startsWith('/staff'))
    ) {
      return candidatePath;
    }
  }
  if (backToProp && backToProp.startsWith('/')) {
    return backToProp;
  }
  return effectiveRole === 'STAFF' ? '/staff/applications' : '/hr/recruitment';
}

type HrPortfolioState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'loading'; readonly userId: number }
  | { readonly kind: 'private'; readonly userId: number }
  | { readonly kind: 'empty'; readonly userId: number }
  | { readonly kind: 'error'; readonly userId: number; readonly message: string }
  | {
      readonly kind: 'ready';
      readonly userId: number;
      readonly projects: readonly PortfolioProject[];
    };

interface PortfolioGalleryPreview {
  readonly projectName: string;
  readonly images: readonly { readonly id: number; readonly url: string }[];
}

const HrPortfolioGalleryModal: React.FC<{
  readonly gallery: PortfolioGalleryPreview;
  readonly onClose: () => void;
}> = ({ gallery, onClose }) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useScrollLock(true);

  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const focusable = getFocusableElements(dialogRef.current);
    if (focusable.length > 0) {
      focusable[0].focus();
    } else {
      dialogRef.current?.focus();
    }

    return () => {
      restoreDialogFocus(previousFocusRef.current, () =>
        document.getElementById('rec-process-heading'),
      );
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      handleDialogTabTrap(event, dialogRef.current);
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  const dialog = (
    <div
      className="rj-dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="rj-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <h2 id={titleId} className="rj-dialog-title">
              Ảnh dự án: {gallery.projectName}
            </h2>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-dialog-close"
            onClick={onClose}
            aria-label="Đóng hộp thoại xem ảnh dự án"
          >
            <Icon name="x" size={20} />
          </button>
        </div>
        <div className="rj-dialog-body">
          <ol className="rj-stack-sm rj-list-reset">
            {gallery.images.map((image, idx) => (
              <li key={image.id} className="hs-image-preview rj-stack-xs">
                <span className="rj-form-hint">{idx === 0 ? 'Ảnh bìa' : `Ảnh ${idx + 1}`}</span>
                <AuthenticatedImage
                  src={image.url}
                  alt={`Ảnh ${idx + 1} của ${gallery.projectName}`}
                />
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return dialog;
  }
  return createPortal(dialog, document.body);
};

interface ApplicationDetailContentProps {
  readonly rawId: number;
  readonly isValidId: boolean;
  readonly effectiveRole: 'HR' | 'STAFF';
  readonly canManage: boolean;
  readonly resolvedBackTo: string;
  readonly onBack?: () => void;
}

export const ApplicationDetailPage: React.FC<ApplicationDetailPageProps> = ({
  applicationId: applicationIdProp,
  userRole: userRoleProp,
  backTo: backToProp,
  onBack,
}) => {
  const params = useParams<{ id?: string }>();
  const location = useLocation();
  const { user } = useAuth();

  const rawId = applicationIdProp ?? Number(params.id);
  const isValidId = Number.isInteger(rawId) && rawId > 0;

  const effectiveRole: 'HR' | 'STAFF' = userRoleProp ?? (user?.role === 'HR' ? 'HR' : 'STAFF');
  const canManage = effectiveRole === 'HR';
  const resolvedBackTo = resolveSafeBackPath(location.state, backToProp, effectiveRole);

  return (
    <RoleHomeLayout
      roleTitle={effectiveRole === 'STAFF' ? 'Nhân viên' : 'HR'}
      roleBadgeClass={effectiveRole === 'STAFF' ? 'rj-role-staff' : 'rj-role-hr'}
      roleIcon={effectiveRole === 'STAFF' ? 'briefcase' : 'building'}
      density="dense"
      hideAccountCard
    >
      {/* Key by rawId so route :id transitions reset modals, banners, and abort refs cleanly */}
      <ApplicationDetailContent
        key={isValidId ? `id-${rawId}` : 'invalid'}
        rawId={rawId}
        isValidId={isValidId}
        effectiveRole={effectiveRole}
        canManage={canManage}
        resolvedBackTo={resolvedBackTo}
        onBack={onBack}
      />
    </RoleHomeLayout>
  );
};

const ApplicationDetailContent: React.FC<ApplicationDetailContentProps> = ({
  rawId,
  isValidId,
  canManage,
  resolvedBackTo,
  onBack,
}) => {
  const navigate = useNavigate();

  const [detail, setDetail] = useState<ApplicationProcessDetailResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(isValidId);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState<number>(0);

  const [downloadingCv, setDownloadingCv] = useState<boolean>(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const [transitionOpen, setTransitionOpen] = useState<boolean>(false);
  const [addRoundOpen, setAddRoundOpen] = useState<boolean>(false);
  const [editingRoundId, setEditingRoundId] = useState<number | null>(null);
  const [slotModalState, setSlotModalState] = useState<{
    readonly roundId: number;
    readonly mode: 'propose' | 'reschedule';
  } | null>(null);
  const [sendOfferOpen, setSendOfferOpen] = useState<boolean>(false);

  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [closeRefreshSeq, setCloseRefreshSeq] = useState<number>(0);
  const [portfolioState, setPortfolioState] = useState<HrPortfolioState>({ kind: 'idle' });
  const [portfolioReloadSeq, setPortfolioReloadSeq] = useState<number>(0);
  const [jobMatchReloadSeq, setJobMatchReloadSeq] = useState<number>(0);
  const [jobMatchResult, setJobMatchResult] = useState<{
    readonly key: string;
    readonly data: JobMatchResponse;
  } | null>(null);
  const [jobMatchErrorState, setJobMatchErrorState] = useState<{
    readonly key: string;
    readonly message: string;
  } | null>(null);
  const [previewGallery, setPreviewGallery] = useState<PortfolioGalleryPreview | null>(null);
  const successBannerRef = useRef<HTMLDivElement | null>(null);
  const noticeBannerRef = useRef<HTMLDivElement | null>(null);
  const mainHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const refreshAbortRef = useRef<AbortController | null>(null);
  const refreshSeqRef = useRef<number>(0);
  const portfolioAbortRef = useRef<AbortController | null>(null);
  const portfolioSeqRef = useRef<number>(0);
  const jobMatchAbortRef = useRef<AbortController | null>(null);
  const jobMatchSeqRef = useRef<number>(0);
  const isMountedRef = useRef<boolean>(true);
  const pendingFocusCheckRef = useRef<boolean>(false);
  const openModalStateRef = useRef<{
    transitionOpen: boolean;
    addRoundOpen: boolean;
    editingRoundId: number | null;
    slotModalState: { readonly roundId: number; readonly mode: 'propose' | 'reschedule' } | null;
    sendOfferOpen: boolean;
  }>({
    transitionOpen: false,
    addRoundOpen: false,
    editingRoundId: null,
    slotModalState: null,
    sendOfferOpen: false,
  });

  const editingRound =
    detail && detail.status === 'INTERVIEW' && editingRoundId !== null
      ? (detail.rounds.find((round) => round.id === editingRoundId) ?? null)
      : null;

  const slotModalRound =
    detail &&
    (detail.status === 'SCREENING' || detail.status === 'INTERVIEW') &&
    slotModalState !== null
      ? (detail.rounds.find(
          (round) => round.id === slotModalState.roundId && round.result === 'PENDING',
        ) ?? null)
      : null;

  useEffect(() => {
    openModalStateRef.current = {
      transitionOpen,
      addRoundOpen,
      editingRoundId,
      slotModalState,
      sendOfferOpen,
    };
  }, [transitionOpen, addRoundOpen, editingRoundId, slotModalState, sendOfferOpen]);

  // Keep passive useEffect (not useLayoutEffect) so this runs after child modal useEffect cleanup focus restoration.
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
    if (
      closeRefreshSeq === 0 ||
      !pendingFocusCheckRef.current ||
      transitionOpen ||
      addRoundOpen ||
      editingRound !== null ||
      slotModalRound !== null ||
      sendOfferOpen
    ) {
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
      if (noticeBannerRef.current) {
        noticeBannerRef.current.focus();
      } else {
        mainHeadingRef.current?.focus();
      }
    }
  }, [closeRefreshSeq, transitionOpen, addRoundOpen, editingRound, slotModalRound, sendOfferOpen]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      refreshSeqRef.current += 1;
      refreshAbortRef.current?.abort();
      portfolioSeqRef.current += 1;
      portfolioAbortRef.current?.abort();
    };
  }, []);

  const clearOpenModals = useCallback(() => {
    setTransitionOpen(false);
    setAddRoundOpen(false);
    setEditingRoundId(null);
    setSlotModalState(null);
    setSendOfferOpen(false);
    openModalStateRef.current = {
      transitionOpen: false,
      addRoundOpen: false,
      editingRoundId: null,
      slotModalState: null,
      sendOfferOpen: false,
    };
  }, []);

  const refreshDetailInPlace = useCallback(async (): Promise<ApplicationProcessDetailResponse> => {
    refreshAbortRef.current?.abort();
    const seq = ++refreshSeqRef.current;
    const controller = new AbortController();
    refreshAbortRef.current = controller;

    // Treat superseded or aborted refreshes as aborted even if a mock/parser rejects with a non-AbortError.
    const isStaleOrAborted = () =>
      !isMountedRef.current || controller.signal.aborted || refreshSeqRef.current !== seq;

    try {
      const fresh = await recruitmentApi.getApplicationProcessDetail(rawId, controller.signal);
      if (isStaleOrAborted()) {
        throw new DOMException('Aborted', 'AbortError');
      }
      setDetail(fresh);
      setLoading(false);
      setError(null);
      return fresh;
    } catch (err: unknown) {
      if (isStaleOrAborted()) {
        throw new DOMException('Aborted', 'AbortError');
      }
      throw err;
    }
  }, [rawId]);

  const handleUnavailableAfterRefresh = useCallback(
    (notice: string) => {
      clearOpenModals();
      setActionSuccess(null);
      setActionNotice(notice);
    },
    [clearOpenModals],
  );

  const reconcileModalsWithFreshDetail = useCallback(
    (fresh: ApplicationProcessDetailResponse): boolean => {
      const {
        transitionOpen: wasTransitionOpen,
        addRoundOpen: wasAddRoundOpen,
        editingRoundId: prevEditingRoundId,
        slotModalState: prevSlotModalState,
        sendOfferOpen: wasSendOfferOpen,
      } = openModalStateRef.current;

      if (wasTransitionOpen && fresh.allowedTransitions.length === 0) {
        handleUnavailableAfterRefresh(
          'Hồ sơ đã được cập nhật ở phiên khác và không còn bước chuyển trạng thái nào khả dụng.',
        );
        return true;
      }
      if (wasAddRoundOpen && fresh.status !== 'SCREENING' && fresh.status !== 'INTERVIEW') {
        handleUnavailableAfterRefresh(
          'Hồ sơ đã chuyển sang trạng thái mới và không còn cho phép thêm vòng phỏng vấn.',
        );
        return true;
      }
      if (prevEditingRoundId !== null) {
        if (fresh.status !== 'INTERVIEW') {
          handleUnavailableAfterRefresh(
            'Hồ sơ không còn ở giai đoạn Phỏng vấn hoặc vòng phỏng vấn này không còn khả dụng để cập nhật.',
          );
          return true;
        }
        if (!fresh.rounds.some((round) => round.id === prevEditingRoundId)) {
          setEditingRoundId(null);
          openModalStateRef.current.editingRoundId = null;
          return true;
        }
      }
      if (prevSlotModalState !== null) {
        const freshRound = fresh.rounds.find((round) => round.id === prevSlotModalState.roundId);
        const canScheduleStatus = fresh.status === 'SCREENING' || fresh.status === 'INTERVIEW';
        const isUnavailable =
          !canScheduleStatus ||
          !freshRound ||
          freshRound.result !== 'PENDING' ||
          (prevSlotModalState.mode === 'propose' && freshRound.activeSchedule != null);
        if (isUnavailable) {
          handleUnavailableAfterRefresh(
            'Hồ sơ hoặc vòng phỏng vấn đã thay đổi và không còn khả dụng cho thao tác xếp lịch này.',
          );
          return true;
        }
      }
      if (wasSendOfferOpen && (fresh.offer != null || !fresh.canSendOffer)) {
        handleUnavailableAfterRefresh(
          'Hồ sơ đã được cập nhật ở phiên khác và không còn đủ điều kiện gửi Offer mới.',
        );
        return true;
      }
      return false;
    },
    [handleUnavailableAfterRefresh],
  );

  const handleCloseAfterConflict = useCallback(() => {
    void refreshDetailInPlace()
      .then((fresh) => {
        if (!isMountedRef.current) {
          return;
        }
        reconcileModalsWithFreshDetail(fresh);
        // Check focus only after async refetch commits so unmounted or disabled triggers are caught.
        pendingFocusCheckRef.current = true;
        setCloseRefreshSeq((count) => count + 1);
      })
      .catch((err: unknown) => {
        if (!isMountedRef.current || isAbortError(err)) {
          return;
        }
        clearOpenModals();
        setError(mapRecruitmentError(err, 'detail'));
        pendingFocusCheckRef.current = true;
        setCloseRefreshSeq((count) => count + 1);
      });
  }, [clearOpenModals, reconcileModalsWithFreshDetail, refreshDetailInPlace]);

  const handleNavigateBack = useCallback(() => {
    clearOpenModals();
    if (onBack) {
      onBack();
    } else {
      navigate(resolvedBackTo);
    }
  }, [clearOpenModals, navigate, onBack, resolvedBackTo]);

  useEffect(() => {
    if (!isValidId) {
      return undefined;
    }

    refreshAbortRef.current?.abort();
    const seq = ++refreshSeqRef.current;
    const controller = new AbortController();
    refreshAbortRef.current = controller;

    // Share sequence and abort guard with refreshDetailInPlace so stale loadDetail cannot clobber newer refreshes.
    const isStaleOrAborted = () =>
      !isMountedRef.current || controller.signal.aborted || refreshSeqRef.current !== seq;

    const loadDetail = async () => {
      try {
        setLoading(true);
        setError(null);
        setDownloadError(null);
        const response = await recruitmentApi.getApplicationProcessDetail(rawId, controller.signal);
        if (isStaleOrAborted()) {
          return;
        }
        setDetail(response);
        if (reconcileModalsWithFreshDetail(response)) {
          pendingFocusCheckRef.current = true;
          setCloseRefreshSeq((count) => count + 1);
        }
      } catch (err: unknown) {
        if (isStaleOrAborted() || isAbortError(err)) {
          return;
        }
        clearOpenModals();
        setError(mapRecruitmentError(err, 'detail'));
      } finally {
        if (!isStaleOrAborted()) {
          setLoading(false);
        }
      }
    };

    void loadDetail();

    return () => {
      refreshSeqRef.current += 1;
      controller.abort();
      if (refreshAbortRef.current === controller) {
        refreshAbortRef.current = null;
      }
    };
  }, [clearOpenModals, isValidId, rawId, reconcileModalsWithFreshDetail, reloadCount]);

  const candidateUserId = detail?.candidateUserId;
  const detailJobId = detail?.jobId;
  const canFetchJobMatch = Boolean(
    detailJobId && detailJobId > 0 && candidateUserId && candidateUserId > 0,
  );
  const currentJobMatchKey = canFetchJobMatch
    ? `${detailJobId}:${candidateUserId}:${jobMatchReloadSeq}`
    : '';

  useEffect(() => {
    if (!canFetchJobMatch || !detailJobId || !candidateUserId) {
      return undefined;
    }

    jobMatchAbortRef.current?.abort();
    const seq = ++jobMatchSeqRef.current;
    const controller = new AbortController();
    jobMatchAbortRef.current = controller;

    const isStaleOrAborted = () =>
      !isMountedRef.current || controller.signal.aborted || jobMatchSeqRef.current !== seq;

    jobMatchApi
      .getCandidateJobMatch(detailJobId, candidateUserId, controller.signal)
      .then((res) => {
        if (isStaleOrAborted()) {
          return;
        }
        setJobMatchErrorState(null);
        setJobMatchResult({ key: currentJobMatchKey, data: res });
      })
      .catch((err: unknown) => {
        if (isStaleOrAborted() || isAbortError(err)) {
          return;
        }
        setJobMatchErrorState({
          key: currentJobMatchKey,
          message: mapRecruitmentError(err, 'detail') || 'Không thể tải điểm khớp kỹ năng JD.',
        });
      });

    return () => {
      jobMatchSeqRef.current += 1;
      controller.abort();
      if (jobMatchAbortRef.current === controller) {
        jobMatchAbortRef.current = null;
      }
    };
  }, [canFetchJobMatch, detailJobId, candidateUserId, currentJobMatchKey]);

  const jobMatchLoading =
    canFetchJobMatch &&
    jobMatchResult?.key !== currentJobMatchKey &&
    jobMatchErrorState?.key !== currentJobMatchKey;
  const activeJobMatch =
    canFetchJobMatch && jobMatchResult?.key === currentJobMatchKey ? jobMatchResult.data : null;
  const activeJobMatchError =
    canFetchJobMatch && jobMatchErrorState?.key === currentJobMatchKey
      ? jobMatchErrorState.message
      : null;

  useEffect(() => {
    if (!canManage || !candidateUserId || candidateUserId <= 0) {
      return undefined;
    }

    portfolioAbortRef.current?.abort();
    const seq = ++portfolioSeqRef.current;
    const controller = new AbortController();
    portfolioAbortRef.current = controller;

    const isStaleOrAborted = () =>
      !isMountedRef.current || controller.signal.aborted || portfolioSeqRef.current !== seq;

    const loadPortfolio = async () => {
      setPortfolioState({ kind: 'loading', userId: candidateUserId });
      try {
        const projects = await portfolioApi.getCandidatePortfolio(
          candidateUserId,
          controller.signal,
        );
        if (isStaleOrAborted()) {
          return;
        }
        if (projects.length === 0) {
          setPortfolioState({ kind: 'empty', userId: candidateUserId });
        } else {
          setPortfolioState({ kind: 'ready', userId: candidateUserId, projects });
        }
      } catch (err: unknown) {
        if (isStaleOrAborted() || isAbortError(err)) {
          return;
        }
        if (err instanceof ApiError && err.status === 404) {
          setPortfolioState({ kind: 'private', userId: candidateUserId });
          return;
        }
        setPortfolioState({
          kind: 'error',
          userId: candidateUserId,
          message: mapPortfolioError(err) || 'Không thể tải portfolio ứng viên.',
        });
      }
    };

    void loadPortfolio();

    return () => {
      portfolioSeqRef.current += 1;
      controller.abort();
      if (portfolioAbortRef.current === controller) {
        portfolioAbortRef.current = null;
      }
    };
  }, [canManage, candidateUserId, portfolioReloadSeq]);

  const effectivePortfolioState: HrPortfolioState =
    !canManage || !candidateUserId || candidateUserId <= 0
      ? { kind: 'idle' }
      : portfolioState.kind === 'idle' || portfolioState.userId !== candidateUserId
        ? { kind: 'loading', userId: candidateUserId }
        : portfolioState;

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
      setDownloadingCv(false);
    }
  };

  const renderBackAction = () => {
    if (onBack) {
      return (
        <button type="button" className="rj-btn rj-btn-ghost rec-back-btn" onClick={onBack}>
          <Icon name="arrow-left" size={16} />
          <span>Quay lại danh sách</span>
        </button>
      );
    }
    return (
      <Link to={resolvedBackTo} className="rj-btn rj-btn-ghost rec-back-btn">
        <Icon name="arrow-left" size={16} />
        <span>Quay lại danh sách</span>
      </Link>
    );
  };

  let pageBody: React.ReactNode;

  if (!isValidId) {
    pageBody = (
      <section className="rj-stack-lg rj-page" aria-labelledby="rec-process-heading">
        {renderBackAction()}
        <div className="rj-error-state" role="alert">
          <div className="rj-error-state-body">
            <Icon name="alert-circle" size={20} className="rj-error-state-icon" />
            <div className="rj-error-state-content rj-stack-xs">
              <h1 id="rec-process-heading" className="rj-error-state-title">
                Mã hồ sơ không hợp lệ
              </h1>
              <p className="rj-error-state-message">
                <span className="rj-error-state-prefix">Lỗi:</span> Không thể mở chi tiết hồ sơ ứng
                tuyển với mã định danh hiện tại.
              </p>
            </div>
          </div>
        </div>
      </section>
    );
  } else if (loading && !detail) {
    pageBody = (
      <section className="rj-stack-lg rj-page" aria-labelledby="rec-process-heading">
        {renderBackAction()}
        <h1 id="rec-process-heading" className="rec-detail-title">
          Chi tiết hồ sơ ứng tuyển
        </h1>
        <ListSkeleton variant="card" count={2} label="Đang tải chi tiết hồ sơ ứng tuyển" />
      </section>
    );
  } else if (error || !detail) {
    pageBody = (
      <section className="rj-stack-lg rj-page" aria-labelledby="rec-process-heading">
        {renderBackAction()}
        <div className="rj-error-state" role="alert">
          <div className="rj-error-state-body">
            <Icon name="alert-circle" size={20} className="rj-error-state-icon" />
            <div className="rj-error-state-content rj-stack-xs">
              <h1
                id="rec-process-heading"
                ref={mainHeadingRef}
                className="rj-error-state-title"
                tabIndex={-1}
              >
                Không thể tải chi tiết hồ sơ ứng tuyển
              </h1>
              <p className="rj-error-state-message">
                <span className="rj-error-state-prefix">Lỗi:</span>{' '}
                <span>{error || 'Không tìm thấy hồ sơ ứng tuyển yêu cầu.'}</span>
              </p>
              <div className="rj-row rec-filter-actions">
                <button
                  type="button"
                  className="rj-btn rj-btn-primary"
                  onClick={() => setReloadCount((count) => count + 1)}
                >
                  <Icon name="refresh" size={16} />
                  <span>Thử lại</span>
                </button>
                <button
                  type="button"
                  className="rj-btn rj-btn-secondary"
                  onClick={() => {
                    if (onBack) {
                      onBack();
                    } else {
                      navigate(resolvedBackTo);
                    }
                  }}
                >
                  <span>Về danh sách</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  } else {
    const candidateDisplayName =
      detail.candidateName && detail.candidateName.trim().length > 0
        ? detail.candidateName
        : `Ứng viên #${detail.candidateUserId}`;
    const sortedHistories = [...detail.histories].sort((a, b) => {
      const timeDiff = Date.parse(a.createdAt) - Date.parse(b.createdAt);
      return Number.isNaN(timeDiff) || timeDiff === 0 ? a.id - b.id : timeDiff;
    });
    const clampedScore = Math.min(Math.max(detail.matchScore, 0), 100);

    pageBody = (
      <section className="rj-stack-md rj-page" aria-labelledby="rec-process-heading">
        <header className="rj-cmd-header rec-detail-cmd-header">
          <div className="rj-row-start rj-flex-1 rec-detail-cmd-left">
            <UserAvatar name={candidateDisplayName} size="lg" />
            <div className="rj-cmd-header-main">
              <div className="rj-cmd-kicker">
                Hồ sơ ứng tuyển #{detail.id} • {detail.jobTitle}
              </div>
              <h1
                id="rec-process-heading"
                ref={mainHeadingRef}
                className="rj-cmd-title rec-detail-title"
                tabIndex={-1}
              >
                {candidateDisplayName}
              </h1>
              <p className="rj-cmd-sub rec-card-company">
                <Icon name="briefcase" size={15} />
                <span>{detail.companyName}</span>
              </p>
            </div>
          </div>

          <div className="rj-cmd-actions">
            <span className={`rj-role-badge ${canManage ? 'rj-role-hr' : 'rj-role-staff'}`}>
              <Icon name={canManage ? 'user-check' : 'file-text'} size={14} />
              <span>{canManage ? 'Quản lý tuyển dụng' : 'Chế độ theo dõi chỉ đọc'}</span>
            </span>

            {renderBackAction()}

            <button
              type="button"
              className="rj-btn rj-btn-secondary"
              onClick={handleDownloadCv}
              disabled={downloadingCv}
            >
              {downloadingCv ? (
                <>
                  <Icon name="spinner" size={16} className="rj-spin" />
                  <span>Đang tải tệp...</span>
                </>
              ) : (
                <>
                  <Icon name="download" size={16} />
                  <span>Tải bản CV đã nộp</span>
                </>
              )}
            </button>

            {canManage && detail.allowedTransitions.length > 0 && (
              <button
                type="button"
                className="rj-btn rj-btn-primary"
                onClick={() => {
                  setActionSuccess(null);
                  setActionNotice(null);
                  openModalStateRef.current.transitionOpen = true;
                  setTransitionOpen(true);
                }}
              >
                <Icon name="arrow-right" size={16} />
                <span>Chuyển trạng thái đơn</span>
              </button>
            )}
          </div>
        </header>

        {actionNotice && (
          <div
            ref={noticeBannerRef}
            className="rj-alert rj-alert-warning"
            role="alert"
            aria-live="assertive"
            tabIndex={-1}
          >
            <Icon name="alert-circle" size={20} />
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
            <Icon name="check-circle" size={20} />
            <span>{actionSuccess}</span>
          </div>
        )}

        {downloadError && (
          <div className="rj-alert rj-alert-danger" role="alert">
            <Icon name="alert-circle" size={18} />
            <span>
              <span className="rj-error-state-prefix">Lỗi:</span> <span>{downloadError}</span>
            </span>
          </div>
        )}

        <section
          className="rj-docked-panel rj-docked-panel-body rec-detail-stage-band"
          aria-label="Tiến trình xử lý hồ sơ"
        >
          <ApplicationProgressStepper
            applicationId={detail.id}
            status={detail.status}
            histories={sortedHistories}
          />
        </section>

        <div className="rj-split-console rj-split-inspector-right rec-inspector-workspace">
          <div className="rj-stack-md rj-min-w-0 rec-detail-primary">
            <InterviewRoundsSection
              rounds={detail.rounds}
              canManage={canManage}
              canSendOffer={detail.canSendOffer}
              applicationStatus={detail.status}
              candidateName={detail.candidateName}
              candidateEmail={detail.candidateEmail}
              onAddRound={() => {
                setActionSuccess(null);
                setActionNotice(null);
                openModalStateRef.current.addRoundOpen = true;
                setAddRoundOpen(true);
              }}
              onUpdateRound={(round) => {
                setActionSuccess(null);
                setActionNotice(null);
                openModalStateRef.current.editingRoundId = round.id;
                setEditingRoundId(round.id);
              }}
              onProposeSlots={(round) => {
                const nextState = { roundId: round.id, mode: 'propose' as const };
                setActionSuccess(null);
                setActionNotice(null);
                openModalStateRef.current.slotModalState = nextState;
                setSlotModalState(nextState);
              }}
              onRescheduleRound={(round) => {
                const nextState = { roundId: round.id, mode: 'reschedule' as const };
                setActionSuccess(null);
                setActionNotice(null);
                openModalStateRef.current.slotModalState = nextState;
                setSlotModalState(nextState);
              }}
            />

            <HrOfferSection
              detail={detail}
              canManage={canManage}
              onOpenSendOffer={() => {
                setActionSuccess(null);
                setActionNotice(null);
                openModalStateRef.current.sendOfferOpen = true;
                setSendOfferOpen(true);
              }}
              onOfferUpdated={(updatedOffer) => {
                setDetail((prev) =>
                  prev
                    ? {
                        ...prev,
                        offer: updatedOffer,
                        updatedAt: updatedOffer.updatedAt,
                      }
                    : prev,
                );
                setActionNotice(null);
                setActionSuccess('Đã xác nhận ứng viên bắt đầu làm việc thành công.');
                setReloadCount((count) => count + 1);
              }}
              onRefreshDetail={refreshDetailInPlace}
              showInlineSuccessFeedback={false}
            />

            <article className="rj-docked-panel" aria-labelledby="rec-cover-letter-heading">
              <div className="rj-docked-panel-head">
                <h2 id="rec-cover-letter-heading" className="rj-docked-panel-title">
                  Thư giới thiệu
                </h2>
                <span className="rj-badge rj-badge-neutral rj-mono rj-tabular-nums">
                  CV #{detail.cvId}
                </span>
              </div>
              <div className="rj-docked-panel-body">
                <p className="rj-surface-card--inset rec-cover-letter-box">
                  {detail.coverLetter && detail.coverLetter.trim().length > 0
                    ? detail.coverLetter
                    : 'Không có thư giới thiệu kèm theo hồ sơ này.'}
                </p>
              </div>
            </article>

            <MatchScoreCard
              match={activeJobMatch}
              loading={jobMatchLoading}
              error={activeJobMatchError}
              onRetry={() => setJobMatchReloadSeq((seq) => seq + 1)}
              headingLevel={2}
              title="Phân tích khớp kỹ năng JD (70/30)"
              subtitle="Chỉ tính điểm kỹ năng đã xác thực (70% bắt buộc, 30% ưu tiên)"
            />

            {canManage && (
              <article className="rj-docked-panel" aria-labelledby="rec-hr-portfolio-heading">
                <div className="rj-docked-panel-head">
                  <h2 id="rec-hr-portfolio-heading" className="rj-docked-panel-title">
                    Portfolio công khai của ứng viên
                  </h2>
                  {effectivePortfolioState.kind === 'ready' && (
                    <span className="rj-badge rj-badge-success rj-tabular-nums">
                      Công khai · {effectivePortfolioState.projects.length} dự án
                    </span>
                  )}
                </div>
                <div className="rj-docked-panel-body">
                  {effectivePortfolioState.kind === 'loading' && (
                    <ListSkeleton variant="card" count={1} label="Đang tải portfolio ứng viên..." />
                  )}
                  {effectivePortfolioState.kind === 'private' && (
                    <EmptyState
                      compact
                      icon="lock"
                      headingLevel={3}
                      title="Ứng viên chưa công khai hồ sơ"
                      description="Ứng viên đang đặt hồ sơ ở chế độ riêng tư nên các dự án portfolio không hiển thị."
                    />
                  )}
                  {effectivePortfolioState.kind === 'empty' && (
                    <EmptyState
                      compact
                      icon="briefcase"
                      headingLevel={3}
                      title="Ứng viên chưa có dự án công khai"
                      description="Hồ sơ đã công khai nhưng chưa có dự án nào được bật hiển thị."
                    />
                  )}
                  {effectivePortfolioState.kind === 'error' && (
                    <ErrorState
                      headingLevel={3}
                      message={effectivePortfolioState.message}
                      onRetry={() => setPortfolioReloadSeq((count) => count + 1)}
                    />
                  )}
                  {effectivePortfolioState.kind === 'ready' && (
                    <ul className="rj-stack-md rj-list-reset">
                      {effectivePortfolioState.projects.map((project, index) => {
                        const images = project.media.filter((item) => item.type === 'IMAGE');
                        const cover = images[0];
                        const tags = project.techStack
                          ? project.techStack
                              .split(',')
                              .map((tag) => tag.trim())
                              .filter(Boolean)
                          : [];
                        const repoUrl =
                          project.repoUrl && HTTP_URL_PATTERN.test(project.repoUrl.trim())
                            ? project.repoUrl.trim()
                            : null;
                        const demoUrl =
                          project.demoUrl && HTTP_URL_PATTERN.test(project.demoUrl.trim())
                            ? project.demoUrl.trim()
                            : null;

                        return (
                          <li
                            key={project.id}
                            className={`rj-surface-card--inset hs-portfolio-card${
                              cover ? '' : ' hs-portfolio-card--no-cover'
                            }`}
                          >
                            {cover ? (
                              <div className="hs-cover">
                                <span className="rj-badge rj-badge-neutral rj-mono rj-tabular-nums hs-order-chip">
                                  #{index + 1}
                                </span>
                                <AuthenticatedImage
                                  key={cover.url}
                                  src={cover.url}
                                  alt={`Ảnh bìa dự án ${project.name}`}
                                />
                              </div>
                            ) : null}

                            <div className="rj-stack-sm rj-min-w-0">
                              {!cover ? (
                                <div className="rj-row">
                                  <span className="rj-badge rj-badge-neutral rj-mono rj-tabular-nums">
                                    #{index + 1}
                                  </span>
                                  <span className="rj-badge rj-badge-neutral">Chưa có ảnh</span>
                                </div>
                              ) : null}

                              <div className="rj-row-between rj-items-start">
                                <div className="rj-stack-xs rj-min-w-0">
                                  <h3 className="rec-section-heading">{project.name}</h3>
                                  {project.role && <p className="rj-cmd-sub">{project.role}</p>}
                                  {(project.startDate || project.endDate) && (
                                    <p className="rj-form-hint rj-tabular-nums">
                                      {formatDisplayDate(project.startDate, '—')} –{' '}
                                      {formatDisplayDate(project.endDate, 'Hiện tại')}
                                    </p>
                                  )}
                                </div>
                                {project.verified && (
                                  <span className="rj-badge rj-badge-success">
                                    <Icon name="badge-check" size={14} aria-hidden />
                                    <span>Thực tập IOC – đã xác thực</span>
                                  </span>
                                )}
                              </div>

                              {project.description && (
                                <p className="rj-cmd-sub">{project.description}</p>
                              )}

                              {tags.length > 0 && (
                                <ul className="rj-row rj-list-reset">
                                  {tags.map((tag) => (
                                    <li key={tag} className="rj-badge rj-badge-neutral">
                                      {tag}
                                    </li>
                                  ))}
                                </ul>
                              )}

                              {(repoUrl || demoUrl || images.length > 1) && (
                                <div className="rj-row">
                                  {demoUrl && (
                                    <a
                                      href={demoUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="rj-btn rj-btn-secondary rj-btn-sm"
                                    >
                                      Xem demo
                                    </a>
                                  )}
                                  {repoUrl && (
                                    <a
                                      href={repoUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="rj-btn rj-btn-ghost rj-btn-sm"
                                    >
                                      Mã nguồn
                                    </a>
                                  )}
                                  {images.length > 1 && (
                                    <button
                                      type="button"
                                      className="rj-btn rj-btn-ghost rj-btn-sm"
                                      onClick={() =>
                                        setPreviewGallery({
                                          projectName: project.name,
                                          images: images.map((img) => ({
                                            id: img.id,
                                            url: img.url,
                                          })),
                                        })
                                      }
                                    >
                                      Xem {images.length} ảnh
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </article>
            )}

            {canManage && (
              <CandidateInternships
                userId={detail.candidateUserId}
                candidateName={candidateDisplayName}
                headingLevel={2}
                quietNotFound
              />
            )}

            <ApplicationTimeline
              applicationId={detail.id}
              currentStatus={detail.status}
              histories={detail.histories}
              showStepper={false}
            />
          </div>

          <aside
            className="rj-inspector-rail rj-sticky-pane rec-detail-inspector"
            aria-label="Thông số hồ sơ"
          >
            <div className="rj-row-between">
              <h2 className="rj-docked-panel-title">Thông số hồ sơ</h2>
              <ApplicationStatusBadge status={detail.status} />
            </div>

            <div className="rj-stack-xs">
              <span className="rj-kpi-label">Độ phù hợp năng lực</span>
              <div className="rj-row-between">
                <MatchScoreBadge score={detail.matchScore} />
              </div>
              <div className="rec-progress-track" aria-hidden="true">
                <div className="rec-progress-fill" style={{ width: `${clampedScore}%` }} />
              </div>
            </div>

            <dl className="rj-spec-dl rec-inspector-dl">
              <div className="rj-spec-row">
                <dt>Mã hồ sơ</dt>
                <dd className="rj-mono rj-tabular-nums">#{detail.id}</dd>
              </div>
              <div className="rj-spec-row">
                <dt>Vị trí</dt>
                <dd>{detail.jobTitle}</dd>
              </div>
              <div className="rj-spec-row">
                <dt>Doanh nghiệp</dt>
                <dd>{detail.companyName}</dd>
              </div>
              <div className="rj-spec-row">
                <dt>Email ứng viên</dt>
                <dd className="rj-mono rec-inspector-email">
                  {detail.candidateEmail || 'Chưa cập nhật'}
                </dd>
              </div>
              <div className="rj-spec-row">
                <dt>Trạng thái hiện tại</dt>
                <dd>{getStatusMeta(detail.status).label}</dd>
              </div>
              <div className="rj-spec-row">
                <dt>Ngày nộp đơn</dt>
                <dd className="rj-tabular-nums">{formatApplicationDateTime(detail.createdAt)}</dd>
              </div>
              <div className="rj-spec-row">
                <dt>Cập nhật gần nhất</dt>
                <dd className="rj-tabular-nums">{formatApplicationDateTime(detail.updatedAt)}</dd>
              </div>
            </dl>
          </aside>
        </div>

        {canManage && (
          <>
            <StatusTransitionModal
              isOpen={transitionOpen}
              detail={detail}
              onClose={(options) => {
                openModalStateRef.current.transitionOpen = false;
                setTransitionOpen(false);
                if (options?.shouldRefresh) {
                  handleCloseAfterConflict();
                }
              }}
              onSuccess={(updated) => {
                setDetail(updated);
                openModalStateRef.current.transitionOpen = false;
                setTransitionOpen(false);
                setActionNotice(null);
                setActionSuccess('Đã cập nhật trạng thái hồ sơ thành công.');
              }}
              onRefreshDetail={refreshDetailInPlace}
              onUnavailableAfterRefresh={handleUnavailableAfterRefresh}
              onNavigateBack={handleNavigateBack}
            />

            <AddInterviewRoundModal
              isOpen={addRoundOpen}
              applicationId={detail.id}
              onClose={(options) => {
                openModalStateRef.current.addRoundOpen = false;
                setAddRoundOpen(false);
                if (options?.shouldRefresh) {
                  handleCloseAfterConflict();
                }
              }}
              onSuccess={(createdRound) => {
                setDetail((prev) => {
                  if (!prev) {
                    return prev;
                  }
                  const nextRounds = [
                    ...prev.rounds.filter((item) => item.id !== createdRound.id),
                    createdRound,
                  ].sort((a, b) => a.roundNo - b.roundNo || a.id - b.id);
                  return {
                    ...prev,
                    rounds: nextRounds,
                    canSendOffer: computeCanSendOffer(prev.status, nextRounds),
                    updatedAt: createdRound.updatedAt,
                  };
                });
                openModalStateRef.current.addRoundOpen = false;
                setAddRoundOpen(false);
                setActionNotice(null);
                setActionSuccess('Đã thêm vòng phỏng vấn thành công.');
                setReloadCount((count) => count + 1);
              }}
              onRefreshDetail={refreshDetailInPlace}
              onUnavailableAfterRefresh={handleUnavailableAfterRefresh}
              onNavigateBack={handleNavigateBack}
            />

            <UpdateRoundModal
              isOpen={editingRound !== null}
              applicationId={detail.id}
              round={editingRound}
              onClose={(options) => {
                openModalStateRef.current.editingRoundId = null;
                setEditingRoundId(null);
                if (options?.shouldRefresh) {
                  handleCloseAfterConflict();
                }
              }}
              onSuccess={(updatedRound) => {
                setDetail((prev) => {
                  if (!prev) {
                    return prev;
                  }
                  const nextRounds = prev.rounds.map((item) =>
                    item.id === updatedRound.id ? updatedRound : item,
                  );
                  return {
                    ...prev,
                    rounds: nextRounds,
                    canSendOffer: computeCanSendOffer(prev.status, nextRounds),
                    updatedAt: updatedRound.updatedAt,
                  };
                });
                openModalStateRef.current.editingRoundId = null;
                setEditingRoundId(null);
                setActionNotice(null);
                setActionSuccess('Đã cập nhật kết quả vòng phỏng vấn thành công.');
                setReloadCount((count) => count + 1);
              }}
              onRefreshDetail={refreshDetailInPlace}
              onUnavailableAfterRefresh={handleUnavailableAfterRefresh}
              onNavigateBack={handleNavigateBack}
            />

            <ProposeSlotsModal
              isOpen={slotModalRound !== null}
              round={slotModalRound}
              mode={slotModalState?.mode ?? 'propose'}
              onClose={(options) => {
                openModalStateRef.current.slotModalState = null;
                setSlotModalState(null);
                if (options?.shouldRefresh) {
                  handleCloseAfterConflict();
                }
              }}
              onSuccess={(savedSlots, mode) => {
                const targetRoundId = slotModalState?.roundId;
                setDetail((prev) => {
                  if (!prev || targetRoundId == null) {
                    return prev;
                  }
                  return {
                    ...prev,
                    rounds: prev.rounds.map((item) =>
                      item.id === targetRoundId
                        ? {
                            ...item,
                            slots: savedSlots,
                            activeSchedule:
                              mode === 'reschedule' ? null : (item.activeSchedule ?? null),
                            scheduledAt: mode === 'reschedule' ? null : item.scheduledAt,
                          }
                        : item,
                    ),
                  };
                });
                openModalStateRef.current.slotModalState = null;
                setSlotModalState(null);
                setActionNotice(null);
                setActionSuccess(
                  mode === 'reschedule'
                    ? 'Đã hủy lịch cũ và gửi đề xuất khung giờ phỏng vấn mới.'
                    : 'Đã gửi đề xuất khung giờ phỏng vấn cho ứng viên.',
                );
                setReloadCount((count) => count + 1);
              }}
              onRefreshDetail={refreshDetailInPlace}
              onUnavailableAfterRefresh={handleUnavailableAfterRefresh}
              onNavigateBack={handleNavigateBack}
            />

            <SendOfferModal
              isOpen={sendOfferOpen}
              applicationId={detail.id}
              defaultPosition={detail.jobTitle}
              onClose={(options) => {
                openModalStateRef.current.sendOfferOpen = false;
                setSendOfferOpen(false);
                if (options?.shouldRefresh) {
                  handleCloseAfterConflict();
                }
              }}
              onSuccess={(createdOffer) => {
                setDetail((prev) =>
                  prev
                    ? {
                        ...prev,
                        status: 'OFFER',
                        canSendOffer: false,
                        allowedTransitions: [],
                        offer: createdOffer,
                        updatedAt: createdOffer.updatedAt,
                      }
                    : prev,
                );
                openModalStateRef.current.sendOfferOpen = false;
                setSendOfferOpen(false);
                setActionNotice(null);
                setActionSuccess('Đã gửi Offer cho ứng viên thành công.');
                setReloadCount((count) => count + 1);
              }}
              onRefreshDetail={refreshDetailInPlace}
              onUnavailableAfterRefresh={handleUnavailableAfterRefresh}
              onNavigateBack={handleNavigateBack}
            />

            {previewGallery && (
              <HrPortfolioGalleryModal
                gallery={previewGallery}
                onClose={() => setPreviewGallery(null)}
              />
            )}
          </>
        )}
      </section>
    );
  }

  return <>{pageBody}</>;
};

export default ApplicationDetailPage;
