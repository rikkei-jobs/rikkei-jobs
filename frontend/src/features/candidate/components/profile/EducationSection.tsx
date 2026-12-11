import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EmptyState } from '../../../../shared/components/EmptyState';
import { Icon } from '../../../../shared/components/Icon';
import { SectionTitle } from '../../../../shared/components/SectionTitle';
import { useScrollLock } from '../../../../shared/hooks/useScrollLock';
import { formatDisplayDateRange } from '../../../../shared/utils/dateFormat';
import { handleDialogTabTrap, restoreDialogFocus } from '../../../../shared/utils/dialogFocusUtils';
import type { Education, EducationPayload } from '../../api/profileTypes';

export interface EducationSectionProps {
  readonly items: readonly Education[];
  readonly busy: boolean;
  readonly error: string | null;
  readonly onCreate: (payload: EducationPayload) => Promise<boolean> | void;
  readonly onUpdate: (id: number, payload: EducationPayload) => Promise<boolean> | void;
  readonly onDelete: (id: number) => Promise<boolean> | void;
  readonly onClearError?: () => void;
}

interface FormState {
  school: string;
  major: string;
  fromDate: string;
  toDate: string;
  gpa: string;
  note: string;
}

type FieldErrors = Partial<Record<'school' | 'toDate' | 'gpa', string>>;

const EMPTY_FORM: FormState = {
  school: '',
  major: '',
  fromDate: '',
  toDate: '',
  gpa: '',
  note: '',
};

const toFormState = (item?: Education | null): FormState =>
  item
    ? {
        school: item.school,
        major: item.major ?? '',
        fromDate: item.fromDate ?? '',
        toDate: item.toDate ?? '',
        gpa: item.gpa === null ? '' : String(item.gpa),
        note: item.note ?? '',
      }
    : EMPTY_FORM;

const toPayload = (form: FormState): EducationPayload => ({
  school: form.school.trim(),
  major: form.major.trim() || null,
  fromDate: form.fromDate || null,
  toDate: form.toDate || null,
  gpa: form.gpa.trim() ? Number(form.gpa.trim()) : null,
  note: form.note.trim() || null,
});

interface EducationFormDialogProps {
  readonly mode: 'new' | Education;
  readonly busy: boolean;
  readonly serverError: string | null;
  readonly onClose: () => void;
  readonly onSubmit: (payload: EducationPayload) => Promise<boolean>;
  readonly resolveFallbackFocus: () => HTMLElement | null;
}

const EducationFormDialog: React.FC<EducationFormDialogProps> = ({
  mode,
  busy,
  serverError,
  onClose,
  onSubmit,
  resolveFallbackFocus,
}) => {
  const titleId = useId();
  const [form, setForm] = useState<FormState>(() => toFormState(mode === 'new' ? null : mode));
  const [errors, setErrors] = useState<FieldErrors>({});

  const dialogRef = useRef<HTMLDivElement>(null);
  const schoolRef = useRef<HTMLInputElement>(null);
  const gpaRef = useRef<HTMLInputElement>(null);
  const toDateRef = useRef<HTMLInputElement>(null);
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
    // Focus dialog container synchronously so focus leaves the trigger immediately without
    // landing inside <input> before the trigger Enter keyup/implicit submit settles.
    dialogRef.current?.focus();
    const focusTimer = window.setTimeout(() => {
      schoolRef.current?.focus();
    }, 0);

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
      window.clearTimeout(focusTimer);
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

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const next: FieldErrors = {};
    if (!form.school.trim()) {
      next.school = 'Tên trường không được để trống';
    }
    const gpaTrimmed = form.gpa.trim();
    if (gpaTrimmed) {
      const gpa = Number(gpaTrimmed);
      if (!/^-?\d+(\.\d+)?$/.test(gpaTrimmed) || !Number.isFinite(gpa) || gpa < 0 || gpa > 10) {
        next.gpa = 'Điểm trung bình phải nằm trong khoảng 0 đến 10';
      }
    }
    if (form.fromDate && form.toDate && form.toDate < form.fromDate) {
      next.toDate = 'Ngày kết thúc phải sau hoặc bằng ngày bắt đầu';
    }
    setErrors(next);

    if (next.school) {
      schoolRef.current?.focus();
      return;
    }
    if (next.gpa) {
      gpaRef.current?.focus();
      return;
    }
    if (next.toDate) {
      toDateRef.current?.focus();
      return;
    }

    const ok = await onSubmit(toPayload(form));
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
        if (event.target === event.currentTarget && !busy) {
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
        <header className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <h3 id={titleId} className="rj-dialog-title">
              {mode === 'new' ? 'Thêm học vấn' : 'Sửa học vấn'}
            </h3>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-dialog-close"
            onClick={onClose}
            disabled={busy}
            aria-label="Đóng hộp thoại học vấn"
          >
            <Icon name="x" size={18} />
          </button>
        </header>

        <form className="hs-form-grid" onSubmit={(e) => void handleSubmit(e)} noValidate>
          <div className="rj-form-group hs-field-wide">
            <label htmlFor="hs02-edu-school" className="rj-label">
              Trường
            </label>
            <input
              ref={schoolRef}
              id="hs02-edu-school"
              className="rj-input"
              value={form.school}
              onChange={(event) => {
                setForm({ ...form, school: event.target.value });
                if (errors.school) {
                  clearFieldError('school');
                }
              }}
              aria-invalid={errors.school ? 'true' : undefined}
              aria-describedby={errors.school ? 'hs02-edu-school-error' : undefined}
            />
            {errors.school ? (
              <p id="hs02-edu-school-error" className="rj-field-error">
                {errors.school}
              </p>
            ) : null}
          </div>

          <div className="rj-form-group">
            <label htmlFor="hs02-edu-major" className="rj-label">
              Chuyên ngành
            </label>
            <input
              id="hs02-edu-major"
              className="rj-input"
              value={form.major}
              onChange={(event) => setForm({ ...form, major: event.target.value })}
            />
          </div>

          <div className="rj-form-group">
            <label htmlFor="hs02-edu-gpa" className="rj-label">
              GPA (0-10)
            </label>
            <input
              ref={gpaRef}
              id="hs02-edu-gpa"
              className="rj-input"
              inputMode="decimal"
              value={form.gpa}
              onChange={(event) => {
                setForm({ ...form, gpa: event.target.value });
                if (errors.gpa) {
                  clearFieldError('gpa');
                }
              }}
              aria-invalid={errors.gpa ? 'true' : undefined}
              aria-describedby={errors.gpa ? 'hs02-edu-gpa-error' : undefined}
            />
            {errors.gpa ? (
              <p id="hs02-edu-gpa-error" className="rj-field-error">
                {errors.gpa}
              </p>
            ) : null}
          </div>

          <div className="rj-form-group">
            <label htmlFor="hs02-edu-from" className="rj-label">
              Từ ngày
            </label>
            <input
              id="hs02-edu-from"
              className="rj-input"
              type="date"
              value={form.fromDate}
              onChange={(event) => {
                setForm({ ...form, fromDate: event.target.value });
                if (errors.toDate) {
                  clearFieldError('toDate');
                }
              }}
            />
          </div>

          <div className="rj-form-group">
            <label htmlFor="hs02-edu-to" className="rj-label">
              Đến ngày
            </label>
            <input
              ref={toDateRef}
              id="hs02-edu-to"
              className="rj-input"
              type="date"
              value={form.toDate}
              onChange={(event) => {
                setForm({ ...form, toDate: event.target.value });
                if (errors.toDate) {
                  clearFieldError('toDate');
                }
              }}
              aria-invalid={errors.toDate ? 'true' : undefined}
              aria-describedby={errors.toDate ? 'hs02-edu-to-error' : undefined}
            />
            {errors.toDate ? (
              <p id="hs02-edu-to-error" className="rj-field-error">
                {errors.toDate}
              </p>
            ) : null}
          </div>

          <div className="rj-form-group hs-field-wide">
            <label htmlFor="hs02-edu-note" className="rj-label">
              Ghi chú
            </label>
            <input
              id="hs02-edu-note"
              className="rj-input"
              value={form.note}
              onChange={(event) => setForm({ ...form, note: event.target.value })}
            />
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
              onClick={onClose}
              disabled={busy}
            >
              Huỷ
            </button>
            <button type="submit" className="rj-btn rj-btn-primary" disabled={busy}>
              Lưu
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};

interface EducationDeleteDialogProps {
  readonly item: Education;
  readonly busy: boolean;
  readonly serverError: string | null;
  readonly onClose: () => void;
  readonly onConfirm: (id: number) => Promise<boolean>;
  readonly resolveFallbackFocus: () => HTMLElement | null;
}

const EducationDeleteDialog: React.FC<EducationDeleteDialogProps> = ({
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
              Xác nhận xoá học vấn
            </h3>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-dialog-close"
            onClick={onClose}
            disabled={busy}
            aria-label="Đóng xác nhận xoá học vấn"
          >
            <Icon name="x" size={18} />
          </button>
        </header>

        <div className="rj-dialog-body">
          <p>
            Bạn có chắc chắn muốn xoá thông tin học vấn tại <strong>{item.school}</strong>?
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

/** HS-02 "Học vấn" block with portaled modal dialogs for add, edit, and delete confirmation. */
export const EducationSection: React.FC<EducationSectionProps> = ({
  items,
  busy,
  error,
  onCreate,
  onUpdate,
  onDelete,
  onClearError,
}) => {
  const [modalMode, setModalMode] = useState<'new' | Education | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<{
    readonly item: Education;
    readonly index: number;
  } | null>(null);

  const addBtnRef = useRef<HTMLButtonElement>(null);
  const editBtnRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const deleteBtnRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const itemsRef = useRef(items);

  // Sync itemsRef during layout phase so dialog unmount cleanup reads post-commit rows.
  useLayoutEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const openModal = (nextMode: 'new' | Education) => {
    onClearError?.();
    setModalMode(nextMode);
  };

  const closeModal = () => {
    onClearError?.();
    setModalMode(null);
  };

  const openDeleteModal = (item: Education, index: number) => {
    onClearError?.();
    setDeletingTarget({ item, index });
  };

  const closeDeleteModal = () => {
    onClearError?.();
    setDeletingTarget(null);
  };

  const handleSave = async (payload: EducationPayload): Promise<boolean> => {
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
    <section className="rj-surface-card rj-stack-md" aria-labelledby="hs02-education-heading">
      <SectionTitle
        id="hs02-education-heading"
        title="Học vấn"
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
            Thêm học vấn
          </button>
        }
      />

      {items.length === 0 ? (
        <EmptyState compact headingLevel={3} title="Chưa có thông tin học vấn." />
      ) : (
        <ul className="rj-list-reset rj-stack-sm">
          {items.map((item, index) => (
            <li key={item.id} className="rj-surface-card--inset rj-row-between rj-items-start">
              <div className="rj-stack-xs rj-flex-1 rj-min-w-0">
                <strong>{item.school}</strong>
                <p className="rj-form-hint rj-tabular-nums">
                  {[
                    item.major,
                    formatDisplayDateRange(item.fromDate, item.toDate, 'Hiện tại'),
                    item.gpa !== null ? `GPA ${item.gpa}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Chưa cập nhật'}
                </p>
                {item.note ? <p className="rj-section-title-subtitle">{item.note}</p> : null}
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
                  aria-label={`Sửa học vấn ${item.school}`}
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
                  aria-label={`Xoá học vấn ${item.school}`}
                >
                  Xoá
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {error && modalMode === null && deletingTarget === null ? (
        <p className="rj-alert rj-alert-danger" role="alert">
          {error}
        </p>
      ) : null}

      {modalMode !== null ? (
        <EducationFormDialog
          key={modalMode === 'new' ? 'new' : `edit-${modalMode.id}`}
          mode={modalMode}
          busy={busy}
          serverError={error}
          onClose={closeModal}
          onSubmit={handleSave}
          resolveFallbackFocus={resolveFormFallback}
        />
      ) : null}

      {deletingTarget !== null ? (
        <EducationDeleteDialog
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
