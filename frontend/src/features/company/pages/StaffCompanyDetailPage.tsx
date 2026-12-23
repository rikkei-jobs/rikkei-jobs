import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useParams } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { CompanyAvatar } from '../../../shared/components/Avatar';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import { handleDialogTabTrap } from '../../../shared/utils/dialogFocusUtils';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  createStaffHrAccount,
  fetchStaffCompanyDetail,
  lockStaffHrAccount,
  unlockStaffHrAccount,
} from '../api/staffCompaniesApi';
import { CompanyModerationPanel } from '../components/CompanyModerationPanel';
import { CompanyStatusBadge } from '../components/CompanyStatusBadge';
import {
  COMPANY_SIZE_OPTIONS,
  type CompanyProfile,
  type HrAccountDetail,
  type StaffCompanyDetail,
} from '../types/company.types';
import { formatDateTimeVi } from '../utils/formatDateTime';

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.message.trim().length > 0) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

function getCompanySizeLabel(size: CompanyProfile['size']): string {
  if (!size) {
    return 'Chưa cập nhật';
  }
  return COMPANY_SIZE_OPTIONS.find((option) => option.value === size)?.label ?? size;
}

function getSafeWebsiteHref(website: string | null | undefined): string | null {
  if (!website) {
    return null;
  }
  const trimmed = website.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

export const StaffCompanyDetailPage: React.FC = () => {
  const { companyId: companyIdParam } = useParams<{ companyId?: string }>();

  const parsedCompanyId = useMemo(() => {
    if (!companyIdParam || !/^\d+$/.test(companyIdParam)) {
      return null;
    }
    const num = Number.parseInt(companyIdParam, 10);
    return num > 0 ? num : null;
  }, [companyIdParam]);

  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const currentLoadKey = `${parsedCompanyId ?? 'invalid'}:${reloadNonce}`;
  const [loadedKey, setLoadedKey] = useState<string>('');
  const [errorState, setErrorState] = useState<{
    readonly key: string;
    readonly message: string;
  } | null>(null);
  const [detail, setDetail] = useState<StaffCompanyDetail | null>(null);

  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionWarning, setActionWarning] = useState<string | null>(null);

  // Create HR Account Modal
  const [isCreateOpen, setIsCreateOpen] = useState<boolean>(false);
  const [createFullName, setCreateFullName] = useState<string>('');
  const [createEmail, setCreateEmail] = useState<string>('');
  const [createErrors, setCreateErrors] = useState<{
    fullName?: string;
    email?: string;
  }>({});
  const [createSubmitError, setCreateSubmitError] = useState<string | null>(null);
  const [isCreatingHr, setIsCreatingHr] = useState<boolean>(false);

  // Lock HR Account Modal
  const [lockingAccount, setLockingAccount] = useState<HrAccountDetail | null>(null);
  const [lockReason, setLockReason] = useState<string>('');
  const [lockReasonError, setLockReasonError] = useState<string | null>(null);
  const [lockSubmitError, setLockSubmitError] = useState<string | null>(null);
  const [isLockingHr, setIsLockingHr] = useState<boolean>(false);

  // Unlock HR Account Modal
  const [unlockingAccount, setUnlockingAccount] = useState<HrAccountDetail | null>(null);
  const [unlockSubmitError, setUnlockSubmitError] = useState<string | null>(null);
  const [isUnlockingHr, setIsUnlockingHr] = useState<boolean>(false);

  const createDialogRef = useRef<HTMLDivElement | null>(null);
  const createFullNameInputRef = useRef<HTMLInputElement | null>(null);
  const lockDialogRef = useRef<HTMLDivElement | null>(null);
  const lockTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const unlockDialogRef = useRef<HTMLDivElement | null>(null);
  const restoreFocusRef = useRef<HTMLButtonElement | null>(null);

  const isAnyDialogOpen = isCreateOpen || Boolean(lockingAccount) || Boolean(unlockingAccount);
  useScrollLock(isAnyDialogOpen);

  // A reload after an action keeps the loaded company on screen, so focus stays where it was.
  const loading =
    parsedCompanyId !== null &&
    loadedKey !== currentLoadKey &&
    errorState?.key !== currentLoadKey &&
    detail?.company.id !== parsedCompanyId;
  const loadError =
    parsedCompanyId === null
      ? 'Mã doanh nghiệp không hợp lệ.'
      : errorState?.key === currentLoadKey
        ? errorState.message
        : null;

  useEffect(() => {
    if (parsedCompanyId === null) {
      return;
    }

    const controller = new AbortController();
    fetchStaffCompanyDetail(parsedCompanyId, controller.signal)
      .then((res) => {
        setDetail(res);
        setErrorState(null);
        setLoadedKey(currentLoadKey);
      })
      .catch((error: unknown) => {
        if (isAbortError(error)) {
          return;
        }
        setErrorState({
          key: currentLoadKey,
          message: extractErrorMessage(error, 'Không thể tải chi tiết doanh nghiệp.'),
        });
      });

    return () => {
      controller.abort();
    };
  }, [parsedCompanyId, currentLoadKey]);

  useEffect(() => {
    if (!isCreateOpen) {
      return;
    }
    const timer = window.setTimeout(() => {
      createFullNameInputRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isCreateOpen]);

  useEffect(() => {
    if (!lockingAccount) {
      return;
    }
    const timer = window.setTimeout(() => {
      lockTextareaRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [lockingAccount]);

  useEffect(() => {
    if (!unlockingAccount) {
      return;
    }
    const timer = window.setTimeout(() => {
      unlockDialogRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [unlockingAccount]);

  const restorePreviousFocus = useCallback(() => {
    const trigger = restoreFocusRef.current;
    restoreFocusRef.current = null;
    if (trigger && trigger.isConnected) {
      window.setTimeout(() => {
        trigger.focus();
      }, 0);
    }
  }, []);

  const closeCreateModal = useCallback(
    (shouldRestoreFocus = true) => {
      setIsCreateOpen(false);
      setCreateFullName('');
      setCreateEmail('');
      setCreateErrors({});
      setCreateSubmitError(null);
      if (shouldRestoreFocus) {
        restorePreviousFocus();
      } else {
        restoreFocusRef.current = null;
      }
    },
    [restorePreviousFocus],
  );

  const closeLockModal = useCallback(
    (shouldRestoreFocus = true) => {
      setLockingAccount(null);
      setLockReason('');
      setLockReasonError(null);
      setLockSubmitError(null);
      if (shouldRestoreFocus) {
        restorePreviousFocus();
      } else {
        restoreFocusRef.current = null;
      }
    },
    [restorePreviousFocus],
  );

  const closeUnlockModal = useCallback(
    (shouldRestoreFocus = true) => {
      setUnlockingAccount(null);
      setUnlockSubmitError(null);
      if (shouldRestoreFocus) {
        restorePreviousFocus();
      } else {
        restoreFocusRef.current = null;
      }
    },
    [restorePreviousFocus],
  );

  const handleOpenCreateModal = (event: React.MouseEvent<HTMLButtonElement>) => {
    restoreFocusRef.current = event.currentTarget;
    setCreateFullName('');
    setCreateEmail('');
    setCreateErrors({});
    setCreateSubmitError(null);
    setIsCreateOpen(true);
  };

  const handleOpenLockModal = (
    account: HrAccountDetail,
    event: React.MouseEvent<HTMLButtonElement>,
  ) => {
    restoreFocusRef.current = event.currentTarget;
    setLockReason('');
    setLockReasonError(null);
    setLockSubmitError(null);
    setLockingAccount(account);
  };

  const handleOpenUnlockModal = (
    account: HrAccountDetail,
    event: React.MouseEvent<HTMLButtonElement>,
  ) => {
    restoreFocusRef.current = event.currentTarget;
    setUnlockSubmitError(null);
    setUnlockingAccount(account);
  };

  const handleSubmitCreateHr = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!detail || isCreatingHr) {
      return;
    }

    const trimmedName = createFullName.trim();
    const trimmedEmail = createEmail.trim();
    const nextErrors: { fullName?: string; email?: string } = {};
    if (!trimmedName) {
      nextErrors.fullName = 'Vui lòng nhập họ và tên người phụ trách HR.';
    } else if (trimmedName.length > 100) {
      nextErrors.fullName = 'Họ và tên không được vượt quá 100 ký tự.';
    }
    if (!trimmedEmail) {
      nextErrors.email = 'Vui lòng nhập email tài khoản HR.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = 'Email không đúng định dạng.';
    }

    if (nextErrors.fullName || nextErrors.email) {
      setCreateErrors(nextErrors);
      return;
    }

    setIsCreatingHr(true);
    setCreateErrors({});
    setCreateSubmitError(null);
    try {
      const created = await createStaffHrAccount(detail.company.id, {
        fullName: trimmedName,
        email: trimmedEmail,
      });
      setIsCreatingHr(false);
      closeCreateModal(true);
      setActionWarning(null);
      setActionNotice(
        `Đã tạo tài khoản HR "${created.fullName}" (${created.email}). Thông tin đăng nhập ban đầu đã được gửi qua email.`,
      );
      setReloadNonce((n) => n + 1);
    } catch (error: unknown) {
      setIsCreatingHr(false);
      if (
        error instanceof ApiError &&
        (error.status === 502 || error.code === 'EMAIL_DELIVERY_FAILED')
      ) {
        closeCreateModal(true);
        setActionNotice(null);
        setActionWarning(
          error.message ||
            'Tài khoản HR đã được tạo nhưng chưa thể gửi email kích hoạt. Vui lòng kiểm tra danh sách bên dưới.',
        );
        setReloadNonce((n) => n + 1);
        return;
      }
      setCreateSubmitError(extractErrorMessage(error, 'Không thể tạo tài khoản HR.'));
    }
  };

  const handleSubmitLockHr = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!lockingAccount || isLockingHr) {
      return;
    }

    const trimmedReason = lockReason.trim();
    if (!trimmedReason) {
      setLockReasonError('Vui lòng nhập lý do khoá tài khoản.');
      lockTextareaRef.current?.focus();
      return;
    }
    if (trimmedReason.length > 500) {
      setLockReasonError('Lý do khoá tài khoản không được vượt quá 500 ký tự.');
      lockTextareaRef.current?.focus();
      return;
    }

    setIsLockingHr(true);
    setLockReasonError(null);
    setLockSubmitError(null);
    try {
      const updated = await lockStaffHrAccount(lockingAccount.id, { reason: trimmedReason });
      setIsLockingHr(false);
      closeLockModal(false);
      setActionWarning(null);
      setActionNotice(`Đã khóa tài khoản HR ${updated.email}.`);
      setReloadNonce((n) => n + 1);
    } catch (error: unknown) {
      setIsLockingHr(false);
      setLockSubmitError(extractErrorMessage(error, 'Không thể khóa tài khoản HR.'));
    }
  };

  const handleConfirmUnlockHr = async () => {
    if (!unlockingAccount || isUnlockingHr) {
      return;
    }

    setIsUnlockingHr(true);
    setUnlockSubmitError(null);
    try {
      const updated = await unlockStaffHrAccount(unlockingAccount.id);
      setIsUnlockingHr(false);
      closeUnlockModal(false);
      setActionWarning(null);
      setActionNotice(`Đã mở khóa tài khoản HR ${updated.email}.`);
      setReloadNonce((n) => n + 1);
    } catch (error: unknown) {
      setIsUnlockingHr(false);
      setUnlockSubmitError(extractErrorMessage(error, 'Không thể mở khóa tài khoản HR.'));
    }
  };

  const createModal = isCreateOpen
    ? createPortal(
        <div
          className="rj-dialog-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isCreatingHr) {
              closeCreateModal(true);
            }
          }}
        >
          <div
            ref={createDialogRef}
            className="rj-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-hr-dialog-title"
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !isCreatingHr) {
                event.preventDefault();
                closeCreateModal(true);
                return;
              }
              handleDialogTabTrap(event, createDialogRef.current);
            }}
          >
            <div className="rj-dialog-header">
              <div className="rj-dialog-header-main">
                <h2 id="create-hr-dialog-title" className="rj-dialog-title">
                  Thêm tài khoản HR
                </h2>
                <p className="rj-dialog-subtitle">{detail?.company.name}</p>
              </div>
              <button
                type="button"
                className="rj-btn rj-btn-ghost rj-btn-sm rj-dialog-close"
                aria-label="Đóng hộp thoại thêm tài khoản HR"
                disabled={isCreatingHr}
                onClick={() => closeCreateModal(true)}
              >
                <Icon name="x" size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmitCreateHr}>
              <div className="rj-dialog-body rj-stack-sm">
                {createSubmitError && (
                  <div className="rj-alert rj-alert-danger" role="alert">
                    <Icon name="alert-circle" size={16} />
                    <span>{createSubmitError}</span>
                  </div>
                )}

                <div className="rj-form-group">
                  <label htmlFor="create-hr-fullname" className="rj-label">
                    Họ và tên <span aria-hidden="true">*</span>
                  </label>
                  <input
                    ref={createFullNameInputRef}
                    id="create-hr-fullname"
                    type="text"
                    className="rj-input"
                    value={createFullName}
                    disabled={isCreatingHr}
                    aria-invalid={Boolean(createErrors.fullName)}
                    placeholder="VD: Nguyễn Thị Lan"
                    onChange={(event) => {
                      setCreateFullName(event.target.value);
                      setCreateErrors((prev) => ({ ...prev, fullName: undefined }));
                    }}
                  />
                  {createErrors.fullName && (
                    <p className="rj-field-error">{createErrors.fullName}</p>
                  )}
                </div>

                <div className="rj-form-group">
                  <label htmlFor="create-hr-email" className="rj-label">
                    Email đăng nhập <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="create-hr-email"
                    type="email"
                    className="rj-input"
                    value={createEmail}
                    disabled={isCreatingHr}
                    aria-invalid={Boolean(createErrors.email)}
                    placeholder="VD: hr@company.example.vn"
                    onChange={(event) => {
                      setCreateEmail(event.target.value);
                      setCreateErrors((prev) => ({ ...prev, email: undefined }));
                    }}
                  />
                  {createErrors.email && <p className="rj-field-error">{createErrors.email}</p>}
                </div>
              </div>

              <div className="rj-dialog-actions">
                <button
                  type="button"
                  className="rj-btn rj-btn-secondary"
                  disabled={isCreatingHr}
                  onClick={() => closeCreateModal(true)}
                >
                  Hủy
                </button>
                <button type="submit" className="rj-btn rj-btn-primary" disabled={isCreatingHr}>
                  {isCreatingHr ? 'Đang tạo...' : 'Tạo tài khoản HR'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body,
      )
    : null;

  const lockModal = lockingAccount
    ? createPortal(
        <div
          className="rj-dialog-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isLockingHr) {
              closeLockModal(true);
            }
          }}
        >
          <div
            ref={lockDialogRef}
            className="rj-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="lock-hr-dialog-title"
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !isLockingHr) {
                event.preventDefault();
                closeLockModal(true);
                return;
              }
              handleDialogTabTrap(event, lockDialogRef.current);
            }}
          >
            <div className="rj-dialog-header">
              <div className="rj-dialog-header-main">
                <h2 id="lock-hr-dialog-title" className="rj-dialog-title">
                  Khoá tài khoản HR
                </h2>
                <p className="rj-dialog-subtitle">
                  {lockingAccount.fullName} ({lockingAccount.email})
                </p>
              </div>
              <button
                type="button"
                className="rj-btn rj-btn-ghost rj-btn-sm rj-dialog-close"
                aria-label="Đóng hộp thoại khoá tài khoản"
                disabled={isLockingHr}
                onClick={() => closeLockModal(true)}
              >
                <Icon name="x" size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmitLockHr}>
              <div className="rj-dialog-body rj-stack-sm">
                <p>
                  Tài khoản sau khi khóa sẽ bị từ chối truy cập ngay ở request kế tiếp và không thể
                  đăng nhập cho tới khi được mở khóa.
                </p>

                {lockSubmitError && (
                  <div className="rj-alert rj-alert-danger" role="alert">
                    <Icon name="alert-circle" size={16} />
                    <span>{lockSubmitError}</span>
                  </div>
                )}

                <div className="rj-form-group">
                  <label htmlFor="lock-hr-reason" className="rj-label">
                    Lý do khoá tài khoản <span aria-hidden="true">*</span>
                  </label>
                  <textarea
                    ref={lockTextareaRef}
                    id="lock-hr-reason"
                    className="rj-input cp-textarea"
                    rows={3}
                    value={lockReason}
                    disabled={isLockingHr}
                    aria-invalid={Boolean(lockReasonError)}
                    placeholder="Nhập lý do khóa tài khoản HR..."
                    onChange={(event) => {
                      setLockReason(event.target.value);
                      if (lockReasonError) {
                        setLockReasonError(null);
                      }
                    }}
                  />
                  {lockReasonError && (
                    <p className="rj-field-error" role="alert">
                      {lockReasonError}
                    </p>
                  )}
                </div>
              </div>

              <div className="rj-dialog-actions">
                <button
                  type="button"
                  className="rj-btn rj-btn-secondary"
                  disabled={isLockingHr}
                  onClick={() => closeLockModal(true)}
                >
                  Hủy
                </button>
                <button type="submit" className="rj-btn rj-btn-destructive" disabled={isLockingHr}>
                  {isLockingHr ? 'Đang khóa...' : 'Xác nhận khoá tài khoản'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body,
      )
    : null;

  const unlockModal = unlockingAccount
    ? createPortal(
        <div
          className="rj-dialog-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isUnlockingHr) {
              closeUnlockModal(true);
            }
          }}
        >
          <div
            ref={unlockDialogRef}
            className="rj-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="unlock-hr-dialog-title"
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !isUnlockingHr) {
                event.preventDefault();
                closeUnlockModal(true);
                return;
              }
              handleDialogTabTrap(event, unlockDialogRef.current);
            }}
          >
            <div className="rj-dialog-header">
              <div className="rj-dialog-header-main">
                <h2 id="unlock-hr-dialog-title" className="rj-dialog-title">
                  Mở khoá tài khoản HR
                </h2>
                <p className="rj-dialog-subtitle">
                  {unlockingAccount.fullName} ({unlockingAccount.email})
                </p>
              </div>
              <button
                type="button"
                className="rj-btn rj-btn-ghost rj-btn-sm rj-dialog-close"
                aria-label="Đóng hộp thoại mở khoá tài khoản"
                disabled={isUnlockingHr}
                onClick={() => closeUnlockModal(true)}
              >
                <Icon name="x" size={16} />
              </button>
            </div>

            <div className="rj-dialog-body rj-stack-sm">
              <p>
                Tài khoản sẽ được khôi phục trạng thái Hoạt động và cho phép đăng nhập lại hệ thống.
              </p>
              {unlockingAccount.lockedReason && (
                <p className="rj-cand-meta">Lý do khóa trước đó: {unlockingAccount.lockedReason}</p>
              )}
              {unlockSubmitError && (
                <div className="rj-alert rj-alert-danger" role="alert">
                  <Icon name="alert-circle" size={16} />
                  <span>{unlockSubmitError}</span>
                </div>
              )}
            </div>

            <div className="rj-dialog-actions">
              <button
                type="button"
                className="rj-btn rj-btn-secondary"
                disabled={isUnlockingHr}
                onClick={() => closeUnlockModal(true)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="rj-btn rj-btn-primary"
                disabled={isUnlockingHr}
                onClick={handleConfirmUnlockHr}
              >
                {isUnlockingHr ? 'Đang mở khóa...' : 'Xác nhận mở khoá'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )
    : null;

  const company = detail?.company ?? null;
  const hrAccounts = detail?.hrAccounts ?? [];
  const safeWebsite = company ? getSafeWebsiteHref(company.website) : null;

  return (
    <RoleHomeLayout
      roleTitle="Nhân viên vận hành"
      roleBadgeClass="rj-role-staff"
      roleIcon="building"
      hideAccountCard
      density="dense"
      isLoading={loading}
    >
      <div className="rj-page rj-stack-md">
        {loading ? (
          <ListSkeleton count={4} label="Đang tải thông tin chi tiết doanh nghiệp..." />
        ) : loadError || !company ? (
          <div className="rj-stack-md">
            <ErrorState
              headingLevel={1}
              title="Không thể tải chi tiết doanh nghiệp"
              message={loadError ?? 'Không tìm thấy doanh nghiệp.'}
              onRetry={parsedCompanyId !== null ? () => setReloadNonce((n) => n + 1) : undefined}
            />
            <div>
              <Link to="/staff/companies" className="rj-btn rj-btn-secondary">
                <Icon name="arrow-left" size={16} />
                <span>Quay lại danh sách doanh nghiệp</span>
              </Link>
            </div>
          </div>
        ) : (
          <>
            <header className="rj-cmd-header">
              <div className="rj-cmd-header-main">
                <span className="rj-cmd-kicker">
                  <Link to="/staff/companies" className="rj-link">
                    Doanh nghiệp
                  </Link>
                  <span>/</span>
                  <span>#{company.id}</span>
                </span>
                <div className="rj-row">
                  <CompanyAvatar
                    name={company.name}
                    logoUrl={company.logoUrl ?? undefined}
                    size="md"
                  />
                  <h1 className="rj-cmd-title">{company.name}</h1>
                  <CompanyStatusBadge status={company.status} />
                </div>
                <p className="rj-cmd-sub">
                  Mã số thuế: <span className="rj-mono rj-tabular-nums">{company.taxCode}</span>
                </p>
              </div>
              <div className="rj-cmd-actions">
                <Link to="/staff/companies" className="rj-btn rj-btn-secondary">
                  <Icon name="arrow-left" size={16} />
                  <span>Danh sách doanh nghiệp</span>
                </Link>
              </div>
            </header>

            {actionNotice && (
              <div className="rj-alert rj-alert-success" role="status">
                <Icon name="check-circle" size={16} />
                <span>{actionNotice}</span>
              </div>
            )}

            {actionWarning && (
              <div className="rj-alert rj-alert-danger" role="alert">
                <Icon name="alert-circle" size={16} />
                <span>{actionWarning}</span>
              </div>
            )}

            <section className="rj-docked-panel" aria-labelledby="staff-company-summary-heading">
              <div className="rj-docked-panel-head">
                <h2 id="staff-company-summary-heading" className="rj-docked-panel-title">
                  Thông tin doanh nghiệp
                </h2>
              </div>
              <div className="rj-docked-panel-body rj-stack-md">
                <dl className="rj-facts-grid rj-list-reset">
                  <div className="rj-fact-box">
                    <dt className="rj-fact-label">Lĩnh vực</dt>
                    <dd className="rj-fact-value">{company.industry?.trim() || 'Chưa cập nhật'}</dd>
                  </div>
                  <div className="rj-fact-box">
                    <dt className="rj-fact-label">Quy mô</dt>
                    <dd className="rj-fact-value">{getCompanySizeLabel(company.size)}</dd>
                  </div>
                  <div className="rj-fact-box">
                    <dt className="rj-fact-label">Thành phố</dt>
                    <dd className="rj-fact-value">{company.city?.trim() || 'Chưa cập nhật'}</dd>
                  </div>
                  <div className="rj-fact-box">
                    <dt className="rj-fact-label">Địa chỉ</dt>
                    <dd className="rj-fact-value">{company.address?.trim() || 'Chưa cập nhật'}</dd>
                  </div>
                  <div className="rj-fact-box">
                    <dt className="rj-fact-label">Website</dt>
                    <dd className="rj-fact-value">
                      {safeWebsite ? (
                        <a
                          href={safeWebsite}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rj-link"
                        >
                          {safeWebsite}
                        </a>
                      ) : (
                        'Chưa cập nhật'
                      )}
                    </dd>
                  </div>
                  <div className="rj-fact-box">
                    <dt className="rj-fact-label">Số tài khoản HR</dt>
                    <dd className="rj-fact-value rj-tabular-nums">
                      {company.hrCount ?? hrAccounts.length}
                    </dd>
                  </div>
                  <div className="rj-fact-box">
                    <dt className="rj-fact-label">Số tin tuyển dụng (JD)</dt>
                    <dd className="rj-fact-value rj-tabular-nums">{company.jobCount ?? 0}</dd>
                  </div>
                </dl>

                <div className="rj-stack-xs rj-divider-top">
                  <span className="rj-fact-label">Mô tả doanh nghiệp</span>
                  <p className="rj-fact-value" style={{ whiteSpace: 'pre-line' }}>
                    {company.description?.trim() || 'Chưa có mô tả giới thiệu doanh nghiệp.'}
                  </p>
                </div>
              </div>
            </section>

            <CompanyModerationPanel
              companyId={company.id}
              companyName={company.name}
              locked={company.status === 'LOCKED'}
              onChanged={() => setReloadNonce((n) => n + 1)}
            />

            <section className="rj-docked-panel" aria-labelledby="staff-company-hr-heading">
              <div className="rj-docked-panel-head">
                <div className="rj-row">
                  <h2 id="staff-company-hr-heading" className="rj-docked-panel-title">
                    Danh sách tài khoản HR
                  </h2>
                  <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                    {hrAccounts.length} tài khoản
                  </span>
                </div>
                <button
                  type="button"
                  className="rj-btn rj-btn-primary rj-btn-sm"
                  onClick={handleOpenCreateModal}
                >
                  <Icon name="plus" size={16} />
                  <span>Thêm tài khoản HR</span>
                </button>
              </div>

              <div className="rj-docked-panel-body">
                {hrAccounts.length === 0 ? (
                  <EmptyState
                    headingLevel={3}
                    icon="user"
                    title="Chưa có tài khoản HR nào"
                    description="Thêm tài khoản HR để doanh nghiệp có thể đăng nhập quản lý hồ sơ và tin tuyển dụng."
                    action={
                      <button
                        type="button"
                        className="rj-btn rj-btn-primary"
                        onClick={handleOpenCreateModal}
                      >
                        <Icon name="plus" size={16} />
                        <span>Thêm tài khoản HR</span>
                      </button>
                    }
                  />
                ) : (
                  <div className="rj-table-wrap">
                    <table className="rj-data-table">
                      <thead>
                        <tr>
                          <th scope="col">Họ và tên</th>
                          <th scope="col">Email</th>
                          <th scope="col">Trạng thái</th>
                          <th scope="col">Đổi mật khẩu</th>
                          <th scope="col">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hrAccounts.map((account) => {
                          const isLocked = account.status === 'LOCKED';
                          return (
                            <tr key={account.id}>
                              <td>
                                <strong>{account.fullName}</strong>
                              </td>
                              <td>{account.email}</td>
                              <td>
                                <div className="rj-stack-xs">
                                  <span
                                    className={
                                      isLocked
                                        ? 'rj-badge rj-badge-error'
                                        : 'rj-badge rj-badge-success'
                                    }
                                  >
                                    <Icon name={isLocked ? 'lock' : 'check-circle'} size={13} />
                                    <span>{isLocked ? 'Đã khóa' : 'Hoạt động'}</span>
                                  </span>
                                  {isLocked && account.lockedReason && (
                                    <span className="rj-cand-meta">
                                      Lý do: {account.lockedReason}
                                    </span>
                                  )}
                                  {isLocked && account.lockedAt && (
                                    <span className="rj-cand-meta rj-tabular-nums">
                                      Khóa lúc: {formatDateTimeVi(account.lockedAt)}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td>
                                {account.mustChangePassword ? (
                                  <span className="rj-badge rj-badge-warning">
                                    Cần đổi MK lần đầu
                                  </span>
                                ) : (
                                  <span className="rj-badge rj-badge-neutral">Đã hoàn tất</span>
                                )}
                              </td>
                              <td>
                                {isLocked ? (
                                  <button
                                    type="button"
                                    className="rj-btn rj-btn-secondary rj-btn-sm"
                                    onClick={(event) => handleOpenUnlockModal(account, event)}
                                  >
                                    Mở khoá tài khoản
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    className="rj-btn rj-btn-destructive rj-btn-sm"
                                    onClick={(event) => handleOpenLockModal(account, event)}
                                  >
                                    Khoá tài khoản
                                  </button>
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
          </>
        )}
      </div>

      {createModal}
      {lockModal}
      {unlockModal}
    </RoleHomeLayout>
  );
};

export default StaffCompanyDetailPage;
