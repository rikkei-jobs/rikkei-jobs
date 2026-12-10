import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Icon } from '../../../shared/components/Icon';
import { RoleHomeLayout } from '../../identity/pages/role-homes/RoleHomeLayout';
import {
  approveStaffProfile,
  editStaffSelfDeclared,
  fetchStaffPreview,
  fetchStaffQueue,
  mapStaffReviewError,
  rejectStaffProfile,
} from '../api/staffProfileReviewApi';
import type {
  StaffProfileEditField,
  StaffProfilePage,
  StaffProfilePreview,
  StaffQueueItem,
} from '../api/staffProfileReviewTypes';
import '../styles/staffProfileReview.css';

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;

const VN_DATE_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function formatDateTime(iso: string | null): string {
  if (!iso) {
    return '—';
  }
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : VN_DATE_TIME.format(date);
}

function isAbort(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

type DialogState =
  | { readonly kind: 'none' }
  | { readonly kind: 'reject' }
  | { readonly kind: 'edit'; readonly field: StaffProfileEditField; readonly skillId?: number };

interface Feedback {
  readonly kind: 'success' | 'error';
  readonly message: string;
}

/** HS-06 staff review queue + recruiter-identical preview with approve/reject/correct actions. */
export const StaffProfileReviewPage: React.FC = () => {
  const searchId = useId();
  const classId = useId();
  const courseId = useId();
  const dialogReasonId = useId();
  const dialogValueId = useId();
  const dialogTitleId = useId();

  const [queue, setQueue] = useState<StaffProfilePage | null>(null);
  const [queueLoading, setQueueLoading] = useState(true);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [classCode, setClassCode] = useState('');
  const [courseName, setCourseName] = useState('');

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [preview, setPreview] = useState<StaffProfilePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [dialog, setDialog] = useState<DialogState>({ kind: 'none' });
  const [dialogReason, setDialogReason] = useState('');
  const [dialogValue, setDialogValue] = useState('');
  const [dialogError, setDialogError] = useState<string | null>(null);

  const queueAbortRef = useRef<AbortController | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const firstReasonRef = useRef<HTMLTextAreaElement | null>(null);
  const declineFocusRef = useRef<HTMLButtonElement | null>(null);

  // Debounced name search (client-side over the current page; server filters by class/course).
  useEffect(() => {
    const timer = window.setTimeout(() => setAppliedQuery(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadQueue = useCallback(
    async (signal?: AbortSignal) => {
      setQueueLoading(true);
      setQueueError(null);
      setPreviewError(null);
      try {
        const data = await fetchStaffQueue(
          {
            page: pageNumber,
            size: PAGE_SIZE,
            q: appliedQuery || undefined,
            classCode: classCode.trim() || undefined,
            courseName: courseName.trim() || undefined,
          },
          signal,
        );
        if (!signal?.aborted) {
          setQueue(data);
          setSelectedId((prev) => prev ?? data.items[0]?.userId ?? null);
        }
      } catch (err: unknown) {
        if (!signal?.aborted && !isAbort(err)) {
          setQueueError(mapStaffReviewError(err) || 'Không tải được hàng chờ duyệt hồ sơ.');
        }
      } finally {
        if (!signal?.aborted) {
          setQueueLoading(false);
        }
      }
    },
    [pageNumber, appliedQuery, classCode, courseName],
  );

  useEffect(() => {
    queueAbortRef.current?.abort();
    const controller = new AbortController();
    queueAbortRef.current = controller;
    const run = async () => {
      await loadQueue(controller.signal);
    };
    void run();
    return () => controller.abort();
  }, [loadQueue]);

  const loadPreview = useCallback(async (userId: number, signal?: AbortSignal) => {
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const data = await fetchStaffPreview(userId, signal);
      if (!signal?.aborted) {
        setPreview(data);
      }
    } catch (err: unknown) {
      if (!signal?.aborted && !isAbort(err)) {
        setPreviewError(mapStaffReviewError(err) || 'Không tải được bản xem trước hồ sơ.');
        setPreview(null);
      }
    } finally {
      if (!signal?.aborted) {
        setPreviewLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (selectedId === null) {
      return undefined;
    }
    previewAbortRef.current?.abort();
    const controller = new AbortController();
    previewAbortRef.current = controller;
    const run = async () => {
      await loadPreview(selectedId, controller.signal);
    };
    void run();
    return () => controller.abort();
  }, [selectedId, loadPreview]);

  const items = useMemo<readonly StaffQueueItem[]>(() => {
    const all = queue?.items ?? [];
    if (!appliedQuery) {
      return all;
    }
    const needle = appliedQuery.toLowerCase();
    return all.filter((item) => (item.fullName ?? '').toLowerCase().includes(needle));
  }, [queue, appliedQuery]);

  const nextAfter = useCallback(
    (currentId: number): number | null => {
      const list = queue?.items ?? [];
      const index = list.findIndex((item) => item.userId === currentId);
      const next = index >= 0 ? list[index + 1] : undefined;
      if (next) {
        return next.userId;
      }
      // Last row of the page: stay on the queue; the refreshed queue picks the new head.
      return list[0]?.userId ?? null;
    },
    [queue],
  );

  const refreshAfterDecision = useCallback(
    async (decidedId: number) => {
      const nextId = nextAfter(decidedId);
      // Move selection first so the preview area never flashes a stale decided profile.
      setPreview(null);
      setSelectedId(nextId);
      await loadQueue();
    },
    [loadQueue, nextAfter],
  );

  const openDialog = (state: DialogState) => {
    setDialog(state);
    setDialogReason('');
    setDialogValue('');
    setDialogError(null);
  };

  useEffect(() => {
    if (dialog.kind !== 'none') {
      firstReasonRef.current?.focus();
    }
  }, [dialog.kind]);

  useEffect(() => {
    if (dialog.kind === 'none') {
      declineFocusRef.current?.focus();
    }
  }, [dialog.kind]);

  const closeDialog = () => setDialog({ kind: 'none' });

  const handleApprove = async () => {
    if (selectedId === null || busy) {
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await approveStaffProfile(selectedId);
      setFeedback({ kind: 'success', message: 'Đã duyệt hồ sơ. Chuyển sang hồ sơ kế tiếp.' });
      await refreshAfterDecision(selectedId);
    } catch (err: unknown) {
      const message = mapStaffReviewError(err);
      setFeedback({ kind: 'error', message: message || 'Duyệt hồ sơ không thành công.' });
      if (err instanceof Object && 'status' in err && (err as { status: number }).status === 409) {
        await loadQueue();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDialogSubmit = async () => {
    if (selectedId === null || busy || dialog.kind === 'none') {
      return;
    }
    const reason = dialogReason.trim();
    if (!reason) {
      setDialogError('Vui lòng nhập lý do.');
      return;
    }
    setBusy(true);
    setDialogError(null);
    try {
      if (dialog.kind === 'reject') {
        await rejectStaffProfile(selectedId, reason);
        setFeedback({ kind: 'success', message: 'Đã trả lại hồ sơ kèm lý do.' });
        closeDialog();
        await refreshAfterDecision(selectedId);
      } else {
        const updated = await editStaffSelfDeclared(selectedId, {
          field: dialog.field,
          value: dialogValue,
          reason,
          ...(dialog.skillId !== undefined ? { skillId: dialog.skillId } : {}),
        });
        setPreview(updated);
        setFeedback({ kind: 'success', message: 'Đã sửa phần tự khai và ghi lịch sử sửa.' });
        closeDialog();
      }
    } catch (err: unknown) {
      setDialogError(mapStaffReviewError(err) || 'Thao tác không thành công. Vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  };

  const dialogTitle =
    dialog.kind === 'reject'
      ? 'Trả lại hồ sơ'
      : dialog.kind === 'edit' && dialog.field === 'HEADLINE'
        ? 'Sửa tiêu đề nghề nghiệp'
        : dialog.kind === 'edit' && dialog.field === 'SELF_SKILL'
          ? 'Sửa điểm tự khai'
          : 'Sửa phần tự khai';

  const dialogHint =
    dialog.kind === 'edit'
      ? 'Chỉ sửa phần ứng viên tự khai; điểm đã xác thực không thay đổi.'
      : 'Hồ sơ sẽ chuyển về trạng thái bị trả lại và ứng viên thấy lý do này.';

  return (
    <RoleHomeLayout
      roleTitle="Nhân viên"
      roleBadgeClass="rj-role-staff"
      roleIcon="briefcase"
      density="dense"
      hideAccountCard
    >
      <section className="rj-stack-lg spr-page" aria-labelledby="spr-heading">
        <header className="rj-page-header">
          <h1 id="spr-heading" className="spr-section-title">
            Duyệt hồ sơ
          </h1>
          <p>
            Hàng chờ hồ sơ chờ duyệt, gửi sớm nhất lên đầu. Xem trước đúng những gì nhà tuyển dụng
            sẽ thấy; thông tin liên hệ luôn bị che.
          </p>
        </header>

        {feedback && (
          <p role="status" className="spr-alert">
            {feedback.message}
          </p>
        )}

        <form
          className="spr-filters"
          aria-label="Lọc hàng chờ duyệt hồ sơ"
          onSubmit={(event) => {
            event.preventDefault();
            setPageNumber(1);
            void loadQueue();
          }}
        >
          <div className="spr-field">
            <label htmlFor={searchId}>Tìm theo tên</label>
            <input
              id={searchId}
              className="spr-input"
              type="search"
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value);
                setPageNumber(1);
              }}
              placeholder="Nhập họ tên ứng viên"
            />
          </div>
          <div className="spr-field">
            <label htmlFor={classId}>Lớp</label>
            <input
              id={classId}
              className="spr-input"
              type="text"
              value={classCode}
              onChange={(event) => {
                setClassCode(event.target.value);
                setPageNumber(1);
              }}
              placeholder="KS25-CNTT1"
            />
          </div>
          <div className="spr-field">
            <label htmlFor={courseId}>Khoá</label>
            <input
              id={courseId}
              className="spr-input"
              type="text"
              value={courseName}
              onChange={(event) => {
                setCourseName(event.target.value);
                setPageNumber(1);
              }}
              placeholder="K25"
            />
          </div>
          <button type="submit" className="spr-btn" disabled={queueLoading}>
            <Icon name="search" size={18} aria-hidden="true" />
            Lọc
          </button>
        </form>

        {queueLoading && (
          <p role="status" aria-busy="true">
            Đang tải hàng chờ duyệt hồ sơ…
          </p>
        )}
        {queueError && (
          <div role="alert" className="spr-alert">
            <p>{queueError}</p>
            <button type="button" className="spr-btn" onClick={() => void loadQueue()}>
              <Icon name="refresh" size={18} aria-hidden="true" />
              Thử lại
            </button>
          </div>
        )}
        {!queueLoading && !queueError && queue && queue.totalItems === 0 && (
          <p role="status">Hàng chờ trống. Chưa có hồ sơ nào đang chờ duyệt.</p>
        )}

        {!queueLoading && !queueError && queue && queue.totalItems > 0 && (
          <div className="spr-table-wrap">
            <table className="spr-table">
              <caption className="spr-section-title">
                Hồ sơ chờ duyệt ({queue.totalItems} hồ sơ)
              </caption>
              <thead>
                <tr>
                  <th scope="col">Ứng viên</th>
                  <th scope="col">Lớp</th>
                  <th scope="col">Khoá</th>
                  <th scope="col">Ngày gửi</th>
                  <th scope="col" className="spr-num">
                    Số lần bị trả lại
                  </th>
                  <th scope="col">Xem trước</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.userId}>
                    <td>{item.fullName ?? `Ứng viên #${item.userId}`}</td>
                    <td>{item.classCode ?? '—'}</td>
                    <td>{item.courseName ?? '—'}</td>
                    <td>{formatDateTime(item.submittedAt)}</td>
                    <td className="spr-num">{item.rejectedTimes}</td>
                    <td>
                      <button
                        type="button"
                        className={
                          item.userId === selectedId
                            ? 'spr-row-button is-selected'
                            : 'spr-row-button'
                        }
                        onClick={() => setSelectedId(item.userId)}
                        aria-pressed={item.userId === selectedId}
                      >
                        Xem hồ sơ
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {queue && queue.totalPages > 1 && (
          <nav aria-label="Phân trang hàng chờ" className="spr-actions">
            <button
              type="button"
              className="spr-btn"
              disabled={pageNumber <= 1 || queueLoading}
              onClick={() => setPageNumber((value) => Math.max(1, value - 1))}
            >
              <Icon name="arrow-left" size={18} aria-hidden="true" />
              Trang trước
            </button>
            <span aria-live="polite">
              Trang {queue.page}/{queue.totalPages}
            </span>
            <button
              type="button"
              className="spr-btn"
              disabled={pageNumber >= queue.totalPages || queueLoading}
              onClick={() => setPageNumber((value) => value + 1)}
            >
              Trang sau
              <Icon name="arrow-right" size={18} aria-hidden="true" />
            </button>
          </nav>
        )}

        <section aria-labelledby="spr-preview-heading">
          <h2 id="spr-preview-heading" className="spr-section-title">
            Xem trước như nhà tuyển dụng
          </h2>
          {selectedId === null && <p>Chọn một hồ sơ trong hàng chờ để xem trước.</p>}
          {previewLoading && (
            <p role="status" aria-busy="true">
              Đang tải bản xem trước…
            </p>
          )}
          {previewError && (
            <div role="alert" className="spr-alert">
              <p>{previewError}</p>
              <button
                type="button"
                className="spr-btn"
                onClick={() => selectedId !== null && void loadPreview(selectedId)}
              >
                <Icon name="refresh" size={18} aria-hidden="true" />
                Thử lại
              </button>
            </div>
          )}
          {!previewLoading && !previewError && preview && preview.userId === selectedId && (
            <div className="spr-preview-grid">
              <div>
                <h3 className="spr-section-title">{preview.fullName ?? '—'}</h3>
                <dl className="spr-meta-list">
                  <dt>Tiêu đề</dt>
                  <dd>{preview.headline ?? '—'}</dd>
                  <dt>Giới thiệu</dt>
                  <dd>{preview.summary ?? '—'}</dd>
                  <dt>Lớp / Khoá</dt>
                  <dd>
                    {preview.classCode ?? '—'} / {preview.courseName ?? '—'}
                  </dd>
                  <dt>Hệ đào tạo</dt>
                  <dd>{preview.program ?? '—'}</dd>
                  <dt>Trạng thái</dt>
                  <dd>{preview.visibility}</dd>
                  <dt>Ngày gửi duyệt</dt>
                  <dd>{formatDateTime(preview.submittedAt)}</dd>
                  <dt>Số lần bị trả lại</dt>
                  <dd>{preview.rejectedTimes}</dd>
                  <dt>Liên hệ</dt>
                  <dd>Đã che theo quy tắc bảo vệ thông tin liên hệ</dd>
                </dl>

                <div className="spr-actions" style={{ marginTop: 16 }}>
                  <button
                    type="button"
                    className="spr-btn spr-btn--primary"
                    disabled={busy || preview.visibility !== 'PENDING'}
                    onClick={() => void handleApprove()}
                  >
                    <Icon name="check" size={18} aria-hidden="true" />
                    Duyệt hồ sơ
                  </button>
                  <button
                    type="button"
                    className="spr-btn spr-btn--danger"
                    disabled={busy || preview.visibility !== 'PENDING'}
                    onClick={() => openDialog({ kind: 'reject' })}
                  >
                    <Icon name="x" size={18} aria-hidden="true" />
                    Trả lại hồ sơ
                  </button>
                </div>

                <div className="spr-actions" style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="spr-btn"
                    disabled={busy}
                    onClick={() => openDialog({ kind: 'edit', field: 'HEADLINE' })}
                  >
                    <Icon name="pencil" size={18} aria-hidden="true" />
                    Sửa tiêu đề tự khai
                  </button>
                  <button
                    type="button"
                    className="spr-btn"
                    disabled={busy}
                    onClick={() => openDialog({ kind: 'edit', field: 'SUMMARY' })}
                  >
                    <Icon name="pencil" size={18} aria-hidden="true" />
                    Sửa giới thiệu tự khai
                  </button>
                </div>

                {preview.edits.length > 0 && (
                  <>
                    <h3 className="spr-section-title" style={{ marginTop: 20 }}>
                      Lịch sử sửa phần tự khai
                    </h3>
                    <ul className="spr-skill-list">
                      {preview.edits.map((edit) => (
                        <li key={edit.id} className="spr-skill-row">
                          <span>
                            {edit.field}: {edit.oldValue ?? '—'} → {edit.newValue ?? '—'} (
                            {edit.reason})
                          </span>
                          <span>{formatDateTime(edit.createdAt)}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>

              <div>
                <h3 className="spr-section-title">Kỹ năng</h3>
                {preview.skills.length === 0 ? (
                  <p>Ứng viên chưa có kỹ năng nào.</p>
                ) : (
                  <ul className="spr-skill-list">
                    {preview.skills.map((item) => (
                      <li key={item.skill.id} className="spr-skill-row">
                        <span>
                          {item.skill.name} ({item.skill.code})
                          {item.verifiedScore !== null
                            ? ` · Đã xác thực: ${item.verifiedScore}`
                            : ' · Chưa xác thực'}
                          {item.selfScore !== null ? ` · Tự khai: ${item.selfScore}` : ''}
                        </span>
                        {item.selfScore !== null && (
                          <button
                            type="button"
                            className="spr-btn"
                            disabled={busy}
                            onClick={() =>
                              openDialog({
                                kind: 'edit',
                                field: 'SELF_SKILL',
                                skillId: item.skill.id,
                              })
                            }
                          >
                            <Icon name="pencil" size={16} aria-hidden="true" />
                            Sửa tự khai
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                <h3 className="spr-section-title" style={{ marginTop: 20 }}>
                  Học vấn
                </h3>
                {preview.educations.length === 0 ? (
                  <p>Chưa có thông tin học vấn.</p>
                ) : (
                  <ul className="spr-skill-list">
                    {preview.educations.map((edu) => (
                      <li key={edu.id} className="spr-skill-row">
                        <span>
                          {edu.school}
                          {edu.major ? ` · ${edu.major}` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                <h3 className="spr-section-title" style={{ marginTop: 20 }}>
                  Chứng chỉ
                </h3>
                {preview.certificates.length === 0 ? (
                  <p>Chưa có chứng chỉ.</p>
                ) : (
                  <ul className="spr-skill-list">
                    {preview.certificates.map((cert) => (
                      <li key={cert.id} className="spr-skill-row">
                        <span>
                          {cert.name}
                          {cert.issuer ? ` · ${cert.issuer}` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </section>
      </section>

      {dialog.kind !== 'none' && (
        <div className="spr-dialog-backdrop">
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={dialogTitleId}
            className="spr-dialog"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                closeDialog();
              }
            }}
          >
            <h2 id={dialogTitleId}>{dialogTitle}</h2>
            <p>{dialogHint}</p>
            {dialog.kind === 'edit' && (
              <div className="spr-field" style={{ marginBottom: 12 }}>
                <label htmlFor={dialogValueId}>
                  Nội dung mới
                  {dialog.field === 'SELF_SKILL' ? ' (điểm 0–100)' : ''}
                </label>
                <textarea
                  id={dialogValueId}
                  className="spr-textarea"
                  value={dialogValue}
                  onChange={(event) => setDialogValue(event.target.value)}
                  placeholder={
                    dialog.field === 'SELF_SKILL' ? 'Nhập điểm tự khai 0 đến 100' : 'Nhập nội dung mới'
                  }
                />
              </div>
            )}
            <div className="spr-field" style={{ marginBottom: 12 }}>
              <label htmlFor={dialogReasonId}>
                Lý do <span aria-hidden="true">*</span>
              </label>
              <textarea
                id={dialogReasonId}
                ref={firstReasonRef}
                className="spr-textarea"
                value={dialogReason}
                onChange={(event) => setDialogReason(event.target.value)}
                aria-describedby={dialog.kind === 'reject' ? undefined : dialogReasonId}
                placeholder="Nhập lý do bắt buộc"
              />
              {dialogError && (
                <p role="alert" className="spr-alert">
                  {dialogError}
                </p>
              )}
            </div>
            <div className="spr-actions">
              <button
                type="button"
                className="spr-btn spr-btn--primary"
                disabled={busy}
                onClick={() => void handleDialogSubmit()}
              >
                <Icon name="check" size={18} aria-hidden="true" />
                Xác nhận
              </button>
              <button
                type="button"
                className="spr-btn"
                disabled={busy}
                ref={declineFocusRef}
                onClick={closeDialog}
              >
                <Icon name="x" size={18} aria-hidden="true" />
                Hủy
              </button>
            </div>
          </div>
        </div>
      )}
    </RoleHomeLayout>
  );
};

export default StaffProfileReviewPage;
