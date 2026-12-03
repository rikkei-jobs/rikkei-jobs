import React, { useRef, useState } from 'react';
import { Icon } from '../../../../shared/components/Icon';
import { AuthenticatedImage } from './AuthenticatedImage';
import type { PortfolioProject } from '../../api/portfolioTypes';

export interface PortfolioCardProps {
  readonly project: PortfolioProject;
  readonly busy: boolean;
  readonly index: number;
  readonly total: number;
  readonly onEdit: (project: PortfolioProject) => void;
  readonly onDelete: (project: PortfolioProject) => void;
  readonly onUpload: (project: PortfolioProject, file: File) => void;
  readonly onMove: (from: number, to: number) => void;
  readonly draggable: boolean;
}

const splitTags = (techStack: string | null): readonly string[] =>
  techStack
    ? techStack
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean)
    : [];

/** Portfolio grid card with cover image, tag list and the IOC verified badge. */
export const PortfolioCard: React.FC<PortfolioCardProps> = ({
  project,
  busy,
  index,
  total,
  onEdit,
  onDelete,
  onUpload,
  onMove,
  draggable,
}) => {
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const tags = splitTags(project.techStack);
  const cover = project.media.find((item) => item.type === 'IMAGE');
  const imageCount = project.media.filter((item) => item.type === 'IMAGE').length;

  return (
    <li
      className={`hs03-card${dragging ? ' hs03-card-dragging' : ''}`}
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
        const raw = event.dataTransfer.getData('text/plain');
        const from = Number(raw);
        if (Number.isInteger(from) && from >= 0 && from !== index) {
          onMove(from, index);
        }
      }}
    >
      <div className="hs03-cover">
        {cover ? (
          <AuthenticatedImage src={cover.url} alt={`Ảnh bìa dự án ${project.name}`} />
        ) : (
          <span className="hs03-cover-empty" aria-hidden>
            <Icon name="file-text" size={28} />
          </span>
        )}
        {draggable ? (
          <span className="hs03-drag" aria-hidden>
            <Icon name="menu" size={16} />
          </span>
        ) : null}
      </div>

      <div className="hs03-card-body">
        <div className="hs03-card-head">
          <h3 className="hs03-card-title">{project.name}</h3>
          {project.verified ? (
            <span className="hs03-badge hs03-badge-verified">
              <Icon name="badge-check" size={14} aria-hidden />
              Thực tập IOC – đã xác thực
            </span>
          ) : null}
        </div>

        {project.role ? <p className="hs03-card-role">{project.role}</p> : null}
        {project.description ? (
          <p className="hs03-card-desc">{project.description}</p>
        ) : null}

        {tags.length > 0 ? (
          <ul className="hs03-tags">
            {tags.map((tag) => (
              <li key={tag} className="hs03-tag">
                {tag}
              </li>
            ))}
          </ul>
        ) : null}

        {!project.visible ? <p className="hs03-hidden-note">Đang ẩn khỏi portfolio công khai</p> : null}

        <div className="hs03-card-actions">
          <button type="button" className="rj-btn rj-btn-ghost" onClick={() => onEdit(project)} disabled={busy}>
            Sửa
          </button>
          <button
            type="button"
            className="rj-btn rj-btn-ghost"
            onClick={() => onDelete(project)}
            disabled={busy || !project.deletable}
            title={project.deletable ? undefined : 'Dự án IOC không thể xoá'}
          >
            Xoá
          </button>
          <button
            type="button"
            className="rj-btn rj-btn-ghost"
            onClick={() => fileInputRef.current?.click()}
            disabled={busy || imageCount >= 6}
            title={imageCount >= 6 ? 'Đã đủ 6 ảnh' : undefined}
          >
            <Icon name="upload" size={16} aria-hidden />
            Thêm ảnh ({imageCount}/6)
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png"
            className="hs03-file-input"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) {
                onUpload(project, file);
              }
              event.target.value = '';
            }}
            tabIndex={-1}
            aria-hidden
          />
        </div>

        {draggable ? (
          <div className="hs03-move">
            <button
              type="button"
              className="rj-btn rj-btn-ghost"
              onClick={() => onMove(index, index - 1)}
              disabled={busy || index === 0}
              aria-label={`Đưa ${project.name} lên trước`}
            >
              <Icon name="arrow-left" size={16} aria-hidden />
              Lên
            </button>
            <button
              type="button"
              className="rj-btn rj-btn-ghost"
              onClick={() => onMove(index, index + 1)}
              disabled={busy || index === total - 1}
              aria-label={`Đưa ${project.name} xuống sau`}
            >
              Xuống
              <Icon name="arrow-right" size={16} aria-hidden />
            </button>
          </div>
        ) : null}
      </div>
    </li>
  );
};
