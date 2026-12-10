import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../../../../shared/components/Icon';
import { useScrollLock } from '../../../../shared/hooks/useScrollLock';
import { handleDialogTabTrap, restoreDialogFocus } from '../../../../shared/utils/dialogFocusUtils';
import type { PortfolioProject } from '../../api/portfolioTypes';
import { AuthenticatedImage } from './AuthenticatedImage';

export interface PortfolioImagesProps {
  readonly project: PortfolioProject;
  readonly busy: boolean;
  readonly onUpload: (project: PortfolioProject, file: File) => Promise<boolean>;
  readonly onDeleteImage: (project: PortfolioProject, mediaId: number) => Promise<boolean>;
  readonly onReorderImages: (project: PortfolioProject, ids: readonly number[]) => Promise<boolean>;
}

interface PendingImage {
  readonly file: File;
  readonly url: string;
}

interface ImageDeleteTarget {
  readonly id: number;
  readonly index: number;
}

interface ImageDeleteDialogProps {
  readonly projectName: string;
  readonly imageIndex: number;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
  readonly resolveFallbackFocus: () => HTMLElement | null;
}

const ImageDeleteDialog: React.FC<ImageDeleteDialogProps> = ({
  projectName,
  imageIndex,
  busy,
  onClose,
  onConfirm,
  resolveFallbackFocus,
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const busyRef = useRef(busy);
  const onCloseRef = useRef(onClose);
  const resolveFallbackRef = useRef(resolveFallbackFocus);

  useEffect(() => {
    busyRef.current = busy;
    onCloseRef.current = onClose;
    resolveFallbackRef.current = resolveFallbackFocus;
  }, [busy, onClose, resolveFallbackFocus]);

  useScrollLock(true);

  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    cancelBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        if (!busyRef.current) {
          event.preventDefault();
          onCloseRef.current();
        }
        return;
      }
      handleDialogTabTrap(event, dialogRef.current);
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      restoreDialogFocus(previousFocusRef.current, resolveFallbackRef.current);
    };
  }, []);

  const dialog = (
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
        <div className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <h2 id={titleId} className="rj-dialog-title">
              Xác nhận xoá ảnh
            </h2>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-dialog-close"
            onClick={onClose}
            disabled={busy}
            aria-label="Đóng hộp thoại xác nhận xoá ảnh"
          >
            <Icon name="x" size={18} />
          </button>
        </div>
        <div className="rj-dialog-body">
          <p className="rj-cmd-sub">
            Bạn có chắc muốn xoá{' '}
            <strong>{imageIndex === 0 ? 'ảnh bìa' : `ảnh ${imageIndex + 1}`}</strong> khỏi dự án{' '}
            <strong>{projectName}</strong>? Thao tác này không thể hoàn tác.
          </p>
          <div className="rj-dialog-actions">
            <button
              ref={cancelBtnRef}
              type="button"
              className="rj-btn rj-btn-secondary"
              disabled={busy}
              onClick={onClose}
            >
              Giữ ảnh
            </button>
            <button
              type="button"
              className="rj-btn rj-btn-destructive"
              disabled={busy}
              aria-label={`Xác nhận xoá ảnh ${imageIndex + 1}`}
              onClick={onConfirm}
            >
              {busy ? 'Đang xoá...' : 'Xác nhận xoá'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return dialog;
  }
  return createPortal(dialog, document.body);
};

/** Keeps selected bytes local until the candidate explicitly confirms the upload. */
export const PortfolioImages = ({
  project,
  busy,
  onUpload,
  onDeleteImage,
  onReorderImages,
}: PortfolioImagesProps) => {
  const [pending, setPending] = useState<PendingImage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deletingTarget, setDeletingTarget] = useState<ImageDeleteTarget | null>(null);
  const [moveFocusSeq, setMoveFocusSeq] = useState(0);
  const isMountedRef = useRef(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const addImageBtnRef = useRef<HTMLButtonElement | null>(null);
  const coverRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const upRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const downRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const deleteRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const pendingImageFocusRef = useRef<{
    imageId: number;
    action: 'up' | 'down' | 'cover';
  } | null>(null);
  const pendingImageDeleteRef = useRef<{ deletedId: number; index: number } | null>(null);
  const errorId = useId();
  const images = useMemo(
    () => project.media.filter((item) => item.type === 'IMAGE'),
    [project.media],
  );
  const imagesRef = useRef(images);
  const previewUrl = pending?.url;

  useLayoutEffect(() => {
    imagesRef.current = images;
  }, [images]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  useLayoutEffect(() => {
    if (busy || !pendingImageFocusRef.current) {
      return;
    }
    const { imageId, action } = pendingImageFocusRef.current;
    pendingImageFocusRef.current = null;
    if (document.querySelector('[role="dialog"]')) {
      return;
    }
    const isCardImageControl = (el: Element): boolean =>
      Object.values(coverRefs.current).includes(el as HTMLButtonElement) ||
      Object.values(upRefs.current).includes(el as HTMLButtonElement) ||
      Object.values(downRefs.current).includes(el as HTMLButtonElement) ||
      Object.values(deleteRefs.current).includes(el as HTMLButtonElement);
    const active = document.activeElement;
    const isDisabledEl = (el: Element): boolean =>
      ('disabled' in el && Boolean((el as HTMLButtonElement).disabled)) ||
      el.getAttribute('aria-disabled') === 'true';
    const canRestoreFocus =
      active === null ||
      active === document.body ||
      active === document.documentElement ||
      isCardImageControl(active) ||
      isDisabledEl(active);
    if (!canRestoreFocus) {
      return;
    }
    const newIdx = images.findIndex((img) => img.id === imageId);
    if (newIdx === -1) {
      addImageBtnRef.current?.focus();
      return;
    }

    const focusFirstEnabled = (...candidates: Array<HTMLButtonElement | null | undefined>) => {
      for (const el of candidates) {
        if (el && !el.disabled) {
          el.focus();
          return;
        }
      }
      addImageBtnRef.current?.focus();
    };

    if (action === 'cover') {
      if (newIdx === 0) {
        focusFirstEnabled(downRefs.current[imageId], deleteRefs.current[imageId]);
      } else {
        focusFirstEnabled(
          coverRefs.current[imageId],
          upRefs.current[imageId],
          downRefs.current[imageId],
          deleteRefs.current[imageId],
        );
      }
      return;
    }

    if (action === 'up') {
      focusFirstEnabled(
        upRefs.current[imageId],
        downRefs.current[imageId],
        deleteRefs.current[imageId],
      );
      return;
    }

    focusFirstEnabled(
      downRefs.current[imageId],
      upRefs.current[imageId],
      deleteRefs.current[imageId],
    );
  }, [busy, images, moveFocusSeq]);

  const selectImage = (file: File) => {
    setError(null);
    setPending(null);
    if (images.length >= 6) {
      setError('Mỗi dự án chỉ được tối đa 6 ảnh.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Ảnh vượt quá dung lượng cho phép (tối đa 5 MB).');
      return;
    }
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setError('Chỉ chấp nhận ảnh JPG hoặc PNG.');
      return;
    }
    setPending({ file, url: URL.createObjectURL(file) });
  };

  const moveImage = (from: number, to: number, action: 'up' | 'down' | 'cover') => {
    if (
      busy ||
      !Number.isInteger(from) ||
      !Number.isInteger(to) ||
      from < 0 ||
      from >= images.length ||
      to < 0 ||
      to >= images.length ||
      from === to
    ) {
      return;
    }
    const order = [...images];
    const [moved] = order.splice(from, 1);
    if (!moved) {
      return;
    }
    order.splice(to, 0, moved);
    pendingImageFocusRef.current = { imageId: moved.id, action };
    // Increment moveFocusSeq in finally so focus restoration always runs even when fast rejection batches busy false->false.
    void onReorderImages(
      project,
      order.map((image) => image.id),
    ).finally(() => {
      if (isMountedRef.current) {
        setMoveFocusSeq((n) => n + 1);
      }
    });
  };

  const resolveDeleteFallback = () => {
    const pendingDelete = pendingImageDeleteRef.current;
    pendingImageDeleteRef.current = null;
    const surviving = imagesRef.current;
    if (!pendingDelete || surviving.length === 0) {
      return addImageBtnRef.current;
    }
    const nextImg = surviving[pendingDelete.index];
    if (nextImg) {
      const nextBtn = deleteRefs.current[nextImg.id];
      if (nextBtn && !nextBtn.disabled) {
        return nextBtn;
      }
    }
    const prevImg = pendingDelete.index > 0 ? surviving[pendingDelete.index - 1] : undefined;
    if (prevImg) {
      const prevBtn = deleteRefs.current[prevImg.id];
      if (prevBtn && !prevBtn.disabled) {
        return prevBtn;
      }
    }
    return addImageBtnRef.current;
  };

  return (
    <section className="rj-stack-sm" aria-label={`Ảnh dự án ${project.name}`}>
      <div className="rj-row">
        <button
          ref={addImageBtnRef}
          type="button"
          className="rj-btn rj-btn-secondary rj-btn-sm"
          onClick={() => inputRef.current?.click()}
          disabled={busy || images.length >= 6}
          title={images.length >= 6 ? 'Đã đủ 6 ảnh' : undefined}
          aria-describedby={error ? errorId : undefined}
          aria-invalid={error ? 'true' : undefined}
        >
          <Icon name="upload" size={16} aria-hidden />
          <span>Thêm ảnh ({images.length}/6)</span>
        </button>
      </div>
      <input
        ref={inputRef}
        type="file"
        hidden
        accept="image/jpeg,image/png"
        disabled={busy || images.length >= 6}
        tabIndex={-1}
        aria-hidden
        aria-describedby={error ? errorId : undefined}
        aria-invalid={error ? 'true' : undefined}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) selectImage(file);
          event.target.value = '';
        }}
      />
      {error ? (
        <p id={errorId} className="rj-field-error" role="alert">
          <Icon name="alert-circle" size={14} aria-hidden />
          <span>{error}</span>
        </p>
      ) : null}
      {pending ? (
        <div className="hs-image-preview rj-stack-2" aria-busy={busy}>
          <img src={pending.url} alt={`Xem trước ảnh ${pending.file.name}`} />
          <p className="rj-min-w-0">{pending.file.name}</p>
          <p className="rj-form-hint">Ảnh chưa được tải lên. Kiểm tra ảnh trước khi xác nhận.</p>
          <div className="rj-row">
            <button
              type="button"
              className="rj-btn rj-btn-primary rj-btn-sm"
              disabled={busy || images.length >= 6}
              onClick={() => {
                void onUpload(project, pending.file).then((uploaded) => {
                  if (uploaded) setPending(null);
                });
              }}
            >
              {busy ? 'Đang tải lên...' : 'Tải lên'}
            </button>
            <button
              type="button"
              className="rj-btn rj-btn-ghost rj-btn-sm"
              disabled={busy}
              onClick={() => setPending(null)}
            >
              Huỷ ảnh
            </button>
          </div>
        </div>
      ) : null}
      {images.length > 0 ? (
        <ol className="rj-stack-2 rj-list-reset">
          {images.map((image, index) => (
            <li className="rj-surface-card--inset rj-row-start" key={image.id}>
              <div className="hs-image-thumb">
                <AuthenticatedImage src={image.url} alt={`Ảnh ${index + 1} của ${project.name}`} />
              </div>
              <div className="rj-flex-1 rj-stack-xs rj-min-w-0">
                <span className="rj-form-hint">{index === 0 ? 'Ảnh bìa' : `Ảnh ${index + 1}`}</span>
                <div className="rj-row">
                  {index > 0 ? (
                    <button
                      ref={(el) => {
                        coverRefs.current[image.id] = el;
                      }}
                      type="button"
                      className="rj-btn rj-btn-ghost rj-btn-sm"
                      disabled={busy}
                      aria-label={`Đặt ảnh ${index + 1} làm ảnh bìa`}
                      onClick={() => moveImage(index, 0, 'cover')}
                    >
                      Đặt làm ảnh bìa
                    </button>
                  ) : null}
                  <button
                    ref={(el) => {
                      upRefs.current[image.id] = el;
                    }}
                    type="button"
                    className="rj-btn rj-btn-ghost rj-btn-sm"
                    disabled={busy || index === 0}
                    aria-label={`Đưa ảnh ${index + 1} lên trước`}
                    onClick={() => moveImage(index, index - 1, 'up')}
                  >
                    Lên
                  </button>
                  <button
                    ref={(el) => {
                      downRefs.current[image.id] = el;
                    }}
                    type="button"
                    className="rj-btn rj-btn-ghost rj-btn-sm"
                    disabled={busy || index === images.length - 1}
                    aria-label={`Đưa ảnh ${index + 1} xuống sau`}
                    onClick={() => moveImage(index, index + 1, 'down')}
                  >
                    Xuống
                  </button>
                  <button
                    ref={(el) => {
                      deleteRefs.current[image.id] = el;
                    }}
                    type="button"
                    className="rj-btn rj-btn-destructive rj-btn-sm"
                    disabled={busy}
                    aria-label={`Xoá ảnh ${index + 1}`}
                    onClick={() => {
                      pendingImageDeleteRef.current = null;
                      setDeletingTarget({ id: image.id, index });
                    }}
                  >
                    Xoá ảnh
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      ) : null}
      {deletingTarget !== null ? (
        <ImageDeleteDialog
          key={deletingTarget.id}
          projectName={project.name}
          imageIndex={deletingTarget.index}
          busy={busy}
          onClose={() => {
            if (busy) {
              return;
            }
            pendingImageDeleteRef.current = null;
            setDeletingTarget(null);
          }}
          onConfirm={() => {
            pendingImageDeleteRef.current = {
              deletedId: deletingTarget.id,
              index: deletingTarget.index,
            };
            void onDeleteImage(project, deletingTarget.id).then((deleted) => {
              if (deleted) {
                setDeletingTarget(null);
              } else {
                pendingImageDeleteRef.current = null;
              }
            });
          }}
          resolveFallbackFocus={resolveDeleteFallback}
        />
      ) : null}
    </section>
  );
};
