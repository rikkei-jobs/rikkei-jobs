import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BrandMark } from '../../../shared/components/BrandMark';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { PageHeader } from '../../../shared/components/PageHeader';
import { SectionTitle } from '../../../shared/components/SectionTitle';
import { useScrollLock } from '../../../shared/hooks/useScrollLock';
import {
  getFocusableElements,
  handleDialogTabTrap,
  restoreDialogFocus,
} from '../../../shared/utils/dialogFocusUtils';
import {
  createCv,
  deleteCv,
  downloadCvPdf,
  fetchCvCatalog,
  fetchMyCvs,
  mapCvError,
  updateCv,
  updateCvSections,
} from '../api/cvApi';
import type {
  AiDraft,
  Cv,
  CvContent,
  CvContentItem,
  CvContentSection,
  CvSectionName,
  CvSectionSelection,
} from '../api/cvTypes';
import { AiDraftDialog } from '../components/cv/AiDraftDialog';

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'ready'; readonly cvs: readonly Cv[] };

type CatalogState =
  | { readonly cvId: number; readonly kind: 'ready'; readonly content: CvContent }
  | { readonly cvId: number; readonly kind: 'error' };

interface DraftSection extends CvSectionSelection {
  readonly label: string;
}

/** Which AI compare dialog is open: the SUMMARY card or one project row. */
type AiDialogTarget =
  | {
      readonly section: 'SUMMARY';
      readonly projectId: null;
      readonly projectName: null;
      readonly currentText: string | null;
      readonly trigger: HTMLElement | null;
    }
  | {
      readonly section: 'PROJECT';
      readonly projectId: number;
      readonly projectName: string;
      readonly currentText: string | null;
      readonly trigger: HTMLElement | null;
    };

const MAX_CVS = 5;

const toDraft = (cv: Cv): DraftSection[] =>
  cv.sections.map((section) => ({
    section: section.section,
    label: section.label,
    itemIds: section.itemIds,
    sortOrder: section.sortOrder,
    included: section.included,
  }));

const itemKey = (section: CvSectionName, item: CvContentItem): string =>
  item.id === null ? `${section}:${item.title ?? ''}` : `${section}:${item.id}`;

const draftItemIds = (draft: DraftSection, catalogSection?: CvContentSection): number[] => {
  if (draft.itemIds.length > 0) {
    return [...draft.itemIds];
  }
  return (catalogSection?.items ?? [])
    .map((item) => item.id)
    .filter((id): id is number => id !== null);
};

/** Filters and orders the catalogue sections by the draft selection, for the live preview. */
const buildPreviewSections = (
  catalog: CvContent,
  draft: readonly DraftSection[],
): CvContentSection[] => {
  const byType = new Map(catalog.sections.map((section) => [section.type, section]));
  return [...draft]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .filter((section) => section.included)
    .map((draftSection) => {
      const source = byType.get(draftSection.section);
      if (!source) {
        return null;
      }
      if (draftSection.section === 'SUMMARY' || draftSection.section === 'INTERNSHIP') {
        return source;
      }
      const selected =
        draftSection.itemIds.length === 0
          ? source.items
          : source.items.filter(
              (item) => item.id !== null && draftSection.itemIds.includes(item.id),
            );
      return { ...source, items: selected };
    })
    .filter((section): section is CvContentSection => section !== null)
    .filter((section) => section.items.length > 0);
};

const levelLabel = (level: string | null): string => {
  switch (level) {
    case 'BASIC':
      return 'Cơ bản';
    case 'INTERMEDIATE':
      return 'Trung cấp';
    case 'ADVANCED':
      return 'Thành thạo';
    case 'EXPERT':
      return 'Chuyên gia';
    default:
      return '';
  }
};

const scoreLabel = (score: number | null): string =>
  score === null ? '' : `${Number(score.toFixed(1))}`;

interface DeleteCvDialogProps {
  readonly cv: Cv;
  readonly busy: boolean;
  readonly triggerRef: React.RefObject<HTMLElement | null>;
  readonly resolveFallbackFocus: () => HTMLElement | null;
  readonly onCancel: () => void;
  readonly onConfirm: (cv: Cv) => void;
}

const DeleteCvDialog: React.FC<DeleteCvDialogProps> = ({
  cv,
  busy,
  triggerRef,
  resolveFallbackFocus,
  onCancel,
  onConfirm,
}) => {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const busyRef = useRef(busy);
  const onCancelRef = useRef(onCancel);
  const resolveFallbackRef = useRef(resolveFallbackFocus);

  useEffect(() => {
    busyRef.current = busy;
    onCancelRef.current = onCancel;
    resolveFallbackRef.current = resolveFallbackFocus;
  }, [busy, onCancel, resolveFallbackFocus]);

  useScrollLock(true);

  useEffect(() => {
    const triggerEl = triggerRef.current;
    if (cancelBtnRef.current) {
      cancelBtnRef.current.focus();
    } else {
      const focusable = getFocusableElements(dialogRef.current);
      if (focusable.length > 0) {
        focusable[0].focus();
      } else {
        dialogRef.current?.focus();
      }
    }

    return () => {
      restoreDialogFocus(triggerEl, resolveFallbackRef.current);
    };
  }, [triggerRef]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key === 'Escape') {
        if (!busyRef.current) {
          event.preventDefault();
          onCancelRef.current();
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
          onCancel();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="rj-dialog rj-unsaved-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
      >
        <div className="rj-dialog-header">
          <div className="rj-dialog-header-main">
            <h2 id={titleId} className="rj-dialog-title">
              Xác nhận xoá CV
            </h2>
            <p id={descId} className="rj-dialog-subtitle">
              Bạn có chắc muốn xoá CV <strong>{cv.name}</strong>? Thao tác này không thể hoàn tác.
            </p>
          </div>
          <button
            type="button"
            className="rj-btn rj-btn-ghost rj-dialog-close"
            onClick={onCancel}
            disabled={busy}
            aria-label="Đóng hộp thoại xác nhận xoá CV"
          >
            <Icon name="x" size={20} aria-hidden />
          </button>
        </div>

        <div className="rj-dialog-actions">
          <button
            ref={cancelBtnRef}
            type="button"
            className="rj-btn rj-btn-secondary"
            onClick={onCancel}
            disabled={busy}
          >
            Huỷ
          </button>
          <button
            type="button"
            className="rj-btn rj-btn-destructive"
            onClick={() => onConfirm(cv)}
            disabled={busy}
          >
            {busy ? 'Đang xoá...' : 'Xác nhận xoá'}
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return dialog;
  }
  return createPortal(dialog, document.body);
};

export const MyCvsPage: React.FC = () => {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [catalogState, setCatalogState] = useState<CatalogState | null>(null);
  const [selection, setSelection] = useState<{
    readonly cvId: number;
    readonly sections: readonly DraftSection[];
  } | null>(null);
  const [busy, setBusy] = useState(false);
  // Open beside the preview on wide screens; collapsed on small ones so the CV stays first.
  const [panelOpen, setPanelOpen] = useState(
    () => window.matchMedia?.('(max-width: 1023px)').matches !== true,
  );
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [statusFocusSeq, setStatusFocusSeq] = useState(0);

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPosition, setNewPosition] = useState('');
  const [createNameError, setCreateNameError] = useState<string | null>(null);

  const [editingMeta, setEditingMeta] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPosition, setEditPosition] = useState('');
  const [editNameError, setEditNameError] = useState<string | null>(null);

  const [pendingDelete, setPendingDelete] = useState<Cv | null>(null);
  const [aiTarget, setAiTarget] = useState<AiDialogTarget | null>(null);

  const createNameId = useId();
  const createPositionId = useId();
  const createNameErrorId = useId();
  const editNameId = useId();
  const editPositionId = useId();
  const editNameErrorId = useId();

  const inFlightRef = useRef(false);
  const isMountedRef = useRef(true);
  const catalogAbort = useRef<AbortController | null>(null);
  const actionAbortRef = useRef<AbortController | null>(null);
  const statusBannerRef = useRef<HTMLDivElement | null>(null);
  const pendingStatusFocusRef = useRef(false);
  const createNameInputRef = useRef<HTMLInputElement | null>(null);
  const editNameInputRef = useRef<HTMLInputElement | null>(null);
  const deleteTriggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      actionAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (creating) {
      createNameInputRef.current?.focus();
    }
  }, [creating]);

  useEffect(() => {
    if (editingMeta) {
      editNameInputRef.current?.focus();
    }
  }, [editingMeta]);

  useEffect(() => {
    if (pendingStatusFocusRef.current && pendingDelete === null && (error || notice)) {
      pendingStatusFocusRef.current = false;
      statusBannerRef.current?.focus();
    }
  }, [error, notice, pendingDelete, statusFocusSeq]);

  const load = useCallback(async (signal?: AbortSignal): Promise<readonly Cv[]> => {
    const cvs = await fetchMyCvs(signal);
    if (!signal?.aborted && isMountedRef.current) {
      setState({ kind: 'ready', cvs });
    }
    return cvs;
  }, []);

  const loadInitial = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const loaded = await load(signal);
        if (!signal?.aborted && isMountedRef.current) {
          setSelectedId((current) =>
            current !== null && loaded.some((cv) => cv.id === current)
              ? current
              : (loaded[0]?.id ?? null),
          );
        }
      } catch (err: unknown) {
        const message = mapCvError(err);
        if (message && !signal?.aborted && isMountedRef.current) {
          setState({ kind: 'error', message });
        }
      }
    },
    [load],
  );

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      await loadInitial(controller.signal);
    };
    void run();
    return () => controller.abort();
  }, [loadInitial]);

  const cvs = useMemo(() => (state.kind === 'ready' ? state.cvs : []), [state]);
  const selectedCv = useMemo(
    () => cvs.find((cv) => cv.id === selectedId) ?? null,
    [cvs, selectedId],
  );
  // Catalogue and draft belong to one CV; keeping the id with each value means a stale response
  // or a stale draft is never applied to another CV, and no effect has to clear them.
  const catalogStatus: 'idle' | 'loading' | 'ready' | 'error' =
    selectedId === null
      ? 'idle'
      : catalogState?.cvId !== selectedId
        ? 'loading'
        : catalogState.kind;
  const catalog =
    catalogStatus === 'ready' && catalogState?.kind === 'ready' ? catalogState.content : null;
  const draft = useMemo<readonly DraftSection[]>(() => {
    if (selection && selection.cvId === selectedId) {
      return selection.sections;
    }
    return selectedCv ? toDraft(selectedCv) : [];
  }, [selection, selectedCv, selectedId]);

  useEffect(() => {
    catalogAbort.current?.abort();
    if (selectedId === null) {
      return;
    }
    const controller = new AbortController();
    catalogAbort.current = controller;
    const cvId = selectedId;
    const run = async () => {
      try {
        const content = await fetchCvCatalog(cvId, controller.signal);
        if (!controller.signal.aborted && isMountedRef.current) {
          setCatalogState({ cvId, kind: 'ready', content });
          setError(null);
        }
      } catch (err: unknown) {
        const message = mapCvError(err);
        if (message && !controller.signal.aborted && isMountedRef.current) {
          setCatalogState({ cvId, kind: 'error' });
          setError(message);
        }
      }
    };
    void run();
    return () => controller.abort();
  }, [selectedId]);

  const previewSections = useMemo(
    () => (catalog ? buildPreviewSections(catalog, draft) : []),
    [catalog, draft],
  );

  const updateSections = (cvId: number, next: readonly DraftSection[]) => {
    setSelection({ cvId, sections: next });
  };

  const runAction = useCallback(
    async (action: (signal: AbortSignal) => Promise<unknown>, success?: string) => {
      // Synchronous mutex prevents duplicate submissions before React applies disabled={busy}.
      if (inFlightRef.current) {
        return;
      }
      inFlightRef.current = true;
      setBusy(true);
      setError(null);
      setNotice(null);
      const controller = new AbortController();
      actionAbortRef.current = controller;
      try {
        await action(controller.signal);
        if (isMountedRef.current && !controller.signal.aborted && success) {
          setNotice(success);
        }
      } catch (err: unknown) {
        if (isMountedRef.current && !controller.signal.aborted) {
          const mapped = mapCvError(err);
          if (mapped !== '') {
            setError(mapped);
            pendingStatusFocusRef.current = true;
            setStatusFocusSeq((seq) => seq + 1);
          } else if (!(err instanceof Error && err.name === 'AbortError')) {
            setError('Thao tác không thành công. Vui lòng thử lại.');
            pendingStatusFocusRef.current = true;
            setStatusFocusSeq((seq) => seq + 1);
          }
        }
      } finally {
        inFlightRef.current = false;
        if (actionAbortRef.current === controller) {
          actionAbortRef.current = null;
        }
        if (isMountedRef.current) {
          setBusy(false);
        }
      }
    },
    [],
  );

  const handleCreateSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlightRef.current) {
      return;
    }
    const name = newName.trim();
    if (!name) {
      setCreateNameError('Vui lòng nhập tên CV.');
      createNameInputRef.current?.focus();
      return;
    }
    setCreateNameError(null);
    void runAction(async (signal) => {
      const created = await createCv(
        {
          name,
          targetPosition: newPosition.trim() || null,
        },
        signal,
      );
      if (signal.aborted || !isMountedRef.current) {
        return;
      }
      setCreating(false);
      setNewName('');
      setNewPosition('');
      await load(signal);
      if (signal.aborted || !isMountedRef.current) {
        return;
      }
      setSelectedId(created.id);
      pendingStatusFocusRef.current = true;
      setStatusFocusSeq((seq) => seq + 1);
      setNotice(`Đã tạo CV “${created.name}”. Chọn mục bên trái rồi tải PDF.`);
    });
  };

  const handleCancelCreate = () => {
    setCreating(false);
    setNewName('');
    setNewPosition('');
    setCreateNameError(null);
    setError(null);
  };

  const openEditMeta = () => {
    if (!selectedCv) {
      return;
    }
    setEditName(selectedCv.name);
    setEditPosition(selectedCv.targetPosition ?? '');
    setEditNameError(null);
    setEditingMeta(true);
  };

  const cancelEditMeta = () => {
    setEditingMeta(false);
    setEditNameError(null);
  };

  const handleUpdateMetaSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedCv || inFlightRef.current) {
      return;
    }
    const name = editName.trim();
    if (!name) {
      setEditNameError('Vui lòng nhập tên CV.');
      editNameInputRef.current?.focus();
      return;
    }
    setEditNameError(null);
    const cvId = selectedCv.id;
    void runAction(async (signal) => {
      const updated = await updateCv(
        cvId,
        {
          name,
          targetPosition: editPosition.trim() || null,
        },
        signal,
      );
      if (signal.aborted || !isMountedRef.current) {
        return;
      }
      setEditingMeta(false);
      await load(signal);
      if (signal.aborted || !isMountedRef.current) {
        return;
      }
      pendingStatusFocusRef.current = true;
      setStatusFocusSeq((seq) => seq + 1);
      setNotice(`Đã cập nhật thông tin CV “${updated.name}”.`);
    });
  };

  const saveSelection = async (cvId: number, signal?: AbortSignal) => {
    const payload = [...draft]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((section, index) => ({
        section: section.section,
        itemIds: section.itemIds,
        sortOrder: index,
        included: section.included,
      }));
    const saved = await updateCvSections(cvId, { sections: payload }, signal);
    if (signal?.aborted || !isMountedRef.current) {
      return;
    }
    setSelection({ cvId: saved.id, sections: toDraft(saved) });
    await load(signal);
  };

  const handleSaveSelection = () => {
    if (!selectedCv) {
      return;
    }
    const cvId = selectedCv.id;
    void runAction(async (signal) => {
      await saveSelection(cvId, signal);
      if (!signal.aborted && isMountedRef.current) {
        pendingStatusFocusRef.current = true;
        setStatusFocusSeq((seq) => seq + 1);
        setNotice('Đã lưu lựa chọn mục của CV.');
      }
    });
  };

  const handleDownload = () => {
    if (!selectedCv) {
      return;
    }
    const targetCv = selectedCv;
    void runAction(async (signal) => {
      await saveSelection(targetCv.id, signal);
      if (signal.aborted || !isMountedRef.current) {
        return;
      }
      const { blob, filename } = await downloadCvPdf(targetCv.id, signal);
      if (signal.aborted || !isMountedRef.current) {
        return;
      }
      const objectUrl = URL.createObjectURL(blob);
      try {
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = filename || `CV-${targetCv.name}.pdf`;
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    });
  };

  const handleDelete = (cv: Cv) => {
    void runAction(async (signal) => {
      try {
        await deleteCv(cv.id, signal);
        if (signal.aborted || !isMountedRef.current) {
          return;
        }
        if (editingMeta && selectedId === cv.id) {
          setEditingMeta(false);
        }
        const next = await load(signal);
        if (signal.aborted || !isMountedRef.current) {
          return;
        }
        setSelectedId(next[0]?.id ?? null);
        pendingStatusFocusRef.current = true;
        setStatusFocusSeq((seq) => seq + 1);
        setNotice(`Đã xoá CV “${cv.name}”.`);
        setPendingDelete(null);
      } catch (err) {
        if (!signal.aborted && isMountedRef.current) {
          setPendingDelete(null);
        }
        throw err;
      }
    });
  };

  const resolveDeleteFallbackFocus = useCallback(() => statusBannerRef.current, []);

  const toggleIncluded = (section: CvSectionName) => {
    if (!selectedCv) {
      return;
    }
    updateSections(
      selectedCv.id,
      draft.map((item) =>
        item.section === section ? { ...item, included: !item.included } : item,
      ),
    );
  };

  const moveSection = (section: CvSectionName, delta: number) => {
    if (!selectedCv) {
      return;
    }
    const ordered = [...draft].sort((a, b) => a.sortOrder - b.sortOrder);
    const index = ordered.findIndex((item) => item.section === section);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= ordered.length) {
      return;
    }
    const [moved] = ordered.splice(index, 1);
    ordered.splice(target, 0, moved);
    updateSections(
      selectedCv.id,
      ordered.map((item, position) => ({ ...item, sortOrder: position })),
    );
  };

  const toggleItem = (section: CvSectionName, item: CvContentItem) => {
    if (item.id === null || !selectedCv) {
      return;
    }
    const catalogSection = catalog?.sections.find((entry) => entry.type === section);
    updateSections(
      selectedCv.id,
      draft.map((draftSection) => {
        if (draftSection.section !== section) {
          return draftSection;
        }
        const allIds = draftItemIds(draftSection, catalogSection);
        const checked =
          draftSection.itemIds.length === 0 || draftSection.itemIds.includes(item.id!);
        if (checked) {
          const nextIds = allIds.filter((id) => id !== item.id);
          // Backend treats itemIds=[] with included=true as "all items", so unchecking the last
          // item must disable the section rather than snapping every checkbox back on.
          if (nextIds.length === 0) {
            return { ...draftSection, itemIds: [], included: false };
          }
          return { ...draftSection, itemIds: nextIds };
        }
        const nextIds = [...new Set([...allIds, item.id!])];
        return { ...draftSection, itemIds: nextIds };
      }),
    );
  };

  const isItemChecked = (draftSection: DraftSection, item: CvContentItem): boolean =>
    item.id === null
      ? draftSection.included
      : draftSection.itemIds.length === 0 || draftSection.itemIds.includes(item.id);

  const openAiSummary = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (!selectedCv) {
      return;
    }
    setAiTarget({
      section: 'SUMMARY',
      projectId: null,
      projectName: null,
      currentText: catalog?.summary?.trim() ? catalog.summary : catalog?.headline?.trim() || null,
      trigger: event.currentTarget,
    });
  };

  const openAiProject = (item: CvContentItem, event: React.MouseEvent<HTMLButtonElement>) => {
    if (!selectedCv || item.id === null) {
      return;
    }
    setAiTarget({
      section: 'PROJECT',
      projectId: item.id,
      projectName: item.title ?? 'Dự án',
      currentText: item.description ?? null,
      trigger: event.currentTarget,
    });
  };

  const handleAiAccepted = (acceptedDraft: AiDraft) => {
    setAiTarget(null);
    if (!selectedCv) {
      return;
    }
    const cvId = selectedCv.id;
    setError(null);
    pendingStatusFocusRef.current = true;
    setStatusFocusSeq((seq) => seq + 1);
    setNotice(
      acceptedDraft.section === 'SUMMARY'
        ? 'Đã áp dụng bản AI vào mục Giới thiệu của CV.'
        : 'Đã áp dụng bản AI vào mô tả dự án của CV.',
    );
    void fetchCvCatalog(cvId)
      .then((content) => {
        if (isMountedRef.current) {
          setCatalogState({ cvId, kind: 'ready', content });
        }
      })
      .catch(() => {
        // The notice above still stands; the preview refreshes on the next open.
      });
  };

  if (state.kind === 'loading') {
    return (
      <section className="rj-page rj-stack-lg" aria-busy="true">
        <PageHeader
          headingLevel={1}
          title="CV của tôi"
          subtitle="Dựng CV từ hồ sơ năng lực đã xác thực theo mẫu Rikkei, xuất PDF kèm mã QR tới trang hồ sơ công khai."
        />
        <ListSkeleton variant="card" count={3} label="Đang tải CV của bạn..." />
      </section>
    );
  }

  if (state.kind === 'error') {
    return (
      <section className="rj-page rj-stack-lg">
        <PageHeader
          headingLevel={1}
          title="CV của tôi"
          subtitle="Dựng CV từ hồ sơ năng lực đã xác thực theo mẫu Rikkei, xuất PDF kèm mã QR tới trang hồ sơ công khai."
        />
        <ErrorState
          headingLevel={2}
          message={state.message}
          onRetry={() => {
            setState({ kind: 'loading' });
            void loadInitial();
          }}
        />
      </section>
    );
  }

  return (
    <section className="rj-page rj-stack-lg" aria-label="CV của tôi">
      <PageHeader
        headingLevel={1}
        title="CV của tôi"
        subtitle="Dựng CV từ hồ sơ năng lực đã xác thực theo mẫu Rikkei, xuất PDF kèm mã QR tới trang hồ sơ công khai."
        actions={
          <button
            type="button"
            className="rj-btn rj-btn-primary"
            onClick={() => {
              setCreating((value) => !value);
              setCreateNameError(null);
            }}
            disabled={busy || cvs.length >= MAX_CVS}
            title={cvs.length >= MAX_CVS ? 'Đã đạt giới hạn 5 CV' : undefined}
          >
            <Icon name="sparkles" size={16} aria-hidden />
            <span>Tạo CV mới</span>
          </button>
        }
      />

      {error ? (
        <div
          ref={statusBannerRef}
          tabIndex={-1}
          className="rj-alert rj-alert-danger rj-mb-0"
          role="alert"
        >
          <Icon name="alert-circle" size={16} aria-hidden />
          <span>
            <strong className="rj-error-state-prefix">Lỗi:</strong> {error}
          </span>
        </div>
      ) : null}
      {!error && notice ? (
        <div
          ref={statusBannerRef}
          tabIndex={-1}
          className="rj-alert rj-alert-success rj-mb-0"
          role="status"
          aria-live="polite"
        >
          <Icon name="check-circle" size={16} aria-hidden />
          <span>{notice}</span>
        </div>
      ) : null}

      {creating ? (
        <form
          className="rj-surface-card rj-stack-md"
          onSubmit={handleCreateSubmit}
          noValidate
          aria-label="Tạo CV mới"
        >
          <div className="hs-form-grid">
            <div className="rj-form-group">
              <label htmlFor={createNameId} className="rj-label">
                Tên CV
              </label>
              <input
                id={createNameId}
                ref={createNameInputRef}
                className="rj-input"
                type="text"
                value={newName}
                maxLength={120}
                placeholder="Ví dụ: CV Java Backend"
                aria-invalid={createNameError ? 'true' : undefined}
                aria-describedby={createNameError ? createNameErrorId : undefined}
                onChange={(event) => {
                  const nextVal = event.target.value;
                  setNewName(nextVal);
                  if (createNameError && nextVal.trim()) {
                    setCreateNameError(null);
                  }
                }}
              />
              {createNameError ? (
                <p id={createNameErrorId} className="rj-field-error" role="alert">
                  <Icon name="alert-circle" size={14} aria-hidden />
                  <span>Lỗi: {createNameError}</span>
                </p>
              ) : null}
            </div>

            <div className="rj-form-group">
              <label htmlFor={createPositionId} className="rj-label">
                Vị trí ứng tuyển
              </label>
              <input
                id={createPositionId}
                className="rj-input"
                type="text"
                value={newPosition}
                maxLength={200}
                placeholder="Ví dụ: Java Backend Fresher"
                onChange={(event) => setNewPosition(event.target.value)}
              />
            </div>
          </div>

          <div className="rj-row">
            <button type="submit" className="rj-btn rj-btn-primary" disabled={busy}>
              Tạo CV
            </button>
            <button
              type="button"
              className="rj-btn rj-btn-secondary"
              onClick={handleCancelCreate}
              disabled={busy}
            >
              Huỷ
            </button>
          </div>
        </form>
      ) : null}

      <div
        className={
          panelOpen ? 'rj-split-console hs04-workspace' : 'rj-split-console rj-split-settings-nav'
        }
      >
        <div className="rj-stack-md rj-min-w-0 hs04-side">
          <aside className="rj-surface-card rj-stack-sm" aria-label="Danh sách CV">
            <p className="rj-form-hint rj-tabular-nums">
              {cvs.length}/{MAX_CVS} CV
            </p>
            {cvs.length === 0 ? (
              <EmptyState
                compact
                headingLevel={2}
                icon="file-text"
                title="Bạn chưa có CV nào"
                description="Hãy tạo CV đầu tiên theo vị trí ứng tuyển."
              />
            ) : (
              <ul className="rj-list-reset rj-stack-2">
                {cvs.map((cv) => (
                  <li key={cv.id} className="rj-stack-xs">
                    <button
                      type="button"
                      className={
                        cv.id === selectedId ? 'hs04-cv-chip hs04-cv-chip-active' : 'hs04-cv-chip'
                      }
                      onClick={() => {
                        setSelectedId(cv.id);
                        setEditingMeta(false);
                        setEditNameError(null);
                        setError(null);
                      }}
                      aria-pressed={cv.id === selectedId}
                    >
                      <strong>{cv.name}</strong>
                      <span className="rj-form-hint">{cv.targetPosition || 'Chưa gắn vị trí'}</span>
                    </button>
                    <button
                      type="button"
                      className="hs04-link hs04-link-danger"
                      aria-label={`Xoá ${cv.name}`}
                      onClick={(event) => {
                        deleteTriggerRef.current = event.currentTarget;
                        setPendingDelete(cv);
                      }}
                      disabled={busy}
                    >
                      Xoá
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>

          {selectedCv && panelOpen ? (
            <div id="hs04-content-panel">
              <section className="rj-stack-sm rj-min-w-0" aria-label="Chọn mục cho CV">
                <h3 className="rj-page-header-kicker">Mục trong CV</h3>
                {[...draft]
                  .sort((a, b) => a.sortOrder - b.sortOrder)
                  .map((section, index) => {
                    const catalogSection = catalog?.sections.find(
                      (entry) => entry.type === section.section,
                    );
                    return (
                      <article key={section.section} className="rj-surface-card rj-stack-sm">
                        <header className="rj-row-between">
                          <label className="rj-row hs-checkbox-row">
                            <input
                              type="checkbox"
                              checked={section.included}
                              onChange={() => toggleIncluded(section.section)}
                            />
                            <span>{section.label}</span>
                          </label>
                          <span className="rj-row">
                            {section.section === 'SUMMARY' ? (
                              <button
                                type="button"
                                className="hs04-link"
                                onClick={openAiSummary}
                                disabled={busy || !catalog}
                              >
                                <Icon name="sparkles" size={14} aria-hidden />
                                <span>AI viết giúp</span>
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className="hs04-icon-btn"
                              aria-label={`Đưa ${section.label} lên`}
                              onClick={() => moveSection(section.section, -1)}
                              disabled={index === 0}
                            >
                              <Icon name="arrow-up" size={14} aria-hidden />
                            </button>
                            <button
                              type="button"
                              className="hs04-icon-btn"
                              aria-label={`Đưa ${section.label} xuống`}
                              onClick={() => moveSection(section.section, 1)}
                              disabled={index === draft.length - 1}
                            >
                              <Icon name="arrow-down" size={14} aria-hidden />
                            </button>
                          </span>
                        </header>
                        {section.included ? (
                          catalogStatus === 'loading' ? (
                            <p className="rj-form-hint">Đang tải dữ liệu mục...</p>
                          ) : catalogStatus === 'error' ? (
                            <p className="rj-form-hint">Không tải được dữ liệu mục.</p>
                          ) : catalogSection && catalogSection.items.length > 0 ? (
                            <ul className="rj-list-reset rj-stack-2">
                              {catalogSection.items.map((item) => {
                                const key = itemKey(section.section, item);
                                const meta =
                                  item.score !== null
                                    ? [scoreLabel(item.score), levelLabel(item.level)]
                                        .filter(Boolean)
                                        .join(' · ')
                                    : item.period;
                                return (
                                  <li key={key} className="rj-stack-xs">
                                    <label className="hs04-item">
                                      <input
                                        type="checkbox"
                                        checked={isItemChecked(section, item)}
                                        disabled={item.id === null}
                                        onChange={() => toggleItem(section.section, item)}
                                      />
                                      <span className="rj-stack-xs rj-min-w-0">
                                        <span>{item.title}</span>
                                        <span className="rj-form-hint rj-tabular-nums">
                                          {[item.subtitle, meta].filter(Boolean).join(' — ')}
                                        </span>
                                      </span>
                                      {item.verified ? (
                                        <span className="rj-badge rj-badge-success">
                                          Đã xác thực
                                        </span>
                                      ) : item.details.includes('Tự khai') ? (
                                        <span className="rj-badge rj-badge-neutral">Tự khai</span>
                                      ) : null}
                                    </label>
                                    {section.section === 'PROJECTS' && item.id !== null ? (
                                      <button
                                        type="button"
                                        className="hs04-link"
                                        onClick={(event) => openAiProject(item, event)}
                                        disabled={busy}
                                        aria-label={`AI viết giúp mô tả dự án ${item.title ?? ''}`}
                                      >
                                        <Icon name="sparkles" size={14} aria-hidden />
                                        <span>AI viết giúp</span>
                                      </button>
                                    ) : null}
                                  </li>
                                );
                              })}
                            </ul>
                          ) : (
                            <p className="rj-form-hint">Chưa có dữ liệu cho mục này trong hồ sơ.</p>
                          )
                        ) : null}
                      </article>
                    );
                  })}
              </section>
            </div>
          ) : null}
        </div>

        <div className="rj-stack-md rj-min-w-0">
          {selectedCv ? (
            <>
              <div className="rj-row-between">
                <div>
                  <SectionTitle
                    headingLevel={2}
                    title={selectedCv.name}
                    subtitle={`Mẫu Rikkei · QR: ${selectedCv.publicPath}`}
                    className="rj-mb-0"
                  />
                </div>
                <div className="rj-row">
                  <button
                    type="button"
                    className="rj-btn rj-btn-secondary rj-btn-sm"
                    onClick={() => setPanelOpen((open) => !open)}
                    aria-expanded={panelOpen}
                    aria-controls="hs04-content-panel"
                  >
                    <Icon name="sliders" size={14} aria-hidden />
                    <span>{panelOpen ? 'Ẩn nội dung' : 'Chọn nội dung'}</span>
                  </button>
                  <button
                    type="button"
                    className="rj-btn rj-btn-secondary rj-btn-sm"
                    onClick={openEditMeta}
                    disabled={busy}
                  >
                    <Icon name="pencil" size={14} aria-hidden />
                    <span>Đổi tên / Vị trí</span>
                  </button>
                  <button
                    type="button"
                    className="rj-btn rj-btn-secondary"
                    onClick={handleSaveSelection}
                    disabled={busy || !catalog}
                  >
                    Lưu lựa chọn
                  </button>
                  <button
                    type="button"
                    className="rj-btn rj-btn-primary"
                    onClick={handleDownload}
                    disabled={busy}
                  >
                    <Icon name="download" size={16} aria-hidden />
                    <span>Tải PDF</span>
                  </button>
                </div>
              </div>

              {editingMeta ? (
                <form
                  className="rj-surface-card--inset rj-stack-sm"
                  onSubmit={handleUpdateMetaSubmit}
                  noValidate
                  aria-label="Cập nhật tên và vị trí CV"
                >
                  <div className="hs-form-grid">
                    <div className="rj-form-group">
                      <label htmlFor={editNameId} className="rj-label">
                        Tên CV mới
                      </label>
                      <input
                        id={editNameId}
                        ref={editNameInputRef}
                        className="rj-input"
                        type="text"
                        value={editName}
                        maxLength={120}
                        aria-invalid={editNameError ? 'true' : undefined}
                        aria-describedby={editNameError ? editNameErrorId : undefined}
                        onChange={(event) => {
                          const nextVal = event.target.value;
                          setEditName(nextVal);
                          if (editNameError && nextVal.trim()) {
                            setEditNameError(null);
                          }
                        }}
                      />
                      {editNameError ? (
                        <p id={editNameErrorId} className="rj-field-error" role="alert">
                          <Icon name="alert-circle" size={14} aria-hidden />
                          <span>Lỗi: {editNameError}</span>
                        </p>
                      ) : null}
                    </div>
                    <div className="rj-form-group">
                      <label htmlFor={editPositionId} className="rj-label">
                        Vị trí ứng tuyển mới
                      </label>
                      <input
                        id={editPositionId}
                        className="rj-input"
                        type="text"
                        value={editPosition}
                        maxLength={200}
                        onChange={(event) => setEditPosition(event.target.value)}
                      />
                    </div>
                  </div>
                  <div className="rj-row">
                    <button
                      type="submit"
                      className="rj-btn rj-btn-primary rj-btn-sm"
                      disabled={busy}
                    >
                      Lưu thông tin CV
                    </button>
                    <button
                      type="button"
                      className="rj-btn rj-btn-secondary rj-btn-sm"
                      onClick={cancelEditMeta}
                      disabled={busy}
                    >
                      Huỷ
                    </button>
                  </div>
                </form>
              ) : null}

              <section className="rj-stack-sm rj-min-w-0" aria-label="Xem trước CV">
                <h3 className="rj-page-header-kicker">Xem trước</h3>
                <article className="rj-surface-card rj-stack-md hs04-sheet">
                  <header className="rj-row-start hs04-sheet-head">
                    <BrandMark size={32} />
                    <div className="rj-min-w-0 rj-stack-xs">
                      <p className="rj-section-title-heading">
                        {catalog?.fullName?.trim() || selectedCv.name}
                      </p>
                      <p className="hs04-sheet-position">
                        {selectedCv.targetPosition || 'Hồ sơ năng lực'}
                      </p>
                      <p className="rj-form-hint">
                        {[catalog?.email, catalog?.phone, catalog?.address]
                          .filter((value): value is string => Boolean(value))
                          .join(' · ')}
                      </p>
                    </div>
                  </header>
                  {catalogStatus === 'loading' ? (
                    <p className="rj-form-hint">Đang tải dữ liệu xem trước...</p>
                  ) : catalogStatus === 'error' ? (
                    <p className="rj-form-hint">Không tải được dữ liệu xem trước.</p>
                  ) : previewSections.length === 0 ? (
                    <p className="rj-form-hint">Chọn ít nhất một mục có dữ liệu để xem trước.</p>
                  ) : (
                    previewSections.map((section) => (
                      <section key={section.type} className="rj-stack-2">
                        <h4 className="rj-page-header-kicker rj-mb-0">{section.label}</h4>
                        {section.type === 'SKILLS' ? (
                          <ul className="rj-list-reset rj-stack-2">
                            {section.items.map((item) => (
                              <li
                                key={itemKey(section.type, item)}
                                className="rj-row-between rj-divider-top"
                              >
                                <span className="rj-row">
                                  <span>{item.title}</span>
                                  {item.subtitle ? (
                                    <span className="rj-mono rj-form-hint">{item.subtitle}</span>
                                  ) : null}
                                </span>
                                <span className="rj-row rj-form-hint rj-tabular-nums">
                                  {item.score !== null
                                    ? `${scoreLabel(item.score)}${
                                        item.level ? ` · ${levelLabel(item.level)}` : ''
                                      }`
                                    : ''}
                                  {item.verified ? (
                                    <span className="rj-badge rj-badge-success">Đã xác thực</span>
                                  ) : (
                                    <span className="rj-badge rj-badge-neutral">Tự khai</span>
                                  )}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <ul className="rj-list-reset rj-stack-2">
                            {section.items.map((item) => (
                              <li key={itemKey(section.type, item)}>
                                <span className="rj-row-between">
                                  <span>{item.title || item.subtitle}</span>
                                  {item.period ? (
                                    <span className="rj-form-hint rj-tabular-nums">
                                      {item.period}
                                    </span>
                                  ) : null}
                                </span>
                                {item.subtitle && item.title ? (
                                  <span className="rj-section-title-subtitle">{item.subtitle}</span>
                                ) : null}
                                {item.description ? (
                                  <span className="rj-form-hint">{item.description}</span>
                                ) : null}
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>
                    ))
                  )}
                </article>
              </section>
            </>
          ) : (
            <EmptyState
              headingLevel={2}
              icon="file-text"
              title="Chọn hoặc tạo một CV để bắt đầu"
              description="Tạo bản CV theo từng vị trí ứng tuyển và chọn nội dung từ hồ sơ năng lực."
            />
          )}
        </div>
      </div>

      {aiTarget && selectedCv ? (
        <AiDraftDialog
          cvId={selectedCv.id}
          section={aiTarget.section}
          projectId={aiTarget.projectId}
          projectName={aiTarget.projectName}
          currentText={aiTarget.currentText}
          triggerElement={aiTarget.trigger}
          onClose={() => setAiTarget(null)}
          onAccepted={handleAiAccepted}
        />
      ) : null}

      {pendingDelete !== null ? (
        <DeleteCvDialog
          cv={pendingDelete}
          busy={busy}
          triggerRef={deleteTriggerRef}
          resolveFallbackFocus={resolveDeleteFallbackFocus}
          onCancel={() => setPendingDelete(null)}
          onConfirm={handleDelete}
        />
      ) : null}
    </section>
  );
};

export default MyCvsPage;
