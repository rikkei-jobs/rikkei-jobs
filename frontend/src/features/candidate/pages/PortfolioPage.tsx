import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '../../../shared/components/Icon';
import {
  createPortfolioProject,
  deletePortfolioProject,
  deletePortfolioImage,
  fetchMyPortfolio,
  mapPortfolioError,
  reorderPortfolio,
  reorderPortfolioImages,
  updatePortfolioProject,
  uploadPortfolioImage,
} from '../api/portfolioApi';
import type { PortfolioProject, PortfolioProjectPayload } from '../api/portfolioTypes';
import { PortfolioCard } from '../components/portfolio/PortfolioCard';
import { PortfolioForm } from '../components/portfolio/PortfolioForm';
import '../portfolio.css';

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'ready'; readonly projects: readonly PortfolioProject[] };

/** HS-03 portfolio screen: project grid, add/edit form, image upload and reordering. */
export const PortfolioPage: React.FC = () => {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<PortfolioProject | 'new' | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const projects = await fetchMyPortfolio(signal);
      if (!signal?.aborted) {
        setState({ kind: 'ready', projects });
      }
    } catch (err: unknown) {
      const message = mapPortfolioError(err);
      if (message && !signal?.aborted) {
        setState({ kind: 'error', message });
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      await load(controller.signal);
    };
    void run();
    return () => controller.abort();
  }, [load]);

  const projects = useMemo(() => (state.kind === 'ready' ? state.projects : []), [state]);

  const runAction = useCallback(
    async (action: () => Promise<unknown>) => {
      setBusy(true);
      setError(null);
      try {
        await action();
        await load();
        return true;
      } catch (err: unknown) {
        setError(mapPortfolioError(err) || 'Thao tác không thành công. Vui lòng thử lại.');
        return false;
      } finally {
        setBusy(false);
      }
    },
    [load],
  );

  const handleSubmit = (payload: PortfolioProjectPayload) => {
    const target = editing;
    void runAction(async () => {
      if (target === 'new') {
        await createPortfolioProject(payload);
      } else if (target) {
        await updatePortfolioProject(target.id, payload);
      }
      setEditing(null);
    });
  };

  const handleDelete = (project: PortfolioProject) => {
    if (!project.deletable) {
      setError('Dự án thực tập IOC được xác thực và không thể xoá.');
      return;
    }
    void runAction(() => deletePortfolioProject(project.id));
  };

  const handleUpload = async (project: PortfolioProject, file: File): Promise<boolean> => {
    if (file.size > 5 * 1024 * 1024) {
      setError('Ảnh vượt quá dung lượng cho phép (tối đa 5 MB).');
      return false;
    }
    return runAction(() => uploadPortfolioImage(project.id, file));
  };

  const handleMove = (from: number, to: number) => {
    if (to < 0 || to >= projects.length || from === to) {
      return;
    }
    const next = [...projects];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    void runAction(() => reorderPortfolio(next.map((project) => project.id)));
  };

  if (state.kind === 'loading') {
    return (
      <section className="hs03-page" aria-busy="true">
        <p className="hs03-empty">Đang tải portfolio...</p>
      </section>
    );
  }

  if (state.kind === 'error') {
    return (
      <section className="hs03-page">
        <p className="hs03-alert" role="alert">
          {state.message}
        </p>
        <button
          type="button"
          className="rj-btn rj-btn-secondary"
          onClick={() => {
            setState({ kind: 'loading' });
            void load();
          }}
        >
          Thử lại
        </button>
      </section>
    );
  }

  return (
    <section className="hs03-page" aria-labelledby="hs03-heading">
      <header className="hs03-head">
        <div>
          <h1 id="hs03-heading" className="hs03-heading">
            Portfolio
          </h1>
          <p className="hs03-subtitle">
            Trình bày dự án thực tập IOC đã xác thực và các dự án cá nhân của bạn.
          </p>
        </div>
        {editing === null ? (
          <button
            type="button"
            className="rj-btn rj-btn-primary"
            onClick={() => setEditing('new')}
            disabled={busy}
          >
            <Icon name="sparkles" size={16} aria-hidden />
            Thêm dự án
          </button>
        ) : null}
      </header>

      {error ? (
        <p className="hs03-alert" role="alert">
          {error}
        </p>
      ) : null}

      {editing !== null ? (
        <section
          className="hs03-form-card"
          aria-label={editing === 'new' ? 'Thêm dự án' : 'Sửa dự án'}
        >
          <h2 className="hs03-form-title">{editing === 'new' ? 'Thêm dự án' : 'Sửa dự án'}</h2>
          <PortfolioForm
            key={editing === 'new' ? 'new' : String(editing.id)}
            initial={editing === 'new' ? null : editing}
            busy={busy}
            onCancel={() => setEditing(null)}
            onSubmit={handleSubmit}
          />
        </section>
      ) : null}

      {projects.length === 0 ? (
        <p className="hs03-empty">Bạn chưa có dự án nào trong portfolio.</p>
      ) : (
        <>
          <p className="hs03-hint">
            Kéo thả thẻ dự án hoặc dùng nút Lên/Xuống để đổi thứ tự hiển thị.
          </p>
          <ul className="hs03-grid">
            {projects.map((project, index) => (
              <PortfolioCard
                key={project.id}
                project={project}
                busy={busy}
                index={index}
                total={projects.length}
                draggable
                onEdit={(target) => setEditing(target)}
                onDelete={handleDelete}
                onUpload={handleUpload}
                onDeleteImage={(target, mediaId) =>
                  runAction(() => deletePortfolioImage(target.id, mediaId))
                }
                onReorderImages={(target, ids) => {
                  void runAction(() => reorderPortfolioImages(target.id, ids));
                }}
                onMove={handleMove}
              />
            ))}
          </ul>
        </>
      )}
    </section>
  );
};

export default PortfolioPage;
