import React, { useState } from 'react';
import { Icon } from '../../../../shared/components/Icon';
import { formatDisplayDate } from '../../../../shared/utils/dateFormat';
import { HTTP_URL_PATTERN } from '../../api/portfolioApi';
import type { PortfolioProject } from '../../api/portfolioTypes';
import { AuthenticatedImage } from './AuthenticatedImage';
import { PortfolioImages, type PortfolioImagesProps } from './PortfolioImages';

export interface PortfolioCardProps {
  readonly project: PortfolioProject;
  readonly busy: boolean;
  readonly index: number;
  readonly total: number;
  readonly onEdit: (project: PortfolioProject) => void;
  readonly onDelete: (project: PortfolioProject) => void;
  readonly onToggleVisibility: (project: PortfolioProject) => void;
  readonly onUpload: PortfolioImagesProps['onUpload'];
  readonly onDeleteImage: PortfolioImagesProps['onDeleteImage'];
  readonly onReorderImages: PortfolioImagesProps['onReorderImages'];
  readonly onMove: (from: number, to: number, sourceControl?: 'up' | 'down') => void;
  readonly draggable: boolean;
  readonly editButtonRef?: React.Ref<HTMLButtonElement>;
  readonly deleteButtonRef?: React.Ref<HTMLButtonElement>;
  readonly moveUpButtonRef?: React.Ref<HTMLButtonElement>;
  readonly moveDownButtonRef?: React.Ref<HTMLButtonElement>;
}

const splitTags = (techStack: string | null): readonly string[] =>
  techStack
    ? techStack
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean)
    : [];

const safeExternalUrl = (value: string | null): string | null => {
  const trimmed = value?.trim() ?? '';
  return trimmed && HTTP_URL_PATTERN.test(trimmed) ? trimmed : null;
};

/** Portfolio showcase card with cover image, metadata, visibility toggle and reorder controls. */
export const PortfolioCard: React.FC<PortfolioCardProps> = ({
  project,
  busy,
  index,
  total,
  onEdit,
  onDelete,
  onToggleVisibility,
  onUpload,
  onDeleteImage,
  onReorderImages,
  onMove,
  draggable,
  editButtonRef,
  deleteButtonRef,
  moveUpButtonRef,
  moveDownButtonRef,
}) => {
  const [dragging, setDragging] = useState(false);
  const tags = splitTags(project.techStack);
  const cover = project.media.find((item) => item.type === 'IMAGE');
  const repoUrl = safeExternalUrl(project.repoUrl);
  const demoUrl = safeExternalUrl(project.demoUrl);

  return (
    <li
      className={`rj-surface-card rj-surface-card--interactive hs-portfolio-card${
        !cover ? ' hs-portfolio-card--no-cover' : ''
      }${dragging ? ' is-dragging' : ''}`}
      data-testid="portfolio-card"
      draggable={draggable && !busy}
      onDragStart={(event) => {
        // Chrome reports an empty dataTransfer as "0", which would silently move the first
        // project. Always write the source index (Firefox stays a no-op without payload).
        event.dataTransfer.setData('text/plain', String(index));
        event.dataTransfer.effectAllowed = 'move';
        setDragging(true);
      }}
      onDragEnd={() => setDragging(false)}
      onDragOver={(event) => {
        if (draggable && !busy) {
          event.preventDefault();
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!draggable || busy) {
          return;
        }
        const raw = event.dataTransfer.getData('text/plain').trim();
        if (raw === '') {
          return;
        }
        const from = Number(raw);
        if (Number.isInteger(from) && from >= 0 && from < total && from !== index) {
          onMove(from, index);
        }
      }}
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
            <span className="rj-badge rj-badge-neutral rj-mono rj-tabular-nums">#{index + 1}</span>
            <span className="rj-badge rj-badge-neutral">Chưa có ảnh</span>
          </div>
        ) : null}

        <div className="rj-row-between rj-items-start">
          <div className="rj-stack-xs rj-min-w-0">
            <h3 className="rj-section-title-heading">{project.name}</h3>
            {project.role ? <p className="rj-cmd-sub">{project.role}</p> : null}
            {project.startDate || project.endDate ? (
              <p className="rj-form-hint rj-tabular-nums">
                {formatDisplayDate(project.startDate, '—')} –{' '}
                {formatDisplayDate(project.endDate, 'Hiện tại')}
              </p>
            ) : null}
          </div>

          <div className="rj-row">
            {project.verified ? (
              <span className="rj-badge rj-badge-success">
                <Icon name="badge-check" size={14} aria-hidden />
                <span>Thực tập IOC – đã xác thực</span>
              </span>
            ) : null}
            {project.visible ? (
              <span className="rj-badge rj-badge-info">Công khai</span>
            ) : (
              <span className="rj-badge rj-badge-warning">Đang ẩn khỏi portfolio công khai</span>
            )}
          </div>
        </div>

        {project.description ? <p className="rj-cmd-sub">{project.description}</p> : null}

        {tags.length > 0 ? (
          <ul className="rj-row rj-list-reset">
            {tags.map((tag) => (
              <li key={tag} className="rj-badge rj-badge-neutral">
                {tag}
              </li>
            ))}
          </ul>
        ) : null}

        {repoUrl || demoUrl ? (
          <div className="rj-row">
            {repoUrl ? (
              <a
                href={repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rj-btn rj-btn-secondary rj-btn-sm"
              >
                Mã nguồn
              </a>
            ) : null}
            {demoUrl ? (
              <a
                href={demoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rj-btn rj-btn-secondary rj-btn-sm"
              >
                Xem demo
              </a>
            ) : null}
          </div>
        ) : null}

        <div className="rj-row-between rj-divider-top">
          <div className="rj-row">
            <button
              ref={editButtonRef}
              type="button"
              className="rj-btn rj-btn-secondary rj-btn-sm"
              onClick={() => onEdit(project)}
              disabled={busy}
            >
              Sửa
            </button>
            <button
              type="button"
              className="rj-btn rj-btn-ghost rj-btn-sm"
              onClick={() => onToggleVisibility(project)}
              disabled={busy}
            >
              {project.visible ? 'Ẩn' : 'Hiển thị'}
            </button>
            <button
              ref={deleteButtonRef}
              type="button"
              className="rj-btn rj-btn-destructive rj-btn-sm"
              onClick={() => onDelete(project)}
              disabled={busy || !project.deletable}
              title={project.deletable ? undefined : 'Dự án IOC không thể xoá'}
            >
              Xoá
            </button>
          </div>

          {draggable ? (
            <div className="rj-row">
              <button
                ref={moveUpButtonRef}
                type="button"
                className="rj-btn rj-btn-ghost rj-btn-sm"
                onClick={() => onMove(index, index - 1, 'up')}
                disabled={busy || index === 0}
                aria-label={`Đưa ${project.name} lên trước`}
              >
                <Icon name="arrow-up" size={16} aria-hidden />
                <span>Lên</span>
              </button>
              <button
                ref={moveDownButtonRef}
                type="button"
                className="rj-btn rj-btn-ghost rj-btn-sm"
                onClick={() => onMove(index, index + 1, 'down')}
                disabled={busy || index === total - 1}
                aria-label={`Đưa ${project.name} xuống sau`}
              >
                <span>Xuống</span>
                <Icon name="arrow-down" size={16} aria-hidden />
              </button>
            </div>
          ) : null}
        </div>

        <PortfolioImages
          project={project}
          busy={busy}
          onUpload={onUpload}
          onDeleteImage={onDeleteImage}
          onReorderImages={onReorderImages}
        />
      </div>
    </li>
  );
};
