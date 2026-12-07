import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../../../shared/components/Icon';
import type { PortfolioProject } from '../../api/portfolioTypes';
import { AuthenticatedImage } from './AuthenticatedImage';

export interface PortfolioImagesProps {
  readonly project: PortfolioProject;
  readonly busy: boolean;
  readonly onUpload: (project: PortfolioProject, file: File) => Promise<boolean>;
  readonly onDeleteImage: (project: PortfolioProject, mediaId: number) => Promise<boolean>;
  readonly onReorderImages: (project: PortfolioProject, ids: readonly number[]) => void;
}

interface PendingImage {
  readonly file: File;
  readonly url: string;
}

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
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const images = project.media.filter((item) => item.type === 'IMAGE');
  const previewUrl = pending?.url;

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  const selectImage = (file: File) => {
    setError(null);
    setPending(null);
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

  const moveImage = (from: number, to: number) => {
    const order = [...images];
    const [moved] = order.splice(from, 1);
    order.splice(to, 0, moved);
    onReorderImages(
      project,
      order.map((image) => image.id),
    );
  };

  return (
    <section className="hs03-images" aria-label={`Ảnh dự án ${project.name}`}>
      <button
        type="button"
        className="rj-btn rj-btn-ghost"
        onClick={() => inputRef.current?.click()}
        disabled={busy || images.length >= 6}
        title={images.length >= 6 ? 'Đã đủ 6 ảnh' : undefined}
      >
        <Icon name="upload" size={16} aria-hidden />
        Thêm ảnh ({images.length}/6)
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png"
        className="hs03-file-input"
        disabled={busy || images.length >= 6}
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) selectImage(file);
          event.target.value = '';
        }}
      />
      {error ? (
        <p className="hs03-error" role="alert">
          {error}
        </p>
      ) : null}
      {pending ? (
        <div className="hs03-image-preview" aria-busy={busy}>
          <img src={pending.url} alt={`Xem trước ảnh ${pending.file.name}`} />
          <p className="hs03-image-name">{pending.file.name}</p>
          <p className="hs03-hint">Ảnh chưa được tải lên. Kiểm tra ảnh trước khi xác nhận.</p>
          <div className="hs03-actions">
            <button
              type="button"
              className="rj-btn rj-btn-primary"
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
              className="rj-btn rj-btn-ghost"
              disabled={busy}
              onClick={() => setPending(null)}
            >
              Huỷ ảnh
            </button>
          </div>
        </div>
      ) : null}
      {images.length > 0 ? (
        <ol className="hs03-image-list">
          {images.map((image, index) => (
            <li className="hs03-image-row" key={image.id}>
              <div className="hs03-image-thumbnail">
                <AuthenticatedImage src={image.url} alt={`Ảnh ${index + 1} của ${project.name}`} />
              </div>
              <div className="hs03-image-controls">
                <span className="hs03-hint">{index === 0 ? 'Ảnh bìa' : `Ảnh ${index + 1}`}</span>
                <div className="hs03-actions">
                  {index > 0 ? (
                    <button
                      type="button"
                      className="rj-btn rj-btn-ghost"
                      disabled={busy}
                      aria-label={`Đặt ảnh ${index + 1} làm ảnh bìa`}
                      onClick={() => moveImage(index, 0)}
                    >
                      Đặt làm ảnh bìa
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="rj-btn rj-btn-ghost"
                    disabled={busy || index === 0}
                    aria-label={`Đưa ảnh ${index + 1} lên trước`}
                    onClick={() => moveImage(index, index - 1)}
                  >
                    Lên
                  </button>
                  <button
                    type="button"
                    className="rj-btn rj-btn-ghost"
                    disabled={busy || index === images.length - 1}
                    aria-label={`Đưa ảnh ${index + 1} xuống sau`}
                    onClick={() => moveImage(index, index + 1)}
                  >
                    Xuống
                  </button>
                  <button
                    type="button"
                    className="rj-btn rj-btn-ghost"
                    disabled={busy}
                    aria-label={`Xoá ảnh ${index + 1}`}
                    onClick={() => setDeletingId(image.id)}
                  >
                    Xoá ảnh
                  </button>
                </div>
                {deletingId === image.id ? (
                  <div
                    className="hs03-actions"
                    role="group"
                    aria-label={`Xác nhận xoá ảnh ${index + 1}`}
                  >
                    <span className="hs03-hint">Xoá ảnh này khỏi dự án?</span>
                    <button
                      type="button"
                      className="rj-btn rj-btn-secondary"
                      disabled={busy}
                      aria-label={`Xác nhận xoá ảnh ${index + 1}`}
                      onClick={() => {
                        void onDeleteImage(project, image.id).then((deleted) => {
                          if (deleted) setDeletingId(null);
                        });
                      }}
                    >
                      Xác nhận xoá
                    </button>
                    <button
                      type="button"
                      className="rj-btn rj-btn-ghost"
                      disabled={busy}
                      onClick={() => setDeletingId(null)}
                    >
                      Giữ ảnh
                    </button>
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
};
