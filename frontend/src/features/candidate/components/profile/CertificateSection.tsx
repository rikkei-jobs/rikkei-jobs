import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiError } from '../../../../shared/api/auth';
import { requestBlob } from '../../../../shared/api/httpClient';
import { EmptyState } from '../../../../shared/components/EmptyState';
import { Icon } from '../../../../shared/components/Icon';
import { SectionTitle } from '../../../../shared/components/SectionTitle';
import { useScrollLock } from '../../../../shared/hooks/useScrollLock';
import { formatDisplayDate } from '../../../../shared/utils/dateFormat';
import { handleDialogTabTrap, restoreDialogFocus } from '../../../../shared/utils/dialogFocusUtils';
import { mapProfileError } from '../../api/profileApi';
import type { Certificate, CertificatePayload, UploadedFile } from '../../api/profileTypes';

export interface CertificateSectionProps {
  readonly items: readonly Certificate[];
  readonly busy: boolean;
  readonly error: string | null;
  readonly onCreate: (payload: CertificatePayload) => Promise<boolean> | void;
  readonly onUpdate: (id: number, payload: CertificatePayload) => Promise<boolean> | void;
  readonly onDelete: (id: number) => Promise<boolean> | void;
  readonly onUpload: (file: File) => Promise<UploadedFile>;
  readonly onClearError?: () => void;
}

interface FormState {
  name: string;
  issuer: string;
  issuedAt: string;
  expiresAt: string;
  fileUrl: string;
  fileType: '' | 'PDF' | 'JPG' | 'PNG';
}

type FieldErrors = Partial<Record<'name' | 'expiresAt', string>>;

const ALLOWED_MIME_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const EMPTY_FORM: FormState = {
  name: '',
  issuer: '',
  issuedAt: '',
  expiresAt: '',
  fileUrl: '',
  fileType: '',
};

const toFormState = (item?: Certificate | null): FormState =>
  item
    ? {
        name: item.name,
        issuer: item.issuer ?? '',
        issuedAt: item.issuedAt ?? '',
        expiresAt: item.expiresAt ?? '',
        fileUrl: item.fileUrl ?? '',
        fileType: item.fileType ?? '',
      }
    : EMPTY_FORM;

interface CertificateFormDialogProps {
  readonly mode: 'new' | Certificate;
  readonly busy: boolean;
  readonly serverError: string | null;
  readonly onClose: () => void;
  readonly onUpload: (file: File) => Promise<UploadedFile>;
  readonly onSubmit: (payload: CertificatePayload) => Promise<boolean>;
  readonly resolveFallbackFocus: () => HTMLElement | null;
}

const CertificateFormDialog: React.FC<CertificateFormDialogProps> = ({
  mode,
  busy,
  serverError,
  onClose,
  onUpload,
  onSubmit,
  resolveFallbackFocus,
}) => {
  const titleId = useId();
  const [form, setForm] = useState<FormState>(() => toFormState(mode === 'new' ? null : mode));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [uploading, setUploading] = useState(false);
  const [uploadingFileName, setUploadingFileName] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [failedUploadFile, setFailedUploadFile] = useState<File | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const expiresRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const uploadSeqRef = useRef(0);
  const lockedRef = useRef(busy || uploading);
  const onCloseRef = useRef(onClose);
  const resolveFallbackRef = useRef(resolveFallbackFocus);

  useEffect(() => {
    lockedRef.current = busy || uploading;
  }, [busy, uploading]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    resolveFallbackRef.current = resolveFallbackFocus;
  }, [resolveFallbackFocus]);

  useScrollLock(true);

  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    // Focus dialog container synchronously so focus leaves the trigger immediately without
    // landing inside <input> before the trigger Enter keyup/implicit submit settles.
    dialogRef.current?.focus();
    const focusTimer = window.setTimeout(() => {
      nameRef.current?.focus();
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (!lockedRef.current) {
          uploadSeqRef.current += 1;
          onCloseRef.current();
        }
        return;
      }
      handleDialogTabTrap(event, dialogRef.current);
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.clearTimeout(focusTimer);
      uploadSeqRef.current += 1;
      document.removeEventListener('keydown', handleKeyDown, true);
      restoreDialogFocus(previousFocusRef.current, () => resolveFallbackRef.current());
    };
  }, []);

  const clearFieldError = (field: keyof FieldErrors) => {
    setErrors((current) => {
      if (!current[field]) {
        return current;
      }
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const performUpload = async (file: File) => {
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError('Tệp tải lên vượt quá dung lượng cho phép (tối đa 5 MB)');
      setFailedUploadFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }
    if (file.type && !ALLOWED_MIME_TYPES.has(file.type)) {
      setUploadError('Chỉ chấp nhận PDF, JPG hoặc PNG tối đa 5 MB.');
      setFailedUploadFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    const seq = ++uploadSeqRef.current;
    setUploading(true);
    setUploadingFileName(file.name);
    setUploadError(null);
    setFailedUploadFile(null);

    try {
      const uploaded = await onUpload(file);
      if (seq !== uploadSeqRef.current) {
        return;
      }
      setForm((current) => ({
        ...current,
        fileUrl: uploaded.url,
        fileType: uploaded.fileType,
      }));
      setFailedUploadFile(null);
      setUploadError(null);
    } catch (err: unknown) {
      if (seq !== uploadSeqRef.current) {
        return;
      }
      const mapped =
        err instanceof ApiError && err.status === 400
          ? 'Không thể tải tệp lên. Chỉ chấp nhận PDF, JPG hoặc PNG tối đa 5 MB.'
          : mapProfileError(err) ||
            'Không thể tải tệp lên. Chỉ chấp nhận PDF, JPG hoặc PNG tối đa 5 MB.';
      setUploadError(mapped);
      setFailedUploadFile(file);
    } finally {
      if (seq === uploadSeqRef.current) {
        setUploading(false);
        setUploadingFileName(null);
      }
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    void performUpload(file);
  };

  const handleClose = () => {
    if (busy || uploading) {
      return;
    }
    uploadSeqRef.current += 1;
    onClose();
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const next: FieldErrors = {};
    if (!form.name.trim()) {
      next.name = 'Tên chứng chỉ không được để trống';
    }
    if (form.issuedAt && form.expiresAt && form.expiresAt < form.issuedAt) {
      next.expiresAt = 'Ngày hết hạn phải sau hoặc bằng ngày cấp';
    }
    setErrors(next);

    if (next.name) {
      nameRef.current?.focus();
      return;
    }
    if (next.expiresAt) {
      expiresRef.current?.focus();
      return;
    }

    const ok = await onSubmit({
      name: form.name.trim(),
      issuer: form.issuer.trim() || null,
      issuedAt: form.issuedAt || null,
      expiresAt: form.expiresAt || null,
      fileUrl: form.fileUrl || null,
      fileType: form.fileType || null,
    });
    if (ok) {
      onClose();
    }
  };

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className="rj-dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy && !uploading) {
          handleClose();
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
        <header className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <h3 id={titleId} className="rj-dialog-title">
              {mode === 'new' ? 'Thêm chứng chỉ' : 'Sửa chứng chỉ'}
            </h3>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-dialog-close"
            onClick={handleClose}
            disabled={busy || uploading}
            aria-label="Đóng hộp thoại chứng chỉ"
          >
            <Icon name="x" size={18} />
          </button>
        </header>

        <form className="hs-form-grid" onSubmit={(e) => void handleSubmit(e)} noValidate>
          <div className="rj-form-group hs-field-wide">
            <label htmlFor="hs02-cert-name" className="rj-label">
              Tên chứng chỉ
            </label>
            <input
              ref={nameRef}
              id="hs02-cert-name"
              className="rj-input"
              value={form.name}
              onChange={(event) => {
                setForm({ ...form, name: event.target.value });
                if (errors.name) {
                  clearFieldError('name');
                }
              }}
              aria-invalid={errors.name ? 'true' : undefined}
              aria-describedby={errors.name ? 'hs02-cert-name-error' : undefined}
            />
            {errors.name ? (
              <p id="hs02-cert-name-error" className="rj-field-error">
                {errors.name}
              </p>
            ) : null}
          </div>

          <div className="rj-form-group">
            <label htmlFor="hs02-cert-issuer" className="rj-label">
              Đơn vị cấp
            </label>
            <input
              id="hs02-cert-issuer"
              className="rj-input"
              value={form.issuer}
              onChange={(event) => setForm({ ...form, issuer: event.target.value })}
            />
          </div>

          <div className="rj-form-group">
            <label htmlFor="hs02-cert-issued" className="rj-label">
              Ngày cấp
            </label>
            <input
              id="hs02-cert-issued"
              className="rj-input"
              type="date"
              value={form.issuedAt}
              onChange={(event) => {
                setForm({ ...form, issuedAt: event.target.value });
                if (errors.expiresAt) {
                  clearFieldError('expiresAt');
                }
              }}
            />
          </div>

          <div className="rj-form-group">
            <label htmlFor="hs02-cert-expires" className="rj-label">
              Ngày hết hạn
            </label>
            <input
              ref={expiresRef}
              id="hs02-cert-expires"
              className="rj-input"
              type="date"
              value={form.expiresAt}
              onChange={(event) => {
                setForm({ ...form, expiresAt: event.target.value });
                if (errors.expiresAt) {
                  clearFieldError('expiresAt');
                }
              }}
              aria-invalid={errors.expiresAt ? 'true' : undefined}
              aria-describedby={errors.expiresAt ? 'hs02-cert-expires-error' : undefined}
            />
            {errors.expiresAt ? (
              <p id="hs02-cert-expires-error" className="rj-field-error">
                {errors.expiresAt}
              </p>
            ) : null}
          </div>

          <div className="rj-form-group hs-field-wide">
            <label htmlFor="hs02-cert-file" className="rj-label">
              Tệp đính kèm (PDF, JPG, PNG tối đa 5 MB)
            </label>
            <input
              id="hs02-cert-file"
              ref={fileInputRef}
              className="rj-input"
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              onChange={handleFileChange}
              disabled={uploading}
              aria-invalid={uploadError ? 'true' : undefined}
              aria-describedby={uploadError ? 'hs02-cert-file-error' : undefined}
            />

            {uploading ? (
              <div className="rj-stack-xs" role="status" aria-live="polite">
                <p className="rj-form-hint">
                  Đang tải tệp lên{uploadingFileName ? `: ${uploadingFileName}` : '...'}
                </p>
                <div
                  className="rj-progress-track hs-upload-progress is-indeterminate"
                  role="progressbar"
                  aria-label="Đang tải tệp chứng chỉ"
                >
                  <div className="rj-progress-fill hs-upload-progress-fill" />
                </div>
              </div>
            ) : null}

            {uploadError ? (
              <div className="rj-stack-xs">
                <p id="hs02-cert-file-error" className="rj-field-error" role="alert">
                  {uploadError}
                </p>
                {failedUploadFile ? (
                  <div>
                    <button
                      type="button"
                      className="rj-btn rj-btn-secondary rj-btn-sm"
                      onClick={() => void performUpload(failedUploadFile)}
                      disabled={uploading || busy}
                    >
                      <Icon name="refresh" size={14} aria-hidden />
                      Thử tải lại
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            {form.fileUrl ? <p className="rj-form-hint">Đã đính kèm: {form.fileType}</p> : null}
          </div>

          {serverError ? (
            <p className="rj-alert rj-alert-danger hs-field-wide" role="alert">
              {serverError}
            </p>
          ) : null}

          <div className="rj-dialog-actions hs-field-wide">
            <button
              type="button"
              className="rj-btn rj-btn-secondary"
              onClick={handleClose}
              disabled={busy || uploading}
            >
              Huỷ
            </button>
            <button type="submit" className="rj-btn rj-btn-primary" disabled={busy || uploading}>
              Lưu
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};

interface CertificateDeleteDialogProps {
  readonly item: Certificate;
  readonly busy: boolean;
  readonly serverError: string | null;
  readonly onClose: () => void;
  readonly onConfirm: (id: number) => Promise<boolean>;
  readonly resolveFallbackFocus: () => HTMLElement | null;
}

const CertificateDeleteDialog: React.FC<CertificateDeleteDialogProps> = ({
  item,
  busy,
  serverError,
  onClose,
  onConfirm,
  resolveFallbackFocus,
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const busyRef = useRef(busy);
  const onCloseRef = useRef(onClose);
  const resolveFallbackRef = useRef(resolveFallbackFocus);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    resolveFallbackRef.current = resolveFallbackFocus;
  }, [resolveFallbackFocus]);

  useScrollLock(true);

  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    cancelBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (!busyRef.current) {
          onCloseRef.current();
        }
        return;
      }
      handleDialogTabTrap(event, dialogRef.current);
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      restoreDialogFocus(previousFocusRef.current, () => resolveFallbackRef.current());
    };
  }, []);

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className="rj-dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="rj-dialog rj-unsaved-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <header className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <h3 id={titleId} className="rj-dialog-title">
              Xác nhận xoá chứng chỉ
            </h3>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-dialog-close"
            onClick={onClose}
            disabled={busy}
            aria-label="Đóng xác nhận xoá chứng chỉ"
          >
            <Icon name="x" size={18} />
          </button>
        </header>

        <div className="rj-dialog-body">
          <p>
            Bạn có chắc chắn muốn xoá chứng chỉ <strong>{item.name}</strong>?
          </p>
          {serverError ? (
            <p className="rj-alert rj-alert-danger" role="alert">
              {serverError}
            </p>
          ) : null}
        </div>

        <div className="rj-dialog-actions">
          <button
            ref={cancelBtnRef}
            type="button"
            className="rj-btn rj-btn-secondary"
            onClick={onClose}
            disabled={busy}
          >
            Huỷ
          </button>
          <button
            type="button"
            className="rj-btn rj-btn-destructive"
            disabled={busy}
            onClick={() => {
              void onConfirm(item.id).then((ok) => {
                if (ok) {
                  onClose();
                }
              });
            }}
          >
            Xác nhận xoá
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

/** HS-02 "Chứng chỉ" block with portaled modal dialogs and upload progress/retry. */
export const CertificateSection: React.FC<CertificateSectionProps> = ({
  items,
  busy,
  error,
  onCreate,
  onUpdate,
  onDelete,
  onUpload,
  onClearError,
}) => {
  const [modalMode, setModalMode] = useState<'new' | Certificate | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<{
    readonly item: Certificate;
    readonly index: number;
  } | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<number | null>(null);

  const addBtnRef = useRef<HTMLButtonElement>(null);
  const editBtnRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const deleteBtnRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const itemsRef = useRef(items);

  // Sync itemsRef during layout phase so dialog unmount cleanup reads post-commit rows.
  useLayoutEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const openModal = (nextMode: 'new' | Certificate) => {
    onClearError?.();
    setModalMode(nextMode);
  };

  const closeModal = () => {
    onClearError?.();
    setModalMode(null);
  };

  const openDeleteModal = (item: Certificate, index: number) => {
    onClearError?.();
    setDeletingTarget({ item, index });
  };

  const closeDeleteModal = () => {
    onClearError?.();
    setDeletingTarget(null);
  };

  // The files endpoint requires the in-memory Bearer token, so a plain <a href> would 401.
  // Fetch the bytes through httpClient and open a short-lived object URL instead.
  const openAttachment = async (item: Certificate) => {
    if (!item.fileUrl || openingId !== null) {
      return;
    }
    setOpeningId(item.id);
    setAttachmentError(null);
    try {
      const { blob } = await requestBlob(item.fileUrl, { method: 'GET' });
      const objectUrl = URL.createObjectURL(blob);
      const opened = window.open(objectUrl, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      if (!opened) {
        setAttachmentError('Trình duyệt đã chặn thẻ mới. Vui lòng cho phép cửa sổ bật lên.');
      }
    } catch {
      setAttachmentError('Không thể mở tệp đính kèm. Vui lòng thử lại sau.');
    } finally {
      setOpeningId(null);
    }
  };

  const handleSave = async (payload: CertificatePayload): Promise<boolean> => {
    if (modalMode === 'new') {
      const result = await onCreate(payload);
      return result !== false;
    }
    if (modalMode) {
      const result = await onUpdate(modalMode.id, payload);
      return result !== false;
    }
    return false;
  };

  const handleConfirmDelete = async (id: number): Promise<boolean> => {
    const result = await onDelete(id);
    return result !== false;
  };

  const resolveFormFallback = (): HTMLElement | null => {
    if (modalMode && modalMode !== 'new') {
      return editBtnRefs.current[modalMode.id] ?? addBtnRef.current;
    }
    return addBtnRef.current;
  };

  const resolveDeleteFallback = (deletedIndex: number): HTMLElement | null => {
    const latest = itemsRef.current;
    const nextItem = latest[deletedIndex];
    if (nextItem) {
      return (
        deleteBtnRefs.current[nextItem.id] ?? editBtnRefs.current[nextItem.id] ?? addBtnRef.current
      );
    }
    if (latest.length > 0) {
      const prevItem = latest[Math.min(deletedIndex - 1, latest.length - 1)];
      if (prevItem) {
        return (
          editBtnRefs.current[prevItem.id] ??
          deleteBtnRefs.current[prevItem.id] ??
          addBtnRef.current
        );
      }
    }
    return addBtnRef.current;
  };

  return (
    <section className="rj-surface-card rj-stack-md" aria-labelledby="hs02-certificate-heading">
      <SectionTitle
        id="hs02-certificate-heading"
        title="Chứng chỉ"
        count={items.length}
        actions={
          <button
            ref={addBtnRef}
            type="button"
            className="rj-btn rj-btn-secondary rj-btn-sm"
            onClick={() => openModal('new')}
            disabled={busy}
          >
            <Icon name="pencil" size={16} aria-hidden />
            Thêm chứng chỉ
          </button>
        }
      />

      {items.length === 0 ? (
        <EmptyState compact headingLevel={3} title="Chưa có chứng chỉ nào." />
      ) : (
        <ul className="rj-list-reset rj-stack-sm">
          {items.map((item, index) => (
            <li key={item.id} className="rj-surface-card--inset rj-row-between rj-items-start">
              <div className="rj-stack-xs rj-flex-1 rj-min-w-0">
                <strong>{item.name}</strong>
                <p className="rj-form-hint rj-tabular-nums">
                  {[
                    item.issuer,
                    item.issuedAt ? formatDisplayDate(item.issuedAt) : null,
                    item.expiresAt ? `Hết hạn: ${formatDisplayDate(item.expiresAt)}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Chưa cập nhật'}
                </p>
                {item.fileUrl ? (
                  <div>
                    <button
                      type="button"
                      className="rj-link hs-file-link"
                      onClick={() => void openAttachment(item)}
                      disabled={openingId !== null}
                      aria-busy={openingId === item.id}
                    >
                      <Icon name="file-text" size={16} aria-hidden />
                      {openingId === item.id ? 'Đang mở tệp...' : 'Xem tệp đính kèm'}
                      {item.fileType ? ` (${item.fileType})` : ''}
                    </button>
                  </div>
                ) : null}
              </div>
              <div className="rj-row">
                <button
                  ref={(el) => {
                    editBtnRefs.current[item.id] = el;
                  }}
                  type="button"
                  className="rj-btn rj-btn-ghost rj-btn-sm"
                  onClick={() => openModal(item)}
                  disabled={busy}
                  aria-label={`Sửa chứng chỉ ${item.name}`}
                >
                  Sửa
                </button>
                <button
                  ref={(el) => {
                    deleteBtnRefs.current[item.id] = el;
                  }}
                  type="button"
                  className="rj-btn rj-btn-destructive rj-btn-sm"
                  onClick={() => openDeleteModal(item, index)}
                  disabled={busy}
                  aria-label={`Xoá chứng chỉ ${item.name}`}
                >
                  Xoá
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {attachmentError ? (
        <p className="rj-alert rj-alert-danger" role="alert">
          {attachmentError}
        </p>
      ) : null}

      {error && modalMode === null && deletingTarget === null ? (
        <p className="rj-alert rj-alert-danger" role="alert">
          {error}
        </p>
      ) : null}

      {modalMode !== null ? (
        <CertificateFormDialog
          key={modalMode === 'new' ? 'new' : `edit-${modalMode.id}`}
          mode={modalMode}
          busy={busy}
          serverError={error}
          onClose={closeModal}
          onUpload={onUpload}
          onSubmit={handleSave}
          resolveFallbackFocus={resolveFormFallback}
        />
      ) : null}

      {deletingTarget !== null ? (
        <CertificateDeleteDialog
          key={`delete-${deletingTarget.item.id}`}
          item={deletingTarget.item}
          busy={busy}
          serverError={error}
          onClose={closeDeleteModal}
          onConfirm={handleConfirmDelete}
          resolveFallbackFocus={() => resolveDeleteFallback(deletingTarget.index)}
        />
      ) : null}
    </section>
  );
};
