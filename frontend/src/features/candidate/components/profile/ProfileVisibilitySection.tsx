import React, { useCallback, useEffect, useState } from 'react';
import { Icon } from '../../../../shared/components/Icon';
import { ApiError } from '../../../../shared/api/auth';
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
  ProfileVisibilityState,
} from '../../api/visibilityTypes';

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

const VISIBILITY_LABELS: Readonly<Record<ProfileVisibilityState['visibility'], string>> = {
  PRIVATE: 'Riêng tư',
  PENDING: 'Đang chờ duyệt',
  PUBLIC: 'Đã công khai',
  REJECTED: 'Bị trả lại',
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
export const ProfileVisibilitySection: React.FC = () => {
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' });
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (signal?: AbortSignal, page = 1) => {
    try {
      const [state, history] = await Promise.all([
        fetchVisibilityState(signal),
        fetchReviewHistory(signal, page),
      ]);
      if (!signal?.aborted) {
        setLoad({ kind: 'ready', state, history });
      }
    } catch (err: unknown) {
      const message = mapVisibilityError(err);
      if (message && !signal?.aborted) {
        setLoad({ kind: 'error', message });
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      await refresh(controller.signal);
    };
    void run();
    return () => controller.abort();
  }, [refresh]);

  const act = async (action: () => Promise<ProfileVisibilityState>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setConsent(false);
      // Keep the reviewer's current history page instead of snapping back to page 1.
      const page = load.kind === 'ready' ? load.history.page : 1;
      await refresh(undefined, page);
    } catch (err: unknown) {
      setError(mapVisibilityError(err));
      // A conflicting action means this tab's snapshot is stale: resync from the server so the
      // badge and the available buttons stop contradicting each other.
      if (err instanceof ApiError && err.status === 409) {
        const page = load.kind === 'ready' ? load.history.page : 1;
        await refresh(undefined, page);
      }
    } finally {
      setBusy(false);
    }
  };

  const changeHistoryPage = async (page: number) => {
    setBusy(true);
    try {
      await refresh(undefined, page);
    } finally {
      setBusy(false);
    }
  };

  if (load.kind === 'loading') {
    return (
      <section className="hs05-card" aria-busy="true">
        <p className="hs05-muted">Đang tải trạng thái công khai...</p>
      </section>
    );
  }

  if (load.kind === 'error') {
    return (
      <section className="hs05-card" aria-labelledby="hs05-heading">
        <h2 id="hs05-heading" className="hs05-title">
          Công khai hồ sơ
        </h2>
        <p className="hs05-alert" role="alert">
          {load.message}
        </p>
        <button
          type="button"
          className="rj-btn rj-btn-secondary"
          onClick={() => {
            setLoad({ kind: 'loading' });
            void refresh();
          }}
        >
          Thử lại
        </button>
      </section>
    );
  }

  const { state, history } = load;
  const canPublish = state.visibility === 'PRIVATE' || state.visibility === 'REJECTED';
  const canWithdraw = state.visibility === 'PENDING' || state.visibility === 'PUBLIC';

  return (
    <section className="hs05-card" aria-labelledby="hs05-heading">
      <header className="hs05-head">
        <div>
          <h2 id="hs05-heading" className="hs05-title">
            Công khai hồ sơ
          </h2>
          <p className="hs05-muted">
            Nhà tuyển dụng chỉ thấy hồ sơ khi bạn đồng ý công khai và cán bộ đã duyệt.
          </p>
        </div>
        <span className={`hs05-badge hs05-badge-${state.visibility.toLowerCase()}`}>
          {VISIBILITY_LABELS[state.visibility]}
        </span>
      </header>

      {state.visibleToRecruiters ? (
        <p className="hs05-note hs05-note-success" role="status">
          <Icon name="check-circle" size={16} aria-hidden />
          Hồ sơ của bạn đang hiển thị với nhà tuyển dụng.
        </p>
      ) : null}

      {state.visibility === 'PENDING' ? (
        <p className="hs05-note" role="status">
          <Icon name="clock" size={16} aria-hidden />
          Hồ sơ đang chờ cán bộ duyệt. Bạn có thể rút bất cứ lúc nào.
        </p>
      ) : null}

      {state.visibility === 'REJECTED' ? (
        <div className="hs05-note hs05-note-warning" role="alert">
          <p className="hs05-note-title">
            <Icon name="alert-circle" size={16} aria-hidden />
            Hồ sơ đã bị trả lại
          </p>
          <p className="hs05-note-body">
            Lý do: {state.lastRejectionReason ?? 'Cán bộ chưa ghi lý do cụ thể.'}
          </p>
        </div>
      ) : null}

      {canPublish ? (
        <div className="hs05-consent">
          <label htmlFor="hs05-consent" className="hs05-consent-label">
            <input
              id="hs05-consent"
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              disabled={busy}
            />
            Tôi đồng ý công khai hồ sơ, học vấn, kỹ năng, chứng chỉ và portfolio cho nhà tuyển dụng
            xem.
          </label>
        </div>
      ) : null}

      {error ? (
        <p className="hs05-alert" role="alert">
          {error}
        </p>
      ) : null}

      <div className="hs05-actions">
        {canPublish ? (
          <button
            type="button"
            className="rj-btn rj-btn-primary"
            onClick={() => void act(() => publishProfile(consent))}
            disabled={busy || !consent}
            title={consent ? undefined : 'Bạn cần tích đồng ý trước khi gửi duyệt'}
          >
            {state.visibility === 'REJECTED' ? 'Gửi duyệt lại' : 'Gửi duyệt công khai'}
          </button>
        ) : null}
        {canWithdraw ? (
          <button
            type="button"
            className="rj-btn rj-btn-secondary"
            onClick={() => void act(() => withdrawProfile())}
            disabled={busy}
          >
            Rút công khai
          </button>
        ) : null}
      </div>

      <div className="hs05-history">
        <h3 className="hs05-history-title">Lịch sử duyệt</h3>
        {history.totalItems === 0 ? (
          <p className="hs05-muted">Chưa có lần gửi duyệt nào.</p>
        ) : (
          <ul className="hs05-history-list">
            {history.items.map((entry) => (
              <li key={entry.id} className="hs05-history-item">
                <span className="hs05-history-action">{ACTION_LABELS[entry.action]}</span>
                <span className="hs05-history-time">{formatDateTime(entry.createdAt)}</span>
                <span className="hs05-history-actor">Người thực hiện #{entry.actorId}</span>
                {entry.reason ? (
                  <span className="hs05-history-reason">Lý do: {entry.reason}</span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {history.totalPages > 1 ? (
          <nav className="hs05-actions" aria-label="Phân trang lịch sử duyệt">
            <button
              type="button"
              className="rj-btn rj-btn-secondary"
              disabled={busy || history.page <= 1}
              onClick={() => void changeHistoryPage(history.page - 1)}
            >
              Trang trước
            </button>
            <span aria-live="polite">
              Trang {history.page} / {history.totalPages}
            </span>
            <button
              type="button"
              className="rj-btn rj-btn-secondary"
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
