import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { PageHeader } from '../../../shared/components/PageHeader';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { formatDisplayDate } from '../../../shared/utils/dateFormat';
import { handleDialogTabTrap } from '../../../shared/utils/dialogFocusUtils';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  declineMyInvitation,
  fetchMyInvitations,
  mapJobCandidateError,
  type CandidateInvitationItem,
  type JobInvitationStatus,
} from '../api/jobCandidatesApi';
import { formatApplicationDateTime, isAbortError } from '../api/recruitmentApi';
import { ApplyDialog } from '../components/ApplyDialog';
import type { ApplicationDetailResponse, JobApplyTarget } from '../types';

function renderInvitationStatusBadge(status: JobInvitationStatus): React.ReactNode {
  if (status === 'APPLIED') {
    return <span className="rj-badge rj-badge-success">Đã ứng tuyển</span>;
  }
  if (status === 'DECLINED') {
    return <span className="rj-badge rj-badge-neutral">Đã từ chối</span>;
  }
  return <span className="rj-badge rj-badge-info">Chờ phản hồi</span>;
}

export const CandidateInvitationsPage: React.FC = () => {
  const [invitations, setInvitations] = useState<readonly CandidateInvitationItem[]>([]);
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [loadedNonce, setLoadedNonce] = useState<number | null>(null);
  const [errorState, setErrorState] = useState<{
    readonly nonce: number;
    readonly message: string;
  } | null>(null);

  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [applyTarget, setApplyTarget] = useState<JobApplyTarget | null>(null);

  const [decliningInvitation, setDecliningInvitation] = useState<CandidateInvitationItem | null>(
    null,
  );
  const [isDeclining, setIsDeclining] = useState<boolean>(false);
  const [declineError, setDeclineError] = useState<string | null>(null);

  const declineDialogRef = useRef<HTMLDivElement | null>(null);
  const restoreFocusRef = useRef<HTMLButtonElement | null>(null);

  useScrollLock(Boolean(decliningInvitation));

  const loading = loadedNonce === null && errorState?.nonce !== reloadNonce;
  const loadError = errorState?.nonce === reloadNonce ? errorState.message : null;

  useEffect(() => {
    const controller = new AbortController();

    fetchMyInvitations(controller.signal)
      .then((items) => {
        setInvitations(items);
        setErrorState(null);
        setLoadedNonce(reloadNonce);
      })
      .catch((error: unknown) => {
        if (isAbortError(error)) {
          return;
        }
        setErrorState({
          nonce: reloadNonce,
          message: mapJobCandidateError(error, 'Không thể tải danh sách lời mời ứng tuyển.'),
        });
      });

    return () => {
      controller.abort();
    };
  }, [reloadNonce]);

  useEffect(() => {
    if (!decliningInvitation) {
      return;
    }
    const timer = window.setTimeout(() => {
      declineDialogRef.current?.focus();
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [decliningInvitation]);

  const dismissDeclineDialog = useCallback(() => {
    setDecliningInvitation(null);
    setDeclineError(null);
    const trigger = restoreFocusRef.current;
    restoreFocusRef.current = null;
    if (trigger && trigger.isConnected) {
      window.setTimeout(() => {
        trigger.focus();
      }, 0);
    }
  }, []);

  const handleOpenDeclineDialog = (
    invitation: CandidateInvitationItem,
    event: React.MouseEvent<HTMLButtonElement>,
  ) => {
    restoreFocusRef.current = event.currentTarget;
    setDeclineError(null);
    setDecliningInvitation(invitation);
  };

  const handleConfirmDecline = async () => {
    if (!decliningInvitation || isDeclining) {
      return;
    }
    setIsDeclining(true);
    setDeclineError(null);
    try {
      const updated = await declineMyInvitation(decliningInvitation.id);
      setInvitations((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setIsDeclining(false);
      dismissDeclineDialog();
      setActionError(null);
      setActionSuccess(`Đã từ chối lời mời ứng tuyển vị trí "${updated.jobTitle}".`);
    } catch (error: unknown) {
      setIsDeclining(false);
      setDeclineError(mapJobCandidateError(error, 'Không thể từ chối lời mời ứng tuyển.'));
    }
  };

  const handleApplySuccess = (application: ApplicationDetailResponse) => {
    setInvitations((prev) =>
      prev.map((item) =>
        item.jobId === application.jobId && item.status === 'SENT'
          ? { ...item, status: 'APPLIED' }
          : item,
      ),
    );
    setActionError(null);
    setActionSuccess(`Đã nộp hồ sơ ứng tuyển vị trí "${application.jobTitle}".`);
    setReloadNonce((n) => n + 1);
  };

  const declineModal = decliningInvitation
    ? createPortal(
        <div
          className="rj-dialog-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isDeclining) {
              dismissDeclineDialog();
            }
          }}
        >
          <div
            ref={declineDialogRef}
            className="rj-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="decline-invitation-dialog-title"
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !isDeclining) {
                event.preventDefault();
                dismissDeclineDialog();
                return;
              }
              handleDialogTabTrap(event, declineDialogRef.current);
            }}
          >
            <div className="rj-dialog-header">
              <div className="rj-dialog-header-main">
                <h2 id="decline-invitation-dialog-title" className="rj-dialog-title">
                  Xác nhận từ chối lời mời
                </h2>
                <p className="rj-dialog-subtitle">
                  {decliningInvitation.jobTitle} · {decliningInvitation.companyName}
                </p>
              </div>
              <button
                type="button"
                className="rj-btn rj-btn-ghost rj-btn-sm rj-dialog-close"
                aria-label="Đóng hộp thoại từ chối lời mời"
                disabled={isDeclining}
                onClick={dismissDeclineDialog}
              >
                <Icon name="x" size={16} />
              </button>
            </div>

            <div className="rj-dialog-body rj-stack-sm">
              <p>
                Bạn có chắc chắn muốn từ chối lời mời ứng tuyển vị trí{' '}
                <strong>{decliningInvitation.jobTitle}</strong> từ{' '}
                <strong>{decliningInvitation.companyName}</strong>?
              </p>

              {declineError && (
                <div className="rj-alert rj-alert-danger" role="alert">
                  <Icon name="alert-circle" size={16} />
                  <span>{declineError}</span>
                </div>
              )}
            </div>

            <div className="rj-dialog-actions">
              <button
                type="button"
                className="rj-btn rj-btn-secondary"
                disabled={isDeclining}
                onClick={dismissDeclineDialog}
              >
                Hủy
              </button>
              <button
                type="button"
                className="rj-btn rj-btn-destructive"
                disabled={isDeclining}
                onClick={handleConfirmDecline}
              >
                {isDeclining ? 'Đang xử lý...' : 'Xác nhận từ chối'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )
    : null;

  return (
    <RoleHomeLayout
      roleBadgeClass="rj-role-candidate"
      roleIcon="user"
      description="Theo dõi lời mời ứng tuyển từ doanh nghiệp đối tác"
      density="airy"
      hideAccountCard
    >
      <section className="rj-stack-lg rj-page">
        <PageHeader
          headingLevel={1}
          title="Lời mời ứng tuyển"
          subtitle="Theo dõi thư mời từ doanh nghiệp đối tác, ứng tuyển bằng CV cá nhân hoặc phản hồi từ chối."
          actions={
            <div className="rj-row">
              <Link to="/candidate/applications" className="rj-btn rj-btn-secondary">
                <Icon name="file-check" size={16} />
                <span>Đơn ứng tuyển</span>
              </Link>
              <Link to="/candidate/jobs" className="rj-btn rj-btn-secondary">
                <Icon name="briefcase" size={16} />
                <span>Tìm việc làm</span>
              </Link>
            </div>
          }
        />

        {actionSuccess && (
          <div className="rj-alert rj-alert-success" role="status" aria-live="polite">
            <Icon name="check-circle" size={18} />
            <span>{actionSuccess}</span>
          </div>
        )}

        {actionError && (
          <div className="rj-alert rj-alert-danger" role="alert">
            <Icon name="alert-circle" size={18} />
            <span>{actionError}</span>
          </div>
        )}

        {loading ? (
          <ListSkeleton variant="card" count={3} label="Đang tải danh sách lời mời ứng tuyển..." />
        ) : loadError ? (
          <ErrorState
            headingLevel={2}
            title="Không thể tải danh sách lời mời"
            message={loadError}
            onRetry={() => setReloadNonce((n) => n + 1)}
          />
        ) : invitations.length === 0 ? (
          <EmptyState
            headingLevel={2}
            icon="mail"
            title="Chưa có lời mời ứng tuyển nào"
            description="Khi doanh nghiệp gửi lời mời phù hợp với hồ sơ năng lực của bạn, thông tin sẽ hiển thị tại đây."
            action={
              <Link to="/candidate/jobs" className="rj-btn rj-btn-primary">
                Khám phá việc làm
              </Link>
            }
          />
        ) : (
          <div className="rj-stack-md">
            {invitations.map((invitation) => {
              const isSent = invitation.status === 'SENT';
              const canApply = isSent && invitation.jobEligibleToApply;

              return (
                <article
                  key={invitation.id}
                  className="rj-surface-card rj-stack-md"
                  aria-label={`Lời mời ${invitation.jobTitle}`}
                >
                  <div className="rj-row-between" style={{ flexWrap: 'wrap' }}>
                    <div className="rj-stack-xs rj-min-w-0 rj-flex-1">
                      <h2 className="rj-docked-panel-title">{invitation.jobTitle}</h2>
                      <p className="rj-cand-meta">
                        <Icon name="building" size={15} /> {invitation.companyName}
                      </p>
                    </div>
                    {renderInvitationStatusBadge(invitation.status)}
                  </div>

                  {invitation.message && (
                    <div className="rj-surface-card--inset">
                      <p style={{ whiteSpace: 'pre-line', margin: 0 }}>{invitation.message}</p>
                    </div>
                  )}

                  <div className="rj-row" style={{ flexWrap: 'wrap' }}>
                    <span className="rj-cand-meta rj-tabular-nums">
                      Hạn nộp JD: {formatDisplayDate(invitation.jobDeadline)}
                    </span>
                    <span className="rj-cand-meta rj-tabular-nums">
                      Ngày nhận lời mời: {formatApplicationDateTime(invitation.createdAt)}
                    </span>
                  </div>

                  {isSent && !invitation.jobEligibleToApply && (
                    <div className="rj-alert rj-alert-warning" role="note">
                      <Icon name="alert-circle" size={16} />
                      <span>Tin tuyển dụng đã đóng hoặc hết hạn.</span>
                    </div>
                  )}

                  <div className="rj-row" style={{ flexWrap: 'wrap' }}>
                    {isSent && (
                      <>
                        <button
                          type="button"
                          className="rj-btn rj-btn-primary"
                          disabled={!canApply}
                          onClick={() =>
                            setApplyTarget({
                              jobId: invitation.jobId,
                              title: invitation.jobTitle,
                              companyName: invitation.companyName,
                            })
                          }
                        >
                          <Icon name="send" size={15} />
                          Ứng tuyển
                        </button>
                        <button
                          type="button"
                          className="rj-btn rj-btn-secondary"
                          onClick={(event) => handleOpenDeclineDialog(invitation, event)}
                        >
                          Từ chối
                        </button>
                      </>
                    )}

                    {invitation.status === 'APPLIED' && (
                      <Link to="/candidate/applications" className="rj-btn rj-btn-secondary">
                        <Icon name="file-check" size={15} />
                        Xem đơn ứng tuyển
                      </Link>
                    )}

                    <Link
                      to={`/candidate/jobs/${invitation.jobId}`}
                      className="rj-btn rj-btn-ghost"
                    >
                      Xem chi tiết JD
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {applyTarget && (
        <ApplyDialog
          isOpen
          job={applyTarget}
          onClose={() => setApplyTarget(null)}
          onSuccess={handleApplySuccess}
        />
      )}

      {declineModal}
    </RoleHomeLayout>
  );
};

export default CandidateInvitationsPage;
