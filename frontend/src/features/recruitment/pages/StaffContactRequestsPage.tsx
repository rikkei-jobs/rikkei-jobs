import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { PageHeader } from '../../../shared/components/PageHeader';
import { Pagination } from '../../../shared/components/Pagination';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import {
  formatApplicationDateTime,
  getContactRequestStatusMeta,
  isAbortError,
  mapRecruitmentError,
  recruitmentApi,
} from '../api/recruitmentApi';
import { handleDialogTabTrap } from '../components/dialogFocusUtils';
import { TruncatedCellText } from '../components/TruncatedCellText';
import type { ContactRequestResponse, ContactRequestStatus, PageResponse } from '../types';
import '../styles/recruitment.css';

const PAGE_SIZE = 20;
const MAX_REJECT_REASON = 500;

const STATUS_TABS: readonly {
  readonly value: ContactRequestStatus | '';
  readonly label: string;
}[] = [
  { value: '', label: 'Tất cả' },
  { value: 'PENDING', label: 'Chờ duyệt' },
  { value: 'APPROVED', label: 'Đã duyệt' },
  { value: 'REJECTED', label: 'Đã từ chối' },
];

export const StaffContactRequestsPage: React.FC = () => {
  const approveTitleId = useId();
  const rejectTitleId = useId();
  const rejectReasonId = useId();

  const [statusFilter, setStatusFilter] = useState<ContactRequestStatus | ''>('PENDING');
  const [page, setPage] = useState(1);
  const [retryCount, setRetryCount] = useState(0);

  const currentQueryKey = `${statusFilter}::${page}::${retryCount}`;
  const [loadedKey, setLoadedKey] = useState('');
  const [errorState, setErrorState] = useState<{
    readonly key: string;
    readonly message: string;
  } | null>(null);
  const [data, setData] = useState<PageResponse<ContactRequestResponse> | null>(null);

  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [approveTarget, setApproveTarget] = useState<ContactRequestResponse | null>(null);
  const [rejectTarget, setRejectTarget] = useState<ContactRequestResponse | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const approveDialogRef = useRef<HTMLDivElement | null>(null);
  const rejectDialogRef = useRef<HTMLDivElement | null>(null);
  const rejectInputRef = useRef<HTMLTextAreaElement | null>(null);

  const loading = loadedKey !== currentQueryKey && errorState?.key !== currentQueryKey;
  const loadError = errorState?.key === currentQueryKey ? errorState.message : null;

  useScrollLock(approveTarget !== null || rejectTarget !== null);

  useEffect(() => {
    const controller = new AbortController();

    recruitmentApi
      .listStaffContactRequests({ status: statusFilter, page, size: PAGE_SIZE }, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setData(result);
          setErrorState(null);
          setLoadedKey(currentQueryKey);
        }
      })
      .catch((err: unknown) => {
        if (!isAbortError(err) && !controller.signal.aborted) {
          setData(null);
          setErrorState({
            key: currentQueryKey,
            message: mapRecruitmentError(err, 'contact'),
          });
        }
      });

    return () => controller.abort();
  }, [statusFilter, page, currentQueryKey]);

  useLayoutEffect(() => {
    if (!approveTarget) {
      return undefined;
    }
    const previousFocus = document.activeElement as HTMLElement | null;
    approveDialogRef.current?.focus();
    return () => {
      if (previousFocus && previousFocus.isConnected && typeof previousFocus.focus === 'function') {
        previousFocus.focus();
      }
    };
  }, [approveTarget]);

  useLayoutEffect(() => {
    if (!rejectTarget) {
      return undefined;
    }
    const previousFocus = document.activeElement as HTMLElement | null;
    rejectInputRef.current?.focus();
    return () => {
      if (previousFocus && previousFocus.isConnected && typeof previousFocus.focus === 'function') {
        previousFocus.focus();
      }
    };
  }, [rejectTarget]);

  useEffect(() => {
    const activeRef = approveTarget ? approveDialogRef : rejectTarget ? rejectDialogRef : null;
    if (!activeRef) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape' && !submitting) {
        event.preventDefault();
        setApproveTarget(null);
        setRejectTarget(null);
        return;
      }
      if (event.key === 'Tab' && activeRef.current) {
        handleDialogTabTrap(event, activeRef.current);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [approveTarget, rejectTarget, submitting]);

  const applyUpdatedItem = (updated: ContactRequestResponse) => {
    setData((prev) => {
      if (!prev) {
        return prev;
      }
      const nextItems =
        statusFilter && updated.status !== statusFilter
          ? prev.items.filter((item) => item.id !== updated.id)
          : prev.items.map((item) => (item.id === updated.id ? updated : item));
      return { ...prev, items: nextItems };
    });
    setRetryCount((prev) => prev + 1);
  };

  const handleConfirmApprove = async () => {
    if (!approveTarget || submitting) {
      return;
    }
    try {
      setSubmitting(true);
      setModalError(null);
      setActionError(null);
      setActionSuccess(null);
      const updated = await recruitmentApi.approveStaffContactRequest(approveTarget.id);
      setApproveTarget(null);
      setActionSuccess(
        `Đã duyệt yêu cầu mở liên hệ #${updated.id} cho ${updated.companyName} (${updated.candidateName}).`,
      );
      applyUpdatedItem(updated);
    } catch (err: unknown) {
      if (!isAbortError(err)) {
        const message = mapRecruitmentError(err, 'contact');
        setModalError(message);
        setActionError(message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReject = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!rejectTarget || submitting) {
      return;
    }
    const trimmed = rejectReason.trim();
    if (!trimmed) {
      setModalError('Vui lòng nhập lý do từ chối yêu cầu.');
      rejectInputRef.current?.focus();
      return;
    }
    if (trimmed.length > MAX_REJECT_REASON) {
      setModalError(`Lý do từ chối không được vượt quá ${MAX_REJECT_REASON} ký tự.`);
      rejectInputRef.current?.focus();
      return;
    }

    try {
      setSubmitting(true);
      setModalError(null);
      setActionError(null);
      setActionSuccess(null);
      const updated = await recruitmentApi.rejectStaffContactRequest(rejectTarget.id, {
        reason: trimmed,
      });
      setRejectTarget(null);
      setRejectReason('');
      setActionSuccess(`Đã từ chối yêu cầu mở liên hệ #${updated.id}.`);
      applyUpdatedItem(updated);
    } catch (err: unknown) {
      if (!isAbortError(err)) {
        const message = mapRecruitmentError(err, 'contact');
        setModalError(message);
        setActionError(message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const items = data?.items ?? [];

  return (
    <section className="rj-page rj-stack-lg" aria-label="Duyệt yêu cầu mở liên hệ">
      <PageHeader
        headingLevel={1}
        kicker="Cán bộ phụ trách"
        title="Duyệt yêu cầu mở liên hệ"
        subtitle={
          data
            ? `${data.totalItems} yêu cầu theo bộ lọc hiện tại.`
            : 'Kiểm duyệt yêu cầu xin mở thông tin liên hệ ứng viên từ các doanh nghiệp.'
        }
        actions={
          <button
            type="button"
            className="rj-btn rj-btn-secondary"
            disabled={loading}
            onClick={() => setRetryCount((prev) => prev + 1)}
          >
            <Icon name="refresh" size={16} />
            <span>Làm mới</span>
          </button>
        }
      />

      {actionSuccess && (
        <div className="rj-alert rj-alert-success" role="status" aria-live="polite">
          <Icon name="check-circle" size={16} />
          <span>{actionSuccess}</span>
        </div>
      )}

      {actionError && (
        <div className="rj-alert rj-alert-danger" role="alert">
          <Icon name="alert-circle" size={16} />
          <span>{actionError}</span>
        </div>
      )}

      <div className="rj-stack-0">
        <div className="rj-docked-tabs" role="tablist" aria-label="Lọc theo trạng thái">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value || 'ALL'}
                type="button"
                role="tab"
                aria-selected={active}
                className={`rj-docked-tab${active ? ' is-active' : ''}`}
                onClick={() => {
                  setStatusFilter(tab.value);
                  setPage(1);
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <section
          className="rj-docked-panel rec-table-card"
          aria-label="Danh sách yêu cầu mở liên hệ"
        >
          <div className="rj-docked-panel-head">
            <h2 className="rj-docked-panel-title">Danh sách yêu cầu</h2>
          </div>
          <div className="rj-docked-panel-body">
            {loading ? (
              <ListSkeleton
                variant="table-row"
                count={5}
                columns={7}
                label="Đang tải yêu cầu mở liên hệ..."
              />
            ) : loadError ? (
              <ErrorState
                headingLevel={2}
                title="Không thể tải danh sách yêu cầu"
                message={loadError}
                onRetry={() => setRetryCount((prev) => prev + 1)}
              />
            ) : items.length === 0 ? (
              <EmptyState
                headingLevel={2}
                icon="mail"
                title="Không có yêu cầu mở liên hệ nào"
                description="Chưa ghi nhận yêu cầu phù hợp với trạng thái đang chọn."
              />
            ) : (
              <div className="rj-table-wrap">
                <table className="rj-data-table">
                  <thead>
                    <tr>
                      <th scope="col">Ứng viên</th>
                      <th scope="col">Doanh nghiệp &amp; HR</th>
                      <th scope="col">Tin tuyển dụng</th>
                      <th scope="col">Lý do xin mở</th>
                      <th scope="col">Thời gian gửi</th>
                      <th scope="col">Trạng thái</th>
                      <th scope="col">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((req) => {
                      const statusMeta = getContactRequestStatusMeta(req.status);
                      return (
                        <tr key={req.id}>
                          <td>
                            <strong>
                              <TruncatedCellText
                                text={req.candidateName || `Ứng viên #${req.userId}`}
                                className="rec-cell-subtext rec-cell-ellipsis"
                              />
                            </strong>
                          </td>
                          <td>
                            <div className="rj-stack-xs">
                              <TruncatedCellText
                                text={req.companyName || `Công ty #${req.companyId}`}
                                className="rec-cell-subtext rec-cell-ellipsis"
                              />
                              <span className="rj-cand-meta">
                                HR: {req.requestedByName || `#${req.requestedBy}`}
                              </span>
                            </div>
                          </td>
                          <td>
                            <TruncatedCellText
                              text={req.jobTitle || `JD #${req.jobId}`}
                              className="rec-cell-subtext rec-cell-ellipsis"
                            />
                          </td>
                          <td>
                            <div className="rj-stack-xs">
                              <TruncatedCellText
                                text={req.reason}
                                className="rec-cell-subtext rec-cell-ellipsis"
                              />
                              {req.status === 'REJECTED' && req.rejectReason && (
                                <span className="rj-cand-meta">Từ chối: {req.rejectReason}</span>
                              )}
                            </div>
                          </td>
                          <td className="rj-tabular-nums">
                            {formatApplicationDateTime(req.createdAt)}
                          </td>
                          <td>
                            <span className={`rj-badge ${statusMeta.toneClass}`}>
                              <Icon name={statusMeta.icon} size={14} />
                              <span>{statusMeta.label}</span>
                            </span>
                          </td>
                          <td>
                            {req.status === 'PENDING' ? (
                              <div className="rj-row" style={{ flexWrap: 'wrap' }}>
                                <button
                                  type="button"
                                  className="rj-btn rj-btn-primary rj-btn-sm"
                                  onClick={() => {
                                    setModalError(null);
                                    setApproveTarget(req);
                                  }}
                                >
                                  <Icon name="check-circle" size={14} />
                                  <span>Duyệt yêu cầu</span>
                                </button>
                                <button
                                  type="button"
                                  className="rj-btn rj-btn-secondary rj-btn-sm"
                                  onClick={() => {
                                    setModalError(null);
                                    setRejectReason('');
                                    setRejectTarget(req);
                                  }}
                                >
                                  <Icon name="x" size={14} />
                                  <span>Từ chối</span>
                                </button>
                              </div>
                            ) : (
                              <span className="rj-cand-meta">
                                {req.reviewedByName
                                  ? `Đã xử lý bởi ${req.reviewedByName}`
                                  : 'Đã xử lý'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>

      {data && data.totalPages > 1 && (
        <Pagination
          currentPage={data.page}
          totalPages={data.totalPages}
          totalItems={data.totalItems}
          onPageChange={(nextPage) => setPage(nextPage)}
        />
      )}

      {approveTarget &&
        createPortal(
          <div
            className="rj-dialog-backdrop rec-dialog-backdrop"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget && !submitting) {
                setApproveTarget(null);
              }
            }}
          >
            <div
              ref={approveDialogRef}
              className="rj-dialog rec-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby={approveTitleId}
              tabIndex={-1}
            >
              <div className="rj-dialog-header">
                <div className="rj-dialog-header-main">
                  <h2 id={approveTitleId} className="rj-dialog-title">
                    Xác nhận duyệt yêu cầu mở liên hệ
                  </h2>
                  <p className="rj-dialog-subtitle">
                    {approveTarget.companyName} · {approveTarget.candidateName}
                  </p>
                </div>
                <button
                  type="button"
                  className="rj-btn rj-btn-ghost rj-btn-sm rj-dialog-close"
                  aria-label="Đóng hộp thoại"
                  disabled={submitting}
                  onClick={() => setApproveTarget(null)}
                >
                  <Icon name="x" size={16} />
                </button>
              </div>
              <div className="rj-dialog-body rj-stack-sm">
                {modalError && (
                  <div className="rj-alert rj-alert-danger" role="alert">
                    <Icon name="alert-circle" size={16} />
                    <span>{modalError}</span>
                  </div>
                )}
                <p>
                  Xác nhận cấp quyền cho <strong>{approveTarget.companyName}</strong> xem thông tin
                  liên hệ của ứng viên <strong>{approveTarget.candidateName}</strong> cho vị trí{' '}
                  <strong>{approveTarget.jobTitle}</strong>?
                </p>
              </div>
              <div className="rj-dialog-actions">
                <button
                  type="button"
                  className="rj-btn rj-btn-secondary"
                  disabled={submitting}
                  onClick={() => setApproveTarget(null)}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="rj-btn rj-btn-primary"
                  disabled={submitting}
                  onClick={() => void handleConfirmApprove()}
                >
                  <Icon name="check-circle" size={16} />
                  <span>{submitting ? 'Đang duyệt...' : 'Xác nhận duyệt'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {rejectTarget &&
        createPortal(
          <div
            className="rj-dialog-backdrop rec-dialog-backdrop"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget && !submitting) {
                setRejectTarget(null);
              }
            }}
          >
            <div
              ref={rejectDialogRef}
              className="rj-dialog rec-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby={rejectTitleId}
            >
              <div className="rj-dialog-header">
                <div className="rj-dialog-header-main">
                  <h2 id={rejectTitleId} className="rj-dialog-title">
                    Từ chối yêu cầu mở liên hệ
                  </h2>
                  <p className="rj-dialog-subtitle">
                    {rejectTarget.companyName} · {rejectTarget.candidateName}
                  </p>
                </div>
                <button
                  type="button"
                  className="rj-btn rj-btn-ghost rj-btn-sm rj-dialog-close"
                  aria-label="Đóng hộp thoại"
                  disabled={submitting}
                  onClick={() => setRejectTarget(null)}
                >
                  <Icon name="x" size={16} />
                </button>
              </div>

              <form onSubmit={(event) => void handleSubmitReject(event)} noValidate>
                <div className="rj-dialog-body rj-stack-sm">
                  {modalError && (
                    <div className="rj-alert rj-alert-danger" role="alert">
                      <Icon name="alert-circle" size={16} />
                      <span>{modalError}</span>
                    </div>
                  )}

                  <div className="rj-form-group">
                    <label htmlFor={rejectReasonId} className="rj-label">
                      Lý do từ chối <span aria-hidden="true">*</span>
                    </label>
                    <textarea
                      ref={rejectInputRef}
                      id={rejectReasonId}
                      className="rj-input rec-textarea"
                      rows={4}
                      maxLength={MAX_REJECT_REASON}
                      value={rejectReason}
                      disabled={submitting}
                      aria-invalid={Boolean(modalError)}
                      onChange={(event) => {
                        setRejectReason(event.target.value);
                        if (modalError) {
                          setModalError(null);
                        }
                      }}
                      placeholder="Nhập lý do từ chối cụ thể để doanh nghiệp biết và bổ sung..."
                    />
                    <span className="rj-form-hint rj-tabular-nums">
                      {rejectReason.trim().length}/{MAX_REJECT_REASON} ký tự
                    </span>
                  </div>
                </div>

                <div className="rj-dialog-actions">
                  <button
                    type="button"
                    className="rj-btn rj-btn-secondary"
                    disabled={submitting}
                    onClick={() => setRejectTarget(null)}
                  >
                    Hủy
                  </button>
                  <button type="submit" className="rj-btn rj-btn-primary" disabled={submitting}>
                    <Icon name="x" size={16} />
                    <span>{submitting ? 'Đang xử lý...' : 'Xác nhận từ chối'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
};

export default StaffContactRequestsPage;
