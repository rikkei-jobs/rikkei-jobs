import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { Pagination } from '../../../shared/components/Pagination';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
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
  { value: 'PENDING', label: 'Chờ duyệt (PENDING)' },
  { value: 'APPROVED', label: 'Đã duyệt (APPROVED)' },
  { value: 'REJECTED', label: 'Đã từ chối (REJECTED)' },
];

export const StaffContactRequestsPage: React.FC = () => {
  const approveTitleId = useId();
  const rejectTitleId = useId();
  const rejectReasonId = useId();

  const [statusFilter, setStatusFilter] = useState<ContactRequestStatus | ''>('PENDING');
  const [page, setPage] = useState(1);
  const [retryCount, setRetryCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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

  useScrollLock(approveTarget !== null || rejectTarget !== null);

  useEffect(() => {
    const controller = new AbortController();

    const loadRequests = async () => {
      try {
        setLoading(true);
        setError(null);
        const result = await recruitmentApi.listStaffContactRequests(
          { status: statusFilter, page, size: PAGE_SIZE },
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setData(result);
        }
      } catch (err: unknown) {
        if (!isAbortError(err) && !controller.signal.aborted) {
          setError(mapRecruitmentError(err, 'contact'));
          setData(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void loadRequests();
    return () => controller.abort();
  }, [statusFilter, page, retryCount]);

  useLayoutEffect(() => {
    if (!rejectTarget) {
      return undefined;
    }
    const previousFocus = document.activeElement as HTMLElement | null;
    rejectInputRef.current?.focus();
    return () => {
      if (previousFocus && typeof previousFocus.focus === 'function') {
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
    if (!approveTarget) {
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
    if (!rejectTarget) {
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
    <RoleHomeLayout
      roleTitle="Cán bộ (Staff)"
      roleBadgeClass="rj-role-staff"
      roleIcon="briefcase"
      description="Kiểm duyệt yêu cầu xin mở thông tin liên hệ ứng viên từ các doanh nghiệp tuyển dụng."
    >
      <div className="rj-stack-lg">
        <div className="rj-row-between rj-wrap">
          <div className="rj-stack-xs">
            <h1 className="rj-page-title">Duyệt yêu cầu mở liên hệ</h1>
            <p className="rec-total-summary">
              {data
                ? `${data.totalItems} yêu cầu theo bộ lọc hiện tại.`
                : 'Danh sách yêu cầu mở liên hệ từ doanh nghiệp.'}
            </p>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-secondary"
            disabled={loading}
            onClick={() => setRetryCount((prev) => prev + 1)}
          >
            <Icon name="refresh" size={16} />
            <span>Làm mới</span>
          </button>
        </div>

        <div className="rj-row-gap-2 rj-wrap" role="tablist" aria-label="Lọc theo trạng thái">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value || 'ALL'}
                type="button"
                role="tab"
                aria-selected={active}
                className={`rj-btn rj-btn-sm ${active ? 'rj-btn-primary' : 'rj-btn-secondary'}`}
                onClick={() => {
                  setStatusFilter(tab.value);
                  setPage(1);
                }}
              >
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {actionSuccess && (
          <div className="rj-alert rj-alert-success" role="status">
            <Icon name="check-circle" size={16} />
            <span>{actionSuccess}</span>
          </div>
        )}

        {actionError && (
          <div className="rj-alert rj-alert-error" role="alert">
            <Icon name="alert-circle" size={16} />
            <span>{actionError}</span>
          </div>
        )}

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
            ) : error ? (
              <ErrorState
                title="Không thể tải danh sách yêu cầu"
                message={error}
                onRetry={() => setRetryCount((prev) => prev + 1)}
              />
            ) : items.length === 0 ? (
              <EmptyState
                icon="mail"
                title="Không có yêu cầu mở liên hệ nào"
                description="Chưa ghi nhận yêu cầu phù hợp với trạng thái đang chọn."
              />
            ) : (
              <div className="rj-table-wrap">
                <table className="rj-table">
                  <thead>
                    <tr>
                      <th>Ứng viên</th>
                      <th>Doanh nghiệp &amp; HR</th>
                      <th>Tin tuyển dụng</th>
                      <th>Lý do xin mở</th>
                      <th>Thời gian gửi</th>
                      <th>Trạng thái</th>
                      <th>Thao tác</th>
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
                              <span>
                                {req.status} ({statusMeta.label})
                              </span>
                            </span>
                          </td>
                          <td>
                            {req.status === 'PENDING' ? (
                              <div className="rj-row-gap-2">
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

        {data && data.totalPages > 1 && (
          <Pagination
            currentPage={data.page}
            totalPages={data.totalPages}
            totalItems={data.totalItems}
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        )}
      </div>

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
            >
              <div className="rec-dialog-head">
                <h2 id={approveTitleId} className="rec-dialog-title">
                  Xác nhận duyệt yêu cầu mở liên hệ
                </h2>
                <button
                  type="button"
                  className="rj-btn rj-btn-ghost rj-btn-sm"
                  aria-label="Đóng hộp thoại"
                  disabled={submitting}
                  onClick={() => setApproveTarget(null)}
                >
                  <Icon name="x" size={16} />
                </button>
              </div>
              <div className="rj-stack-md">
                {modalError && (
                  <div className="rj-alert rj-alert-error" role="alert">
                    <Icon name="alert-circle" size={16} />
                    <span>{modalError}</span>
                  </div>
                )}
                <p>
                  Xác nhận cấp quyền cho <strong>{approveTarget.companyName}</strong> xem thông tin
                  liên hệ của ứng viên <strong>{approveTarget.candidateName}</strong> cho vị trí{' '}
                  <strong>{approveTarget.jobTitle}</strong>?
                </p>
                <div className="rec-dialog-actions">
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
              <div className="rec-dialog-head">
                <h2 id={rejectTitleId} className="rec-dialog-title">
                  Từ chối yêu cầu mở liên hệ
                </h2>
                <button
                  type="button"
                  className="rj-btn rj-btn-ghost rj-btn-sm"
                  aria-label="Đóng hộp thoại"
                  disabled={submitting}
                  onClick={() => setRejectTarget(null)}
                >
                  <Icon name="x" size={16} />
                </button>
              </div>

              <form
                onSubmit={(event) => void handleSubmitReject(event)}
                className="rj-stack-md"
                noValidate
              >
                <p className="rec-withdraw-note">
                  Doanh nghiệp: <strong>{rejectTarget.companyName}</strong> • Ứng viên:{' '}
                  <strong>{rejectTarget.candidateName}</strong>.
                </p>

                {modalError && (
                  <div className="rj-alert rj-alert-error" role="alert">
                    <Icon name="alert-circle" size={16} />
                    <span>{modalError}</span>
                  </div>
                )}

                <div className="rj-stack-xs">
                  <label htmlFor={rejectReasonId} className="rj-field-label">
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
                    onChange={(event) => setRejectReason(event.target.value)}
                    placeholder="Nhập lý do từ chối cụ thể để doanh nghiệp biết và bổ sung..."
                  />
                  <span className="rec-field-hint">
                    {rejectReason.trim().length}/{MAX_REJECT_REASON} ký tự
                  </span>
                </div>

                <div className="rec-dialog-actions">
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
    </RoleHomeLayout>
  );
};

export default StaffContactRequestsPage;
