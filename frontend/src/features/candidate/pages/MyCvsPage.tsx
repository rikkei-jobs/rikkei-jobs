import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../../../shared/components/Icon';
import {
  createCv,
  deleteCv,
  downloadCvPdf,
  fetchCvCatalog,
  fetchMyCvs,
  mapCvError,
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
import '../cv.css';

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'ready'; readonly cvs: readonly Cv[] };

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

export const MyCvsPage: React.FC = () => {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [catalogState, setCatalogState] = useState<{
    readonly cvId: number;
    readonly content: CvContent;
  } | null>(null);
  const [selection, setSelection] = useState<{
    readonly cvId: number;
    readonly sections: readonly DraftSection[];
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPosition, setNewPosition] = useState('');
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);
  const [aiTarget, setAiTarget] = useState<AiDialogTarget | null>(null);
  const catalogAbort = useRef<AbortController | null>(null);

  const load = useCallback(async (signal?: AbortSignal): Promise<readonly Cv[]> => {
    const cvs = await fetchMyCvs(signal);
    if (!signal?.aborted) {
      setState({ kind: 'ready', cvs });
    }
    return cvs;
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      try {
        const cvs = await load(controller.signal);
        if (!controller.signal.aborted) {
          setSelectedId((current) =>
            current !== null && cvs.some((cv) => cv.id === current)
              ? current
              : (cvs[0]?.id ?? null),
          );
        }
      } catch (err: unknown) {
        const message = mapCvError(err);
        if (message && !controller.signal.aborted) {
          setState({ kind: 'error', message });
        }
      }
    };
    void run();
    return () => controller.abort();
  }, [load]);

  const cvs = useMemo(() => (state.kind === 'ready' ? state.cvs : []), [state]);
  const selectedCv = useMemo(
    () => cvs.find((cv) => cv.id === selectedId) ?? null,
    [cvs, selectedId],
  );
  // Catalogue and draft belong to one CV; keeping the id with each value means a stale response
  // or a stale draft is never applied to another CV, and no effect has to clear them.
  const catalog = catalogState && catalogState.cvId === selectedId ? catalogState.content : null;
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
        if (!controller.signal.aborted) {
          setCatalogState({ cvId, content });
        }
      } catch (err: unknown) {
        const message = mapCvError(err);
        if (message && !controller.signal.aborted) {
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
    async (action: () => Promise<unknown>, success?: string) => {
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        await action();
        if (success) {
          setNotice(success);
        }
      } catch (err: unknown) {
        setError(mapCvError(err) || 'Thao tác không thành công. Vui lòng thử lại.');
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  const handleCreate = () => {
    const name = newName.trim();
    if (!name) {
      setError('Vui lòng nhập tên CV.');
      return;
    }
    void runAction(async () => {
      const created = await createCv({
        name,
        targetPosition: newPosition.trim() || null,
      });
      setCreating(false);
      setNewName('');
      setNewPosition('');
      await load();
      setSelectedId(created.id);
      setNotice(`Đã tạo CV “${created.name}”. Chọn mục bên trái rồi tải PDF.`);
    });
  };

  const handleSaveSelection = () => {
    if (!selectedCv) {
      return;
    }
    const payload = [...draft]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((section, index) => ({
        section: section.section,
        itemIds: section.itemIds,
        sortOrder: index,
        included: section.included,
      }));
    void runAction(async () => {
      const saved = await updateCvSections(selectedCv.id, { sections: payload });
      setSelection({ cvId: saved.id, sections: toDraft(saved) });
      await load();
      setNotice('Đã lưu lựa chọn mục của CV.');
    });
  };

  const handleDownload = () => {
    if (!selectedCv) {
      return;
    }
    void runAction(async () => {
      const { blob, filename } = await downloadCvPdf(selectedCv.id);
      const objectUrl = URL.createObjectURL(blob);
      try {
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = filename || `CV-${selectedCv.name}.pdf`;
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
    void runAction(async () => {
      await deleteCv(cv.id);
      setPendingDelete(null);
      const next = await load();
      setSelectedId(next[0]?.id ?? null);
      setNotice(`Đã xoá CV “${cv.name}”.`);
    });
  };

  const toggleIncluded = (section: CvSectionName) => {
    if (!selectedCv) {
      return;
    }
    updateSections(
      selectedCv.id,
      draft.map((item) => (item.section === section ? { ...item, included: !item.included } : item)),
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
    updateSections(selectedCv.id, ordered.map((item, position) => ({ ...item, sortOrder: position })));
  };

  const toggleItem = (section: CvSectionName, item: CvContentItem) => {
    if (item.id === null) {
      return;
    }
    if (!selectedCv) {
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
        const checked = draftSection.itemIds.length === 0 || draftSection.itemIds.includes(item.id!);
        const nextIds = checked
          ? allIds.filter((id) => id !== item.id)
          : [...new Set([...draftItemIds(draftSection, catalogSection), item.id!])];
        return { ...draftSection, itemIds: nextIds };
      }),
    );
  };

  const isItemChecked = (draftSection: DraftSection, item: CvContentItem): boolean =>
    item.id !== null &&
    (draftSection.itemIds.length === 0 || draftSection.itemIds.includes(item.id));

  const openAiSummary = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (!selectedCv) {
      return;
    }
    setAiTarget({
      section: 'SUMMARY',
      projectId: null,
      projectName: null,
      currentText: catalog?.summary ?? null,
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

  const handleAiAccepted = (draft: AiDraft) => {
    setAiTarget(null);
    if (!selectedCv) {
      return;
    }
    const cvId = selectedCv.id;
    setNotice(
      draft.section === 'SUMMARY'
        ? 'Đã áp dụng bản AI vào mục Giới thiệu của CV.'
        : 'Đã áp dụng bản AI vào mô tả dự án của CV.',
    );
    void fetchCvCatalog(cvId)
      .then((content) => setCatalogState({ cvId, content }))
      .catch(() => {
        // The notice above still stands; the preview refreshes on the next open.
      });
  };

  if (state.kind === 'loading') {
    return (
      <section className="hs04-page" aria-busy="true">
        <p className="hs04-empty">Đang tải CV của bạn...</p>
      </section>
    );
  }

  if (state.kind === 'error') {
    return (
      <section className="hs04-page">
        <p className="hs04-alert" role="alert">
          {state.message}
        </p>
        <button
          type="button"
          className="rj-btn rj-btn-secondary"
          onClick={() => {
            setState({ kind: 'loading' });
            void load().catch((err: unknown) => {
              const message = mapCvError(err);
              if (message) {
                setState({ kind: 'error', message });
              }
            });
          }}
        >
          Thử lại
        </button>
      </section>
    );
  }

  return (
    <section className="hs04-page" aria-labelledby="hs04-heading">
      <header className="hs04-head">
        <div>
          <h1 id="hs04-heading" className="hs04-heading">
            CV của tôi
          </h1>
          <p className="hs04-subtitle">
            Dựng CV từ hồ sơ năng lực đã xác thực theo mẫu Rikkei, xuất PDF kèm mã QR tới trang hồ
            sơ công khai.
          </p>
        </div>
        <button
          type="button"
          className="rj-btn rj-btn-primary"
          onClick={() => setCreating((value) => !value)}
          disabled={busy || cvs.length >= MAX_CVS}
          title={cvs.length >= MAX_CVS ? 'Đã đạt giới hạn 5 CV' : undefined}
        >
          <Icon name="sparkles" size={16} aria-hidden />
          Tạo CV mới
        </button>
      </header>

      {error ? (
        <p className="hs04-alert" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="hs04-notice" role="status" aria-live="polite">
          {notice}
        </p>
      ) : null}

      {creating ? (
        <div className="hs04-create">
          <label className="hs04-field">
            <span>Tên CV</span>
            <input
              type="text"
              value={newName}
              maxLength={120}
              placeholder="Ví dụ: CV Java Backend"
              onChange={(event) => setNewName(event.target.value)}
            />
          </label>
          <label className="hs04-field">
            <span>Vị trí ứng tuyển</span>
            <input
              type="text"
              value={newPosition}
              maxLength={200}
              placeholder="Ví dụ: Java Backend Fresher"
              onChange={(event) => setNewPosition(event.target.value)}
            />
          </label>
          <div className="hs04-actions">
            <button
              type="button"
              className="rj-btn rj-btn-primary"
              onClick={handleCreate}
              disabled={busy}
            >
              Tạo CV
            </button>
            <button
              type="button"
              className="rj-btn rj-btn-secondary"
              onClick={() => setCreating(false)}
              disabled={busy}
            >
              Huỷ
            </button>
          </div>
        </div>
      ) : null}

      <div className="hs04-layout">
        <aside className="hs04-list" aria-label="Danh sách CV">
          <p className="hs04-count">
            {cvs.length}/{MAX_CVS} CV
          </p>
          <ul className="hs04-cv-list">
            {cvs.map((cv) => (
              <li key={cv.id}>
                <button
                  type="button"
                  className={
                    cv.id === selectedId ? 'hs04-cv-chip hs04-cv-chip-active' : 'hs04-cv-chip'
                  }
                  onClick={() => {
                    setSelectedId(cv.id);
                    setPendingDelete(null);
                  }}
                  aria-pressed={cv.id === selectedId}
                >
                  <span className="hs04-cv-name">{cv.name}</span>
                  <span className="hs04-cv-position">
                    {cv.targetPosition || 'Chưa gắn vị trí'}
                  </span>
                </button>
                {pendingDelete === cv.id ? (
                  <div className="hs04-confirm">
                    <span>Xoá CV này?</span>
                    <button
                      type="button"
                      className="hs04-link hs04-link-danger"
                      onClick={() => handleDelete(cv)}
                      disabled={busy}
                    >
                      Xác nhận
                    </button>
                    <button
                      type="button"
                      className="hs04-link"
                      onClick={() => setPendingDelete(null)}
                    >
                      Thôi
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="hs04-link"
                    onClick={() => setPendingDelete(cv.id)}
                  >
                    Xoá
                  </button>
                )}
              </li>
            ))}
            {cvs.length === 0 ? (
              <li className="hs04-empty">Bạn chưa có CV nào. Hãy tạo CV đầu tiên.</li>
            ) : null}
          </ul>
        </aside>

        <div className="hs04-builder">
          {selectedCv ? (
            <>
              <div className="hs04-builder-head">
                <div>
                  <h2 className="hs04-cv-title">{selectedCv.name}</h2>
                  <p className="hs04-hint">
                    Mẫu Rikkei · QR: <code>{selectedCv.publicPath}</code>
                  </p>
                </div>
                <div className="hs04-actions">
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
                    Tải PDF
                  </button>
                </div>
              </div>

              <div className="hs04-columns">
                <section className="hs04-sections" aria-label="Chọn mục cho CV">
                  <h3 className="hs04-column-title">Mục trong CV</h3>
                  {[...draft]
                    .sort((a, b) => a.sortOrder - b.sortOrder)
                    .map((section, index) => {
                      const catalogSection = catalog?.sections.find(
                        (entry) => entry.type === section.section,
                      );
                      return (
                        <article key={section.section} className="hs04-section-card">
                          <header className="hs04-section-head">
                            <label className="hs04-toggle">
                              <input
                                type="checkbox"
                                checked={section.included}
                                onChange={() => toggleIncluded(section.section)}
                              />
                              <span>{section.label}</span>
                            </label>
                            <span className="hs04-section-controls">
                              {section.section === 'SUMMARY' ? (
                                <button
                                  type="button"
                                  className="hs04-ai-trigger"
                                  onClick={openAiSummary}
                                >
                                  <Icon name="sparkles" size={14} aria-hidden />
                                  AI viết giúp
                                </button>
                              ) : null}
                              <button
                                type="button"
                                className="hs04-icon-btn"
                                aria-label={`Đưa ${section.label} lên`}
                                onClick={() => moveSection(section.section, -1)}
                                disabled={index === 0}
                              >
                                <Icon name="arrow-left" size={14} aria-hidden />
                              </button>
                              <button
                                type="button"
                                className="hs04-icon-btn"
                                aria-label={`Đưa ${section.label} xuống`}
                                onClick={() => moveSection(section.section, 1)}
                                disabled={index === draft.length - 1}
                              >
                                <Icon name="arrow-right" size={14} aria-hidden />
                              </button>
                            </span>
                          </header>
                          {section.included && catalogSection && catalogSection.items.length > 0 ? (
                            <ul className="hs04-items">
                              {catalogSection.items.map((item) => {
                                const key = itemKey(section.section, item);
                                const meta =
                                  item.score !== null
                                    ? [scoreLabel(item.score), levelLabel(item.level)]
                                        .filter(Boolean)
                                        .join(' · ')
                                    : item.period;
                                return (
                                  <li key={key} className="hs04-item-row">
                                    <label className="hs04-item">
                                      <input
                                        type="checkbox"
                                        checked={isItemChecked(section, item)}
                                        disabled={item.id === null}
                                        onChange={() => toggleItem(section.section, item)}
                                      />
                                      <span className="hs04-item-text">
                                        <span className="hs04-item-title">{item.title}</span>
                                        <span className="hs04-item-sub">
                                          {[item.subtitle, meta].filter(Boolean).join(' — ')}
                                        </span>
                                      </span>
                                      {item.verified ? (
                                        <span className="hs04-tag">Đã xác thực</span>
                                      ) : item.details.includes('Tự khai') ? (
                                        <span className="hs04-tag hs04-tag-self">Tự khai</span>
                                      ) : null}
                                    </label>
                                    {section.section === 'PROJECTS' && item.id !== null ? (
                                      <button
                                        type="button"
                                        className="hs04-ai-trigger hs04-ai-trigger-item"
                                        onClick={(event) => openAiProject(item, event)}
                                        aria-label={`AI viết giúp mô tả dự án ${item.title ?? ''}`}
                                      >
                                        <Icon name="sparkles" size={12} aria-hidden />
                                        AI viết giúp
                                      </button>
                                    ) : null}
                                  </li>
                                );
                              })}
                            </ul>
                          ) : section.included ? (
                            <p className="hs04-hint">Chưa có dữ liệu cho mục này trong hồ sơ.</p>
                          ) : null}
                        </article>
                      );
                    })}
                </section>

                <section className="hs04-preview" aria-label="Xem trước CV">
                  <h3 className="hs04-column-title">Xem trước</h3>
                  <article className="hs04-sheet">
                    <header className="hs04-sheet-head">
                      <span className="hs04-sheet-mark" aria-hidden>
                        <i />
                        <i />
                        <i />
                      </span>
                      <div>
                        <p className="hs04-sheet-name">
                          {catalog?.fullName || selectedCv.name}
                        </p>
                        <p className="hs04-sheet-position">
                          {selectedCv.targetPosition || 'Hồ sơ năng lực'}
                        </p>
                        <p className="hs04-sheet-contact">
                          {[catalog?.email, catalog?.phone, catalog?.address]
                            .filter((value): value is string => Boolean(value))
                            .join(' · ')}
                        </p>
                      </div>
                    </header>
                    {previewSections.length === 0 ? (
                      <p className="hs04-hint">Chọn ít nhất một mục có dữ liệu để xem trước.</p>
                    ) : (
                      previewSections.map((section) => (
                        <section key={section.type} className="hs04-sheet-section">
                          <h4 className="hs04-sheet-label">{section.label}</h4>
                          {section.type === 'SKILLS' ? (
                            <ul className="hs04-sheet-skills">
                              {section.items.map((item) => (
                                <li key={itemKey(section.type, item)}>
                                  <span className="hs04-sheet-item-title">{item.title}</span>
                                  {item.subtitle ? (
                                    <span className="hs04-sheet-code">{item.subtitle}</span>
                                  ) : null}
                                  <span className="hs04-sheet-meta">
                                    {item.score !== null
                                      ? `${scoreLabel(item.score)}${
                                          item.level ? ` · ${levelLabel(item.level)}` : ''
                                        }`
                                      : ''}
                                    {item.details.includes('Tự khai') ? (
                                      <em className="hs04-sheet-self">Tự khai</em>
                                    ) : null}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <ul className="hs04-sheet-items">
                              {section.items.map((item) => (
                                <li key={itemKey(section.type, item)}>
                                  <span className="hs04-sheet-row">
                                    <span className="hs04-sheet-item-title">
                                      {item.title || item.subtitle}
                                    </span>
                                    {item.period ? (
                                      <span className="hs04-sheet-period">{item.period}</span>
                                    ) : null}
                                  </span>
                                  {item.subtitle && item.title ? (
                                    <span className="hs04-sheet-sub">{item.subtitle}</span>
                                  ) : null}
                                  {item.description ? (
                                    <span className="hs04-sheet-desc">{item.description}</span>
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
              </div>
            </>
          ) : (
            <p className="hs04-empty">Chọn hoặc tạo một CV để bắt đầu.</p>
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
    </section>
  );
};

export default MyCvsPage;
