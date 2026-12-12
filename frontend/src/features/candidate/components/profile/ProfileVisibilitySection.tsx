import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../../../../shared/api/auth';
import { ErrorState } from '../../../../shared/components/ErrorState';
import { Icon } from '../../../../shared/components/Icon';
import { ListSkeleton } from '../../../../shared/components/ListSkeleton';
import { SectionTitle } from '../../../../shared/components/SectionTitle';
import {
  fetchReviewHistory,
  fetchVisibilityState,
  mapVisibilityError,
  publishProfile,
  withdrawProfile,
} from '../../api/visibilityApi';
import type {
  ProfileReviewEntry,
  ProfileReviewPage,
  ProfileVisibility,
  ProfileVisibilityState,
} from '../../api/visibilityTypes';

export interface ProfileVisibilitySectionProps {
  readonly onVisibilityChange?: (state: ProfileVisibilityState | null) => void;
}

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string }
  | {
      readonly kind: 'ready';
      readonly state: ProfileVisibilityState;
      readonly history: ProfileReviewPage;
    };

const ACTION_LABELS: Readonly<Record<ProfileReviewEntry['action'], string>> = {
  SUBMIT: 'Gửi duyệt',
  APPROVE: 'Cán bộ duyệt',
  REJECT: 'Cán bộ trả lại',
  WITHDRAW: 'Ứng viên rút',
};

const VISIBILITY_LABELS: Readonly<Record<ProfileVisibility, string>> = {
  PRIVATE: 'Riêng tư',
  PENDING: 'Đang chờ duyệt',
  PUBLIC: 'Đã công khai',
  REJECTED: 'Bị trả lại',
};

const VISIBILITY_BADGE_CLASSES: Readonly<Record<ProfileVisibility, string>> = {
  PRIVATE: 'rj-badge rj-badge-neutral',
  PENDING: 'rj-badge rj-badge-warning',
  PUBLIC: 'rj-badge rj-badge-success',
  REJECTED: 'rj-badge rj-badge-error',
};

const formatDateTime = (iso: string | null): string => {
  if (!iso) {
    return '—';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date);
};

/** HS-05 "Công khai hồ sơ" block: state, consent, publish/withdraw and the review history. */
export const ProfileVisibilitySection: React.FC<ProfileVisibilitySectionProps> = ({
  onVisibilityChange,
}) => {
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' });
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onVisibilityChangeRef = useRef(onVisibilityChange);
  const statusBannerRef = useRef<HTMLDivElement | null>(null);
  const activeControllerRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const shouldRestoreFocusRef = useRef(false);
  const inFlightRef = useRef(false);

  useEffect(() => {
    onVisibilityChangeRef.current = onVisibilityChange;
  }, [onVisibilityChange]);

  useEffect(() => {
    onVisibilityChangeRef.current?.(load.kind === 'ready' ? load.state : null);
    if (shouldRestoreFocusRef.current && load.kind === 'ready') {
      shouldRestoreFocusRef.current = false;
      statusBannerRef.current?.focus();
    }
  }, [load]);

  const startRequest = useCallback((externalSignal?: AbortSignal) => {
    activeControllerRef.current?.abort();
    const controller = new AbortController();
    activeControllerRef.current = controller;
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener('abort', () => controller.abort(), { once: true });
      }
    }
    const seq = ++requestSeqRef.current;
    return { controller, seq };
  }, []);

  const fetchReadySnapshot = useCallback(async (signal: AbortSignal, page: number) => {
    const [state, history] = await Promise.all([
      fetchVisibilityState(signal),
      fetchReviewHistory(signal, page),
    ]);
    return { state, history };
  }, []);

  const refresh = useCallback(
    async (externalSignal?: AbortSignal, page = 1) => {
      const { controller, seq } = startRequest(externalSignal);
      try {
        const { state, history } = await fetchReadySnapshot(controller.signal, page);
        if (!controller.signal.aborted && seq === requestSeqRef.current) {
          setLoad({ kind: 'ready', state, history });
        }
      } catch (err: unknown) {
        const message = mapVisibilityError(err);
        if (message && !controller.signal.aborted && seq === requestSeqRef.current) {
          setLoad({ kind: 'error', message });
        }
      }
    },
    [fetchReadySnapshot, startRequest],
  );

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      await refresh(controller.signal);
    };
    void run();
    return () => {
      controller.abort();
      activeControllerRef.current?.abort();
      inFlightRef.current = false;
    };
  }, [refresh]);

  const act = async (action: (signal: AbortSignal) => Promise<ProfileVisibilityState>) => {
    // Guard synchronously so rapid double-clicks before React commits disabled={busy} cannot fire twice.
    if (inFlightRef.current) {
      return;
    }
    inFlightRef.current = true;
    const { controller, seq } = startRequest();
    setBusy(true);
    setError(null);
    const currentPage = load.kind === 'ready' ? load.history.page : 1;
    try {
      await action(controller.signal);
      if (controller.signal.aborted || seq !== requestSeqRef.current) {
        return;
      }
      setConsent(false);
      // Move focus intentionally to the updated status banner once the clicked button unmounts.
      shouldRestoreFocusRef.current = true;
      // Keep the reviewer's current history page instead of snapping back to page 1.
      const { state, history } = await fetchReadySnapshot(controller.signal, currentPage);
      if (!controller.signal.aborted && seq === requestSeqRef.current) {
        setLoad({ kind: 'ready', state, history });
      }
    } catch (err: unknown) {
      if (controller.signal.aborted || seq !== requestSeqRef.current) {
        return;
      }
      const message = mapVisibilityError(err);
      if (message) {
        setError(message);
      }
      // A conflicting action means this tab's snapshot is stale: resync from the server so the
      // badge and the available buttons stop contradicting each other.
      if (err instanceof ApiError && err.status === 409) {
        try {
          const { state, history } = await fetchReadySnapshot(controller.signal, currentPage);
          if (!controller.signal.aborted && seq === requestSeqRef.current) {
            setLoad({ kind: 'ready', state, history });
          }
        } catch (resyncErr: unknown) {
          const resyncMsg = mapVisibilityError(resyncErr);
          if (resyncMsg && !controller.signal.aborted && seq === requestSeqRef.current) {
            setLoad({ kind: 'error', message: resyncMsg });
          }
        }
      }
    } finally {
      inFlightRef.current = false;
      if (!controller.signal.aborted && seq === requestSeqRef.current) {
        setBusy(false);
      }
    }
  };

  const changeHistoryPage = async (page: number) => {
    if (load.kind !== 'ready' || inFlightRef.current) {
      return;
    }
    inFlightRef.current = true;
    const { controller, seq } = startRequest();
    setBusy(true);
    setError(null);
    try {
      const history = await fetchReviewHistory(controller.signal, page);
      if (!controller.signal.aborted && seq === requestSeqRef.current) {
        setLoad((current) => (current.kind === 'ready' ? { ...current, history } : current));
      }
    } catch (err: unknown) {
      const message = mapVisibilityError(err);
      if (message && !controller.signal.aborted && seq === requestSeqRef.current) {
        // Keep the loaded visibility state intact and surface pagination failures inline.
        setError(message);
      }
    } finally {
      inFlightRef.current = false;
      if (!controller.signal.aborted && seq === requestSeqRef.current) {
        setBusy(false);
      }
    }
  };

  if (load.kind === 'loading') {
    return (
      <section
        className="rj-surface-card rj-stack-md"
        aria-labelledby="hs05-heading"
        aria-busy="true"
      >
        <SectionTitle id="hs05-heading" title="Công khai hồ sơ" headingLevel={2} />
        <ListSkeleton variant="card" count={1} label="Đang tải trạng thái công khai..." />
      </section>
    );
  }

  if (load.kind === 'error') {
    return (
      <section className="rj-surface-card rj-stack-md" aria-labelledby="hs05-heading">
        <SectionTitle id="hs05-heading" title="Công khai hồ sơ" headingLevel={2} />
        <ErrorState
          headingLevel="none"
          message={load.message}
          onRetry={() => {
            setLoad({ kind: 'loading' });
            void refresh();
          }}
        />
      </section>
    );
  }

  const { state, history } = load;
  const canPublish = state.visibility === 'PRIVATE' || state.visibility === 'REJECTED';
  const canWithdraw = state.visibility === 'PENDING' || state.visibility === 'PUBLIC';

  return (
    <section className="rj-surface-card rj-stack-md" aria-labelledby="hs05-heading">
      <SectionTitle
        id="hs05-heading"
        title="Công khai hồ sơ"
        subtitle="Nhà tuyển dụng chỉ thấy hồ sơ khi bạn đồng ý công khai và cán bộ đã duyệt."
        headingLevel={2}
        className="rj-mb-0"
        actions={
          <span className={VISIBILITY_BADGE_CLASSES[state.visibility]}>
            {VISIBILITY_LABELS[state.visibility]}
          </span>
        }
      />

      {state.visibleToRecruiters ? (
        <div
          ref={statusBannerRef}
          tabIndex={-1}
          className="rj-alert rj-alert-success rj-mb-0"
          role="status"
        >
          <Icon name="check-circle" size={16} aria-hidden />
          <span>Hồ sơ của bạn đang hiển thị với nhà tuyển dụng.</span>
        </div>
      ) : state.visibility === 'PENDING' ? (
        <div
          ref={statusBannerRef}
          tabIndex={-1}
          className="rj-alert rj-alert-info rj-mb-0"
          role="status"
        >
          <Icon name="clock" size={16} aria-hidden />
          <span>Hồ sơ đang chờ cán bộ duyệt. Bạn có thể rút bất cứ lúc nào.</span>
        </div>
      ) : state.visibility === 'REJECTED' ? (
        <div
          ref={statusBannerRef}
          tabIndex={-1}
          className="rj-alert rj-alert-warning rj-mb-0"
          role="alert"
        >
          <Icon name="alert-circle" size={16} aria-hidden />
          <div className="rj-stack-xs rj-flex-1 rj-min-w-0">
            <p className="hs05-note-title">Hồ sơ đã bị trả lại</p>
            <p className="hs05-note-body">
              Lý do: {state.lastRejectionReason ?? 'Cán bộ chưa ghi lý do cụ thể.'}
            </p>
          </div>
        </div>
      ) : (
        <div
          ref={statusBannerRef}
          tabIndex={-1}
          className="rj-alert rj-alert-info rj-mb-0"
          role="status"
        >
          <Icon name="info" size={16} aria-hidden />
          <span>Hồ sơ đang ở chế độ riêng tư và chưa hiển thị với nhà tuyển dụng.</span>
        </div>
      )}

      {canPublish ? (
        <div className="rj-stack-xs">
          <label htmlFor="hs05-consent" className="rj-row-start hs-checkbox-row hs05-consent-label">
            <input
              id="hs05-consent"
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              disabled={busy}
            />
            <span>
              Tôi đồng ý công khai hồ sơ, học vấn, kỹ năng, chứng chỉ và portfolio cho nhà tuyển
              dụng xem.
            </span>
          </label>
          {!consent ? (
            <p id="hs05-consent-hint" className="rj-form-hint rj-mb-0">
              Bạn cần tích đồng ý trước khi gửi duyệt.
            </p>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <div className="rj-alert rj-alert-danger rj-mb-0" role="alert">
          <Icon name="alert-circle" size={16} aria-hidden />
          <span>
            <span className="rj-error-state-prefix">Lỗi:</span> {error}
          </span>
        </div>
      ) : null}

      <div className="rj-row">
        {canPublish ? (
          <button
            type="button"
            className="rj-btn rj-btn-primary"
            onClick={() => void act((signal) => publishProfile(consent, signal))}
            disabled={busy || !consent}
            aria-describedby={!consent ? 'hs05-consent-hint' : undefined}
          >
            {state.visibility === 'REJECTED' ? 'Gửi duyệt lại' : 'Gửi duyệt công khai'}
          </button>
        ) : null}
        {canWithdraw ? (
          <button
            type="button"
            className="rj-btn rj-btn-secondary"
            onClick={() => void act((signal) => withdrawProfile(signal))}
            disabled={busy}
          >
            Rút công khai
          </button>
        ) : null}
      </div>

      <div className="rj-divider-top rj-stack-sm">
        <h3 className="hs05-history-title">Lịch sử duyệt</h3>
        {history.totalItems === 0 ? (
          <p className="rj-form-hint rj-mb-0">Chưa có lần gửi duyệt nào.</p>
        ) : history.items.length === 0 ? (
          <div className="rj-alert rj-alert-info rj-mb-0" role="status">
            <Icon name="info" size={16} aria-hidden />
            <div className="rj-row-between rj-flex-1 rj-min-w-0">
              <span>Trang này không có dữ liệu lịch sử duyệt.</span>
              <button
                type="button"
                className="rj-btn rj-btn-secondary rj-btn-sm"
                disabled={busy}
                onClick={() => void changeHistoryPage(1)}
              >
                Về trang 1
              </button>
            </div>
          </div>
        ) : (
          <ul className="rj-list-reset rj-stack-2">
            {history.items.map((entry) => (
              <li key={entry.id} className="rj-surface-card--inset hs05-history-item">
                <span className="hs05-history-action">{ACTION_LABELS[entry.action]}</span>
                <span className="hs05-history-meta rj-tabular-nums">
                  {formatDateTime(entry.createdAt)}
                </span>
                <span className="hs05-history-meta rj-tabular-nums">
                  Người thực hiện #{entry.actorId}
                </span>
                {entry.reason ? (
                  <span className="hs05-history-reason">Lý do: {entry.reason}</span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {history.totalPages > 1 || history.page > 1 ? (
          <nav className="rj-row" aria-label="Phân trang lịch sử duyệt">
            <button
              type="button"
              className="rj-btn rj-btn-secondary rj-btn-sm"
              disabled={busy || history.page <= 1}
              onClick={() => void changeHistoryPage(history.page - 1)}
            >
              Trang trước
            </button>
            <span className="rj-form-hint rj-tabular-nums rj-mb-0" aria-live="polite">
              Trang {history.page} / {history.totalPages}
            </span>
            <button
              type="button"
              className="rj-btn rj-btn-secondary rj-btn-sm"
              disabled={busy || history.page >= history.totalPages}
              onClick={() => void changeHistoryPage(history.page + 1)}
            >
              Trang sau
            </button>
          </nav>
        ) : null}
      </div>
    </section>
  );
};
