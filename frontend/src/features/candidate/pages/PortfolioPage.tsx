import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { PageHeader } from '../../../shared/components/PageHeader';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import {
  getFocusableElements,
  handleDialogTabTrap,
  restoreDialogFocus,
} from '../../../shared/utils/dialogFocusUtils';
import {
  createPortfolioProject,
  deletePortfolioImage,
  deletePortfolioProject,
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

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'ready'; readonly projects: readonly PortfolioProject[] };

type FilterTab = 'ALL' | 'VISIBLE' | 'HIDDEN';

const FILTER_TABS: readonly FilterTab[] = ['ALL', 'VISIBLE', 'HIDDEN'];

interface PortfolioModalShellProps {
  readonly title: string;
  readonly closeAriaLabel: string;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly initialFocusRef?: React.RefObject<HTMLElement | null>;
  readonly resolveFallbackFocus?: () => HTMLElement | null;
  readonly children: React.ReactNode;
}

const PortfolioModalShell: React.FC<PortfolioModalShellProps> = ({
  title,
  closeAriaLabel,
  busy,
  onClose,
  initialFocusRef,
  resolveFallbackFocus,
  children,
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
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
    if (initialFocusRef?.current) {
      initialFocusRef.current.focus();
    } else {
      const focusable = getFocusableElements(dialogRef.current);
      if (focusable.length > 0) {
        focusable[0].focus();
      } else {
        dialogRef.current?.focus();
      }
    }

    return () => {
      restoreDialogFocus(previousFocusRef.current, resolveFallbackRef.current);
    };
  }, [initialFocusRef]);

  useEffect(() => {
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
    return () => document.removeEventListener('keydown', handleKeyDown);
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
        className="rj-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <h2 id={titleId} className="rj-dialog-title">
              {title}
            </h2>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-dialog-close"
            onClick={onClose}
            disabled={busy}
            aria-label={closeAriaLabel}
          >
            <Icon name="x" size={20} />
          </button>
        </div>
        <div className="rj-dialog-body">{children}</div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return dialog;
  }
  return createPortal(dialog, document.body);
};

/** HS-03 portfolio screen: KPI summary, filter tabs, ordered showcase, modal CRUD & image management. */
export const PortfolioPage: React.FC = () => {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<PortfolioProject | 'new' | null>(null);
  const [deletingProject, setDeletingProject] = useState<PortfolioProject | null>(null);
  const [filter, setFilter] = useState<FilterTab>('ALL');
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [moveFocusSeq, setMoveFocusSeq] = useState(0);
  const tabsBaseId = useId();
  const panelId = `${tabsBaseId}-panel`;
  const tabRefs = useRef<Partial<Record<FilterTab, HTMLButtonElement | null>>>({});
  const addProjectBtnRef = useRef<HTMLButtonElement | null>(null);
  const deleteCancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const editBtnRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const deleteBtnRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const moveUpRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const moveDownRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const pendingMoveFocusRef = useRef<{
    projectId: number;
    control: 'up' | 'down';
  } | null>(null);
  const deleteTargetContextRef = useRef<{ deletedId: number; index: number } | null>(null);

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
  const visibleCount = useMemo(() => projects.filter((p) => p.visible).length, [projects]);
  const hiddenCount = useMemo(() => projects.filter((p) => !p.visible).length, [projects]);
  const verifiedCount = useMemo(() => projects.filter((p) => p.verified).length, [projects]);

  const filteredProjects = useMemo(() => {
    if (filter === 'VISIBLE') {
      return projects.filter((p) => p.visible);
    }
    if (filter === 'HIDDEN') {
      return projects.filter((p) => !p.visible);
    }
    return projects;
  }, [filter, projects]);
  const filteredProjectsRef = useRef<readonly PortfolioProject[]>(filteredProjects);

  useLayoutEffect(() => {
    filteredProjectsRef.current = filteredProjects;
  }, [filteredProjects]);

  useLayoutEffect(() => {
    if (busy || !pendingMoveFocusRef.current) {
      return;
    }
    const { projectId, control } = pendingMoveFocusRef.current;
    pendingMoveFocusRef.current = null;
    if (document.querySelector('[role="dialog"]')) {
      return;
    }
    const primary =
      control === 'up' ? moveUpRefs.current[projectId] : moveDownRefs.current[projectId];
    const opposite =
      control === 'up' ? moveDownRefs.current[projectId] : moveUpRefs.current[projectId];
    const active = document.activeElement;
    const isDisabledEl = (el: Element): boolean =>
      ('disabled' in el && Boolean((el as HTMLButtonElement).disabled)) ||
      el.getAttribute('aria-disabled') === 'true';
    const canRestoreFocus =
      active === null ||
      active === document.body ||
      active === document.documentElement ||
      active === primary ||
      active === opposite ||
      isDisabledEl(active);
    if (!canRestoreFocus) {
      return;
    }
    const newIdx = projects.findIndex((p) => p.id === projectId);
    if (newIdx === -1) {
      addProjectBtnRef.current?.focus();
      return;
    }
    if (primary && !primary.disabled) {
      primary.focus();
    } else if (opposite && !opposite.disabled) {
      opposite.focus();
    } else {
      addProjectBtnRef.current?.focus();
    }
  }, [busy, projects, moveFocusSeq]);

  const runAction = useCallback(
    async (action: () => Promise<unknown>): Promise<boolean> => {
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

  const openEditDialog = (target: PortfolioProject | 'new') => {
    setError(null);
    setEditing(target);
  };

  const closeEditDialog = () => {
    if (busy) {
      return;
    }
    setError(null);
    setEditing(null);
  };

  const openDeleteDialog = (project: PortfolioProject) => {
    if (!project.deletable) {
      setError('Dự án thực tập IOC được xác thực và không thể xoá.');
      return;
    }
    deleteTargetContextRef.current = null;
    setError(null);
    setDeletingProject(project);
  };

  const closeDeleteDialog = () => {
    if (busy) {
      return;
    }
    deleteTargetContextRef.current = null;
    setError(null);
    setDeletingProject(null);
  };

  const handleSubmit = async (payload: PortfolioProjectPayload) => {
    const target = editing;
    if (!target) {
      return;
    }
    const ok = await runAction(async () => {
      if (target === 'new') {
        await createPortfolioProject(payload);
      } else {
        await updatePortfolioProject(target.id, payload);
      }
    });
    if (ok) {
      setError(null);
      setEditing(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingProject) {
      return;
    }
    if (!deletingProject.deletable) {
      setError('Dự án thực tập IOC được xác thực và không thể xoá.');
      return;
    }
    const deletedIndex = filteredProjectsRef.current.findIndex((p) => p.id === deletingProject.id);
    const ok = await runAction(() => deletePortfolioProject(deletingProject.id));
    if (ok) {
      deleteTargetContextRef.current = { deletedId: deletingProject.id, index: deletedIndex };
      setError(null);
      setDeletingProject(null);
    }
  };

  const resolveEditFallbackFocus = useCallback(
    () => tabRefs.current[filter] ?? addProjectBtnRef.current,
    [filter],
  );

  const resolveDeleteFallbackFocus = useCallback(() => {
    const ctx = deleteTargetContextRef.current;
    deleteTargetContextRef.current = null;
    const surviving = filteredProjectsRef.current;
    if (!ctx || surviving.length === 0) {
      return addProjectBtnRef.current;
    }
    const pickButton = (project: PortfolioProject | undefined): HTMLElement | null => {
      if (!project) {
        return null;
      }
      const editBtn = editBtnRefs.current[project.id];
      if (editBtn && !editBtn.disabled) {
        return editBtn;
      }
      const deleteBtn = deleteBtnRefs.current[project.id];
      if (deleteBtn && !deleteBtn.disabled) {
        return deleteBtn;
      }
      return null;
    };

    const nextProject = ctx.index >= 0 ? surviving[ctx.index] : undefined;
    const prevProject = ctx.index > 0 ? surviving[ctx.index - 1] : undefined;
    return pickButton(nextProject) ?? pickButton(prevProject) ?? addProjectBtnRef.current;
  }, []);

  const handleToggleVisibility = (project: PortfolioProject) => {
    void runAction(() =>
      updatePortfolioProject(project.id, {
        name: project.name,
        role: project.role,
        description: project.description,
        techStack: project.techStack,
        repoUrl: project.repoUrl,
        demoUrl: project.demoUrl,
        startDate: project.startDate,
        endDate: project.endDate,
        visible: !project.visible,
      }),
    );
  };

  const handleUpload = async (project: PortfolioProject, file: File): Promise<boolean> => {
    if (project.media.filter((item) => item.type === 'IMAGE').length >= 6) {
      setError('Mỗi dự án chỉ được tối đa 6 ảnh.');
      return false;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Ảnh vượt quá dung lượng cho phép (tối đa 5 MB).');
      return false;
    }
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setError('Chỉ chấp nhận ảnh JPG hoặc PNG.');
      return false;
    }
    return runAction(() => uploadPortfolioImage(project.id, file));
  };

  const handleMove = (from: number, to: number, sourceControl?: 'up' | 'down') => {
    if (
      busy ||
      filter !== 'ALL' ||
      !Number.isInteger(from) ||
      !Number.isInteger(to) ||
      from < 0 ||
      from >= projects.length ||
      to < 0 ||
      to >= projects.length ||
      from === to
    ) {
      return;
    }
    const next = [...projects];
    const [moved] = next.splice(from, 1);
    if (!moved) {
      return;
    }
    if (sourceControl) {
      pendingMoveFocusRef.current = { projectId: moved.id, control: sourceControl };
    }
    next.splice(to, 0, moved);
    // Increment moveFocusSeq in finally so focus restoration always runs even when fast rejection batches busy false->false.
    void runAction(() => reorderPortfolio(next.map((project) => project.id)))
      .then((ok) => {
        if (ok) {
          setLiveAnnouncement(
            `Đã chuyển ${moved.name} đến vị trí ${to + 1} trên ${projects.length}.`,
          );
        }
      })
      .finally(() => {
        setMoveFocusSeq((n) => n + 1);
      });
  };

  const handleReorderImages = (
    target: PortfolioProject,
    ids: readonly number[],
  ): Promise<boolean> =>
    runAction(() => reorderPortfolioImages(target.id, ids)).then((ok) => {
      if (ok) {
        setLiveAnnouncement(`Đã cập nhật thứ tự ảnh của dự án ${target.name}.`);
      }
      return ok;
    });

  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % FILTER_TABS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + FILTER_TABS.length) % FILTER_TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = FILTER_TABS.length - 1;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      const nextTab = FILTER_TABS[nextIndex];
      setFilter(nextTab);
      tabRefs.current[nextTab]?.focus();
    }
  };

  if (state.kind === 'loading') {
    return (
      <section className="rj-page rj-stack-lg" aria-busy="true">
        <PageHeader
          headingLevel={1}
          title="Portfolio"
          subtitle="Trình bày dự án thực tập IOC đã xác thực và các dự án cá nhân của bạn."
        />
        <ListSkeleton variant="card" count={2} label="Đang tải portfolio..." />
      </section>
    );
  }

  if (state.kind === 'error') {
    return (
      <section className="rj-page rj-stack-lg">
        <ErrorState
          headingLevel={1}
          message={state.message}
          onRetry={() => {
            setState({ kind: 'loading' });
            void load();
          }}
        />
      </section>
    );
  }

  const isDialogOpen = editing !== null || deletingProject !== null;
  const tabLabels: Record<FilterTab, string> = {
    ALL: `Tất cả (${projects.length})`,
    VISIBLE: `Công khai (${visibleCount})`,
    HIDDEN: `Đang ẩn (${hiddenCount})`,
  };

  return (
    <section className="rj-page rj-stack-lg" aria-label="Portfolio">
      <PageHeader
        headingLevel={1}
        title="Portfolio"
        subtitle="Trình bày dự án thực tập IOC đã xác thực và các dự án cá nhân của bạn."
        actions={
          <button
            ref={addProjectBtnRef}
            type="button"
            className="rj-btn rj-btn-primary"
            onClick={() => openEditDialog('new')}
            disabled={busy}
          >
            <Icon name="plus" size={16} aria-hidden />
            <span>Thêm dự án</span>
          </button>
        }
      />

      <div className="rj-kpi-ribbon" aria-label="Tổng quan portfolio">
        <div className="rj-kpi-cell">
          <span className="rj-kpi-label">Tổng dự án</span>
          <span className="rj-kpi-val rj-tabular-nums">{projects.length}</span>
        </div>
        <div className="rj-kpi-cell">
          <span className="rj-kpi-label">Công khai</span>
          <span className="rj-kpi-val rj-tabular-nums">{visibleCount}</span>
        </div>
        <div className="rj-kpi-cell">
          <span className="rj-kpi-label">Đang ẩn</span>
          <span className="rj-kpi-val rj-tabular-nums">{hiddenCount}</span>
        </div>
        <div className="rj-kpi-cell">
          <span className="rj-kpi-label">Đã xác thực IOC</span>
          <span className="rj-kpi-val rj-tabular-nums">{verifiedCount}</span>
        </div>
      </div>

      <div
        className="rj-tabs hs-portfolio-tabs"
        role="tablist"
        aria-label="Lọc dự án theo trạng thái hiển thị"
      >
        {FILTER_TABS.map((tab, idx) => {
          const selected = filter === tab;
          return (
            <button
              key={tab}
              ref={(el) => {
                tabRefs.current[tab] = el;
              }}
              id={`${tabsBaseId}-tab-${tab.toLowerCase()}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={panelId}
              tabIndex={selected ? 0 : -1}
              className={`rj-tab${selected ? ' is-active' : ''}`}
              onClick={() => setFilter(tab)}
              onKeyDown={(event) => handleTabKeyDown(event, idx)}
            >
              {tabLabels[tab]}
            </button>
          );
        })}
      </div>

      <p className="rj-sr-only" aria-live="polite">
        {liveAnnouncement}
      </p>

      {!isDialogOpen && error ? (
        <div className="rj-alert rj-alert-danger" role="alert">
          <Icon name="alert-circle" size={18} aria-hidden />
          <span>{error}</span>
        </div>
      ) : null}

      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={`${tabsBaseId}-tab-${filter.toLowerCase()}`}
      >
        {projects.length === 0 ? (
          <EmptyState
            headingLevel={2}
            icon="briefcase"
            title="Bạn chưa có dự án nào trong portfolio."
            description="Thêm dự án cá nhân hoặc cập nhật thông tin dự án thực tập IOC để giới thiệu với nhà tuyển dụng."
          />
        ) : filteredProjects.length === 0 ? (
          <EmptyState
            compact
            headingLevel={2}
            icon="briefcase"
            title={
              filter === 'VISIBLE' ? 'Chưa có dự án công khai.' : 'Không có dự án nào đang ẩn.'
            }
          />
        ) : (
          <div className="rj-stack-md">
            {filter === 'ALL' ? (
              <p className="rj-form-hint">
                Kéo thả thẻ dự án hoặc dùng nút Lên/Xuống để đổi thứ tự hiển thị.
              </p>
            ) : (
              <p className="rj-form-hint">
                Chuyển về tab Tất cả để sắp xếp lại thứ tự hiển thị của toàn bộ dự án.
              </p>
            )}
            <ul className="rj-stack-md rj-list-reset">
              {filteredProjects.map((project, index) => (
                <PortfolioCard
                  key={project.id}
                  project={project}
                  busy={busy}
                  index={index}
                  total={filteredProjects.length}
                  draggable={filter === 'ALL'}
                  editButtonRef={(el) => {
                    editBtnRefs.current[project.id] = el;
                  }}
                  deleteButtonRef={(el) => {
                    deleteBtnRefs.current[project.id] = el;
                  }}
                  moveUpButtonRef={(el) => {
                    moveUpRefs.current[project.id] = el;
                  }}
                  moveDownButtonRef={(el) => {
                    moveDownRefs.current[project.id] = el;
                  }}
                  onEdit={openEditDialog}
                  onDelete={openDeleteDialog}
                  onToggleVisibility={handleToggleVisibility}
                  onUpload={handleUpload}
                  onDeleteImage={(target, mediaId) =>
                    runAction(() => deletePortfolioImage(target.id, mediaId))
                  }
                  onReorderImages={handleReorderImages}
                  onMove={handleMove}
                />
              ))}
            </ul>
          </div>
        )}
      </div>

      {editing !== null ? (
        <PortfolioModalShell
          title={editing === 'new' ? 'Thêm dự án' : 'Sửa dự án'}
          closeAriaLabel={
            editing === 'new' ? 'Đóng hộp thoại thêm dự án' : 'Đóng hộp thoại sửa dự án'
          }
          busy={busy}
          onClose={closeEditDialog}
          resolveFallbackFocus={resolveEditFallbackFocus}
        >
          {error ? (
            <div className="rj-alert rj-alert-danger" role="alert">
              <Icon name="alert-circle" size={18} aria-hidden />
              <span>{error}</span>
            </div>
          ) : null}
          <PortfolioForm
            key={editing === 'new' ? 'new' : String(editing.id)}
            initial={editing === 'new' ? null : editing}
            busy={busy}
            onCancel={closeEditDialog}
            onSubmit={(payload) => void handleSubmit(payload)}
          />
        </PortfolioModalShell>
      ) : null}

      {deletingProject !== null ? (
        <PortfolioModalShell
          title="Xác nhận xoá dự án"
          closeAriaLabel="Đóng hộp thoại xác nhận xoá dự án"
          busy={busy}
          onClose={closeDeleteDialog}
          initialFocusRef={deleteCancelBtnRef}
          resolveFallbackFocus={resolveDeleteFallbackFocus}
        >
          {error ? (
            <div className="rj-alert rj-alert-danger" role="alert">
              <Icon name="alert-circle" size={18} aria-hidden />
              <span>{error}</span>
            </div>
          ) : null}
          <p className="rj-cmd-sub">
            Bạn có chắc muốn xoá dự án <strong>{deletingProject.name}</strong> khỏi portfolio? Thao
            tác này không thể hoàn tác.
          </p>
          <div className="rj-dialog-actions">
            <button
              ref={deleteCancelBtnRef}
              type="button"
              className="rj-btn rj-btn-secondary"
              onClick={closeDeleteDialog}
              disabled={busy}
            >
              Huỷ
            </button>
            <button
              type="button"
              className="rj-btn rj-btn-destructive"
              onClick={() => void handleConfirmDelete()}
              disabled={busy}
            >
              {busy ? 'Đang xoá...' : 'Xác nhận xoá'}
            </button>
          </div>
        </PortfolioModalShell>
      ) : null}
    </section>
  );
};

export default PortfolioPage;
