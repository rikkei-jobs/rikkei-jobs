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
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { Select } from '../../../shared/components/Select';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { formatDisplayDate } from '../../../shared/utils/dateFormat';
import {
  getFocusableElements,
  handleDialogTabTrap,
  restoreDialogFocus,
} from '../../../shared/utils/dialogFocusUtils';
import { listStaffApplications } from '../../recruitment/api/recruitmentApi';
import type { StaffApplicationSummaryResponse } from '../../recruitment/types';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  cancelInternshipPlacement,
  createInternshipPlacement,
  fetchInternshipDemands,
  type ActivePlacementSummary,
  type InternshipDemand,
} from '../api/internshipPlacementApi';

const stripErrorPrefix = (message: string): string => message.replace(/^Lỗi:\s*/i, '');

const fetchHiredApplications = async (
  jobId: number,
  signal?: AbortSignal,
): Promise<StaffApplicationSummaryResponse[]> => {
  const firstPage = await listStaffApplications(
    {
      jobId,
      status: 'HIRED',
      page: 1,
      size: 100,
    },
    signal,
  );

  if (firstPage.totalPages <= 1) {
    return [...firstPage.items];
  }

  const remainingPages = await Promise.all(
    Array.from({ length: firstPage.totalPages - 1 }, (_, index) =>
      listStaffApplications(
        {
          jobId,
          status: 'HIRED',
          page: index + 2,
          size: 100,
        },
        signal,
      ),
    ),
  );

  return [...firstPage.items, ...remainingPages.flatMap((page) => page.items)];
};

interface CancelPlacementDialogProps {
  readonly target: ActivePlacementSummary;
  readonly cancelling: boolean;
  readonly triggerElement: HTMLElement | null;
  readonly shouldRestoreTriggerFocus: () => boolean;
  readonly resolveFallbackFocus: () => HTMLElement | null;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

const CancelPlacementDialog: React.FC<CancelPlacementDialogProps> = ({
  target,
  cancelling,
  triggerElement,
  shouldRestoreTriggerFocus,
  resolveFallbackFocus,
  onCancel,
  onConfirm,
}) => {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(triggerElement);
  const shouldRestoreRef = useRef(shouldRestoreTriggerFocus);
  const fallbackRef = useRef(resolveFallbackFocus);
  const onCancelRef = useRef(onCancel);
  const cancellingRef = useRef(cancelling);

  useScrollLock(true);

  useEffect(() => {
    triggerRef.current = triggerElement;
    shouldRestoreRef.current = shouldRestoreTriggerFocus;
    fallbackRef.current = resolveFallbackFocus;
    onCancelRef.current = onCancel;
    cancellingRef.current = cancelling;
  }, [cancelling, onCancel, resolveFallbackFocus, shouldRestoreTriggerFocus, triggerElement]);

  useLayoutEffect(() => {
    const focusable = getFocusableElements(dialogRef.current);
    if (focusable.length > 0) {
      focusable[0].focus();
    } else {
      dialogRef.current?.focus();
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        if (!cancellingRef.current) {
          event.preventDefault();
          onCancelRef.current();
        }
        return;
      }
      handleDialogTabTrap(event, dialogRef.current);
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (shouldRestoreRef.current()) {
        restoreDialogFocus(triggerRef.current, () => fallbackRef.current());
      }
    };
  }, []);

  if (typeof document === 'undefined') {
    return null;
  }

  const candidateLabel = target.fullName || `Ứng viên #${target.userId}`;

  const dialogTree = (
    <div
      className="rj-dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !cancelling) {
          onCancel();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="rj-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
      >
        <div className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <h2 id={titleId} className="rj-dialog-title">
              Xác nhận hủy ghép thực tập
            </h2>
            <p id={descId} className="rj-dialog-subtitle">
              Lượt ghép của <strong>{candidateLabel}</strong> vào đợt{' '}
              <span className="rj-mono">{target.batchId}</span> sẽ chuyển sang trạng thái đã hủy.
            </p>
          </div>

          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-dialog-close"
            onClick={onCancel}
            disabled={cancelling}
            aria-label="Đóng hộp thoại"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        <div className="rj-dialog-body">
          <div className="rj-surface-card--inset rj-stack-xs">
            <span className="rj-fact-label">Thông tin lượt ghép</span>
            <strong>{candidateLabel}</strong>
            <span className="rj-role-card-desc">
              {target.email || 'Chưa có email'} · Đợt {target.batchId}
            </span>
          </div>
        </div>

        <div className="rj-dialog-actions">
          <button
            type="button"
            className="rj-btn rj-btn-secondary"
            onClick={onCancel}
            disabled={cancelling}
          >
            Giữ lại
          </button>
          <button
            type="button"
            className="rj-btn rj-btn-destructive"
            onClick={onConfirm}
            disabled={cancelling}
          >
            <Icon name={cancelling ? 'spinner' : 'trash'} size={16} />
            <span>{cancelling ? 'Đang hủy...' : 'Xác nhận hủy ghép'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(dialogTree, document.body);
};

export const StaffInternshipPlacementsPage: React.FC = () => {
  const [demands, setDemands] = useState<InternshipDemand[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
  const [applications, setApplications] = useState<StaffApplicationSummaryResponse[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [batchId, setBatchId] = useState('');
  const [loadingDemands, setLoadingDemands] = useState(true);
  const [loadingApplications, setLoadingApplications] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [demandsLoadError, setDemandsLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<ActivePlacementSummary | null>(null);
  const [cancelTriggerEl, setCancelTriggerEl] = useState<HTMLElement | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const isMountedRef = useRef(true);
  const placeInFlightRef = useRef(false);
  const cancelInFlightRef = useRef(false);
  const shouldRestoreTriggerFocusRef = useRef(true);
  const pendingFeedbackFocusRef = useRef(false);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const feedbackSuccessRef = useRef<HTMLDivElement | null>(null);
  const feedbackErrorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const selectedDemand = useMemo(
    () => demands.find((demand) => demand.jobId === selectedJobId) ?? null,
    [demands, selectedJobId],
  );

  const activeCancelTarget = useMemo(() => {
    if (!cancelTarget) {
      return null;
    }
    return (
      (selectedDemand?.activePlacements ?? []).find(
        (item) => item.placementId === cancelTarget.placementId,
      ) ?? null
    );
  }, [cancelTarget, selectedDemand]);

  useLayoutEffect(() => {
    if (!pendingFeedbackFocusRef.current || activeCancelTarget !== null) {
      return;
    }
    pendingFeedbackFocusRef.current = false;
    const focusTarget =
      feedbackSuccessRef.current ?? feedbackErrorRef.current ?? headingRef.current;
    focusTarget?.focus();
  }, [actionError, actionSuccess, activeCancelTarget, selectedDemand]);

  // Ensure focus does not fall back to body if a reload removes the previously focused alert/row
  useEffect(() => {
    if (
      !activeCancelTarget &&
      (actionSuccess !== null || actionError !== null) &&
      (document.activeElement === null || document.activeElement === document.body)
    ) {
      const focusTarget =
        feedbackSuccessRef.current ?? feedbackErrorRef.current ?? headingRef.current;
      focusTarget?.focus();
    }
  }, [actionError, actionSuccess, activeCancelTarget, demands, selectedDemand]);

  const placedApplicationIds = useMemo(
    () => new Set((selectedDemand?.activePlacements ?? []).map((item) => item.applicationId)),
    [selectedDemand],
  );

  const eligibleApplications = useMemo(
    () => applications.filter((app) => !placedApplicationIds.has(app.id)),
    [applications, placedApplicationIds],
  );

  const handleRefresh = useCallback(() => {
    setLoadingDemands(true);
    setDemandsLoadError(null);
    setActionError(null);
    setReloadKey((key) => key + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    const load = async () => {
      try {
        const result = await fetchInternshipDemands(controller.signal);

        if (!controller.signal.aborted) {
          setDemands(Array.isArray(result) ? result : []);
          setDemandsLoadError(null);
        }
      } catch (cause: unknown) {
        if (controller.signal.aborted || (cause instanceof Error && cause.name === 'AbortError')) {
          return;
        }
        const rawMessage =
          cause instanceof Error ? cause.message : 'Không thể tải danh sách nhu cầu thực tập.';
        setDemandsLoadError(stripErrorPrefix(rawMessage));
      } finally {
        if (!controller.signal.aborted) {
          setLoadingDemands(false);
        }
      }
    };

    void load();

    return () => controller.abort();
  }, [reloadKey]);

  useEffect(() => {
    if (selectedJobId === null) {
      return undefined;
    }

    const controller = new AbortController();

    const loadApplications = async () => {
      setLoadingApplications(true);
      try {
        const items = await fetchHiredApplications(selectedJobId, controller.signal);

        if (!controller.signal.aborted) {
          setApplications(items);
        }
      } catch (cause: unknown) {
        if (controller.signal.aborted || (cause instanceof Error && cause.name === 'AbortError')) {
          return;
        }
        setApplications([]);
        const rawMessage =
          cause instanceof Error ? cause.message : 'Không thể tải ứng viên đã nhận việc.';
        setActionError(stripErrorPrefix(rawMessage));
      } finally {
        if (!controller.signal.aborted) {
          setLoadingApplications(false);
        }
      }
    };

    void loadApplications();

    return () => controller.abort();
  }, [selectedJobId, reloadKey]);

  const handleSelectDemand = (demand: InternshipDemand) => {
    if (demand.jobId === selectedJobId) {
      return;
    }
    shouldRestoreTriggerFocusRef.current = true;
    setCancelTarget(null);
    setSelectedJobId(demand.jobId);
    setSelectedUserId(null);
    setApplications([]);
    setBatchId(demand.preferredBatch ?? '');
    setActionError(null);
    setActionSuccess(null);
  };

  const handlePlace = async () => {
    if (placeInFlightRef.current) {
      return;
    }
    if (!selectedDemand || !selectedUserId || !batchId.trim()) {
      setActionError('Vui lòng chọn ứng viên và nhập mã đợt IOC.');
      return;
    }

    placeInFlightRef.current = true;
    setSubmitting(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      await createInternshipPlacement({
        jobId: selectedDemand.jobId,
        userId: selectedUserId,
        batchId: batchId.trim(),
      });

      if (!isMountedRef.current) {
        return;
      }

      setActionSuccess('Đã ghép ứng viên vào đợt IOC thành công.');
      setSelectedUserId(null);
      setLoadingDemands(true);
      setReloadKey((key) => key + 1);
    } catch (cause: unknown) {
      if (!isMountedRef.current) {
        return;
      }
      const rawMessage =
        cause instanceof Error ? cause.message : 'Không thể ghép ứng viên. Vui lòng thử lại.';
      setActionError(stripErrorPrefix(rawMessage));
    } finally {
      placeInFlightRef.current = false;
      if (isMountedRef.current) {
        setSubmitting(false);
      }
    }
  };

  const handleConfirmCancel = async () => {
    if (cancelInFlightRef.current || !activeCancelTarget) {
      return;
    }

    cancelInFlightRef.current = true;
    setCancelling(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      await cancelInternshipPlacement(activeCancelTarget.placementId);

      if (!isMountedRef.current) {
        return;
      }

      shouldRestoreTriggerFocusRef.current = false;
      pendingFeedbackFocusRef.current = true;
      setCancelTarget(null);
      setActionSuccess('Đã hủy lượt ghép thực tập thành công.');
      setLoadingDemands(true);
      setReloadKey((key) => key + 1);
    } catch (cause: unknown) {
      if (!isMountedRef.current) {
        return;
      }
      const rawMessage =
        cause instanceof Error ? cause.message : 'Không thể hủy lượt ghép thực tập.';
      shouldRestoreTriggerFocusRef.current = false;
      pendingFeedbackFocusRef.current = true;
      setCancelTarget(null);
      setActionError(stripErrorPrefix(rawMessage));
    } finally {
      cancelInFlightRef.current = false;
      if (isMountedRef.current) {
        setCancelling(false);
      }
    }
  };

  const activePlacements = selectedDemand?.activePlacements ?? [];

  return (
    <RoleHomeLayout
      roleTitle="Nhân viên"
      roleBadgeClass="rj-role-staff"
      roleIcon="briefcase"
      density="dense"
      hideAccountCard
    >
      <div className="rj-page rj-stack-md">
        <header className="rj-cmd-header">
          <div className="rj-cmd-header-main">
            <h1 ref={headingRef} tabIndex={-1} className="rj-cmd-title">
              Ghép thực tập
            </h1>
            <p className="rj-cmd-sub">
              Chọn nhu cầu thực tập đã duyệt, ghép ứng viên đã nhận việc vào đợt IOC hoặc quản lý
              lượt ghép đang hoạt động.
            </p>
          </div>

          <div className="rj-cmd-actions">
            <button
              type="button"
              className="rj-btn rj-btn-secondary rj-btn-sm"
              onClick={handleRefresh}
              disabled={loadingDemands}
            >
              <Icon name="refresh" size={16} />
              <span>Làm mới</span>
            </button>
          </div>
        </header>

        {!loadingDemands && demandsLoadError ? (
          <ErrorState message={demandsLoadError} onRetry={handleRefresh} />
        ) : (
          <div
            className="rj-split-console rj-split-50-50"
            aria-label="Danh sách nhu cầu thực tập và biểu mẫu ghép"
          >
            <section className="rj-docked-panel" aria-labelledby="demands-panel-title">
              <div className="rj-docked-panel-head">
                <div className="rj-row">
                  <h2 id="demands-panel-title" className="rj-docked-panel-title">
                    Nhu cầu thực tập
                  </h2>
                  {!loadingDemands && (
                    <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                      {demands.length}
                    </span>
                  )}
                </div>
                <span className="rj-role-card-desc">JD thực tập đã được duyệt</span>
              </div>

              <div className="rj-docked-panel-body rj-stack-sm">
                {loadingDemands ? (
                  <ListSkeleton
                    variant="card"
                    count={3}
                    label="Đang tải danh sách nhu cầu thực tập..."
                  />
                ) : demands.length === 0 ? (
                  <EmptyState
                    icon="graduation-cap"
                    headingLevel={3}
                    title="Chưa có nhu cầu thực tập"
                    description="Hiện chưa có JD thực tập nào ở trạng thái đã duyệt."
                  />
                ) : (
                  demands.map((demand) => (
                    <button
                      key={demand.jobId}
                      type="button"
                      className={
                        selectedJobId === demand.jobId
                          ? 'rj-surface-card rj-surface-card--interactive rj-row-between rj-accent-left'
                          : 'rj-surface-card rj-surface-card--interactive rj-row-between'
                      }
                      style={{ textAlign: 'left', cursor: 'pointer' }}
                      onClick={() => handleSelectDemand(demand)}
                      aria-pressed={selectedJobId === demand.jobId}
                    >
                      <span className="rj-stack-xs rj-flex-1">
                        <strong>{demand.title}</strong>
                        <span className="rj-role-card-desc">{demand.companyName}</span>
                        <span className="rj-fact-label">
                          Đợt đề xuất: {demand.preferredBatch || 'Chưa cấu hình'}
                          {' · '}
                          {demand.durationWeeks
                            ? `${demand.durationWeeks} tuần`
                            : 'Chưa rõ thời lượng'}
                        </span>
                      </span>

                      <span
                        className={
                          demand.hiredWaitingPlacement > 0
                            ? 'rj-badge rj-badge-brand rj-tabular-nums'
                            : 'rj-badge rj-badge-neutral rj-tabular-nums'
                        }
                      >
                        {demand.hiredWaitingPlacement} chờ ghép
                      </span>
                    </button>
                  ))
                )}
              </div>
            </section>

            <section className="rj-docked-panel" aria-labelledby="placement-panel-title">
              <div className="rj-docked-panel-head">
                <h2 id="placement-panel-title" className="rj-docked-panel-title">
                  Thông tin ghép
                </h2>
                <span className="rj-role-card-desc">
                  Chỉ chọn ứng viên có trạng thái đã nhận việc thuộc JD đang chọn
                </span>
              </div>

              <div className="rj-docked-panel-body rj-stack-md">
                {!selectedDemand ? (
                  <EmptyState
                    icon="graduation-cap"
                    headingLevel={3}
                    compact
                    title="Chưa chọn nhu cầu thực tập"
                    description="Chọn một nhu cầu thực tập ở danh sách bên trái để ghép ứng viên hoặc quản lý lượt ghép."
                  />
                ) : (
                  <>
                    <div className="rj-surface-card--inset rj-stack-xs">
                      <span className="rj-fact-label">JD đang chọn</span>
                      <strong>{selectedDemand.title}</strong>
                      <span className="rj-role-card-desc">{selectedDemand.companyName}</span>
                      <span className="rj-fact-label rj-tabular-nums">
                        Hạn JD: {formatDisplayDate(selectedDemand.deadline, 'Chưa xác định')}
                      </span>
                    </div>

                    {actionError && (
                      <div
                        ref={feedbackErrorRef}
                        tabIndex={-1}
                        className="rj-alert rj-alert-danger"
                        role="alert"
                      >
                        <Icon name="alert-circle" size={18} />
                        <span>Lỗi: {actionError}</span>
                      </div>
                    )}

                    {actionSuccess && (
                      <div
                        ref={feedbackSuccessRef}
                        tabIndex={-1}
                        className="rj-alert rj-alert-success"
                        role="status"
                      >
                        <Icon name="check-circle" size={18} />
                        <span>{actionSuccess}</span>
                      </div>
                    )}

                    <div className="rj-stack-sm">
                      <Select
                        id="placement-candidate-select"
                        label="Ứng viên đã nhận việc"
                        required
                        value={selectedUserId !== null ? String(selectedUserId) : ''}
                        onChange={(event) =>
                          setSelectedUserId(event.target.value ? Number(event.target.value) : null)
                        }
                        disabled={
                          loadingApplications || submitting || eligibleApplications.length === 0
                        }
                        placeholder={
                          loadingApplications
                            ? 'Đang tải ứng viên...'
                            : eligibleApplications.length > 0
                              ? 'Chọn ứng viên'
                              : 'Không có ứng viên chờ ghép'
                        }
                      >
                        {eligibleApplications.map((application) => (
                          <option key={application.id} value={String(application.candidateUserId)}>
                            {application.candidateName} — {application.candidateEmail}
                          </option>
                        ))}
                      </Select>

                      <label className="rj-stack-xs">
                        <span className="rj-fact-label">Mã đợt IOC</span>
                        <input
                          type="text"
                          className="rj-input"
                          value={batchId}
                          onChange={(event) => setBatchId(event.target.value)}
                          placeholder="Ví dụ: IOC-JB-2026-09"
                          maxLength={255}
                          disabled={submitting}
                        />
                      </label>

                      <p className="rj-form-hint">
                        {selectedDemand.preferredBatch
                          ? `Đã điền theo đợt đề xuất: ${selectedDemand.preferredBatch}`
                          : 'Nhập mã đợt IOC do PM cung cấp.'}
                      </p>

                      <div className="rj-row-between">
                        <span className="rj-fact-label rj-tabular-nums">
                          {eligibleApplications.length} ứng viên chờ ghép
                        </span>

                        <button
                          type="button"
                          className="rj-btn rj-btn-primary"
                          onClick={() => void handlePlace()}
                          disabled={
                            submitting || loadingApplications || !selectedUserId || !batchId.trim()
                          }
                        >
                          <Icon name={submitting ? 'spinner' : 'check-circle'} size={16} />
                          <span>{submitting ? 'Đang ghép...' : 'Ghép thực tập'}</span>
                        </button>
                      </div>

                      <p className="rj-role-card-desc">
                        Hệ thống chỉ ghi nhận lượt ghép sau khi dịch vụ PM xác nhận thêm thành viên
                        vào đợt IOC.
                      </p>
                    </div>

                    <div className="rj-divider-top rj-stack-sm">
                      <div className="rj-row-between">
                        <h3 className="rj-role-card-title">Lượt ghép đang hoạt động</h3>
                        <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                          {activePlacements.length}
                        </span>
                      </div>

                      {activePlacements.length === 0 ? (
                        <EmptyState
                          icon="user-check"
                          headingLevel={4}
                          compact
                          title="Chưa có lượt ghép đang hoạt động"
                          description="Các ứng viên được ghép thành công vào đợt IOC sẽ hiển thị tại đây."
                        />
                      ) : (
                        <div className="rj-table-wrap">
                          <table className="rj-data-table rj-data-table--compact">
                            <thead>
                              <tr>
                                <th scope="col">Ứng viên</th>
                                <th scope="col">Đợt IOC</th>
                                <th scope="col">Ngày ghép</th>
                                <th scope="col">Thao tác</th>
                              </tr>
                            </thead>
                            <tbody>
                              {activePlacements.map((placement) => (
                                <tr key={placement.placementId}>
                                  <td>
                                    <strong>
                                      {placement.fullName || `Ứng viên #${placement.userId}`}
                                    </strong>
                                    <div className="rj-fact-label">
                                      {placement.email || 'Chưa có email'}
                                    </div>
                                  </td>
                                  <td className="rj-mono">{placement.batchId}</td>
                                  <td className="rj-tabular-nums">
                                    {formatDisplayDate(placement.placedAt, 'Chưa cập nhật')}
                                  </td>
                                  <td>
                                    <button
                                      type="button"
                                      className="rj-btn rj-btn-destructive rj-btn-sm"
                                      onClick={(event) => {
                                        shouldRestoreTriggerFocusRef.current = true;
                                        setCancelTriggerEl(event.currentTarget);
                                        setCancelTarget(placement);
                                      }}
                                      disabled={cancelling}
                                    >
                                      Hủy ghép
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </section>
          </div>
        )}
      </div>

      {activeCancelTarget && (
        <CancelPlacementDialog
          target={activeCancelTarget}
          cancelling={cancelling}
          triggerElement={cancelTriggerEl}
          shouldRestoreTriggerFocus={() => shouldRestoreTriggerFocusRef.current}
          resolveFallbackFocus={() => headingRef.current}
          onCancel={() => {
            if (!cancelling) {
              shouldRestoreTriggerFocusRef.current = true;
              setCancelTarget(null);
            }
          }}
          onConfirm={() => void handleConfirmCancel()}
        />
      )}
    </RoleHomeLayout>
  );
};

export default StaffInternshipPlacementsPage;
