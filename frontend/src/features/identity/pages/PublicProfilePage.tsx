import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { BrandMark } from '../../../shared/components/BrandMark';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { fetchPublicProfile, type PublicProfile } from '../../candidate';

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string; readonly retryable: boolean }
  | { readonly kind: 'ready'; readonly profile: PublicProfile };

const levelLabel = (level: string): string => {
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
      return level;
  }
};

/**
 * HS-04 public profile page reached by scanning the QR on an exported CV. It shows only verified
 * data (verified skill scores and synced IOC internships) and says the profile is not public when
 * the candidate has turned publication off.
 */
export const PublicProfilePage: React.FC = () => {
  const { publicToken } = useParams<{ publicToken: string }>();
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const retryAbortRef = useRef<AbortController | null>(null);

  const loadProfile = useCallback(
    async (signal: AbortSignal) => {
      if (!publicToken) {
        setState({
          kind: 'error',
          message: 'Đường dẫn hồ sơ không hợp lệ.',
          retryable: false,
        });
        return;
      }
      try {
        const profile = await fetchPublicProfile(publicToken, signal);
        if (!signal.aborted) {
          setState({ kind: 'ready', profile });
        }
      } catch (err: unknown) {
        if (signal.aborted) {
          return;
        }
        const status = err instanceof ApiError ? err.status : undefined;
        setState({
          kind: 'error',
          message:
            status === 404
              ? 'Không tìm thấy hồ sơ công khai ứng với mã QR này.'
              : 'Không thể tải hồ sơ. Vui lòng thử lại sau.',
          retryable: status !== 404,
        });
      }
    },
    [publicToken],
  );

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      await loadProfile(controller.signal);
    };
    void run();
    return () => {
      controller.abort();
      retryAbortRef.current?.abort();
    };
  }, [loadProfile]);

  const handleRetry = () => {
    retryAbortRef.current?.abort();
    const controller = new AbortController();
    retryAbortRef.current = controller;
    setState({ kind: 'loading' });
    void loadProfile(controller.signal);
  };

  return (
    <main className="rj-workflow-shell rj-stack-md hs04-public">
      <header className="rj-nav-brand">
        <BrandMark />
        <span>Rikkei Jobs</span>
      </header>

      {state.kind === 'loading' ? (
        <div className="rj-surface-card hs04-public-card" aria-busy="true">
          <ListSkeleton variant="card" count={2} label="Đang tải hồ sơ..." />
        </div>
      ) : null}

      {state.kind === 'error' ? (
        <section className="rj-surface-card rj-stack-sm hs04-public-card">
          <Icon name="alert-circle" size={28} aria-hidden />
          <h1 className="rj-dialog-title">Không mở được hồ sơ</h1>
          <div className="rj-alert rj-alert-danger rj-mb-0" role="alert">
            <Icon name="alert-circle" size={16} aria-hidden />
            <span>
              <strong className="rj-error-state-prefix">Lỗi:</strong> {state.message}
            </span>
          </div>
          {state.retryable ? (
            <div className="rj-row">
              <button type="button" className="rj-btn rj-btn-secondary" onClick={handleRetry}>
                <Icon name="refresh" size={16} aria-hidden />
                <span>Thử lại</span>
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {state.kind === 'ready' && !state.profile.publicVisible ? (
        <section className="rj-surface-card rj-stack-sm hs04-public-card" aria-live="polite">
          <Icon name="eye-off" size={28} aria-hidden />
          <h1 className="rj-dialog-title">Hồ sơ không công khai</h1>
          <p className="rj-section-title-subtitle">
            Ứng viên hiện đã tắt chia sẻ hồ sơ năng lực. Nếu bạn cần xem thông tin, vui lòng liên hệ
            trực tiếp với ứng viên.
          </p>
        </section>
      ) : null}

      {state.kind === 'ready' && state.profile.publicVisible ? (
        <article className="rj-surface-card rj-stack-md hs04-public-card hs04-public-card-wide">
          <header className="rj-row-between rj-items-start hs04-sheet-head">
            <div>
              <h1 className="rj-dialog-title">{state.profile.fullName?.trim() || 'Ứng viên'}</h1>
              {state.profile.headline ? (
                <p className="hs04-sheet-position">{state.profile.headline}</p>
              ) : null}
            </div>
            <span className="rj-badge rj-badge-success">
              <Icon name="shield-check" size={16} aria-hidden />
              <span>Hồ sơ đã xác thực</span>
            </span>
          </header>

          {state.profile.summary ? (
            <p className="rj-section-title-subtitle">{state.profile.summary}</p>
          ) : null}

          <section className="rj-stack-2" aria-labelledby="hs04-public-skills">
            <h2 id="hs04-public-skills" className="rj-page-header-kicker">
              Kỹ năng đã xác thực
            </h2>
            {state.profile.verifiedSkills.length === 0 ? (
              <p className="rj-form-hint">Chưa có kỹ năng nào được xác thực.</p>
            ) : (
              <ul className="rj-list-reset rj-stack-2">
                {state.profile.verifiedSkills.map((skill) => (
                  <li key={skill.code} className="rj-row-between rj-divider-top">
                    <span className="rj-row">
                      <span>{skill.name}</span>
                      <span className="rj-mono rj-form-hint">{skill.code}</span>
                    </span>
                    <span className="rj-tabular-nums">
                      {skill.score} · {levelLabel(skill.level)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rj-stack-2" aria-labelledby="hs04-public-internships">
            <h2 id="hs04-public-internships" className="rj-page-header-kicker">
              Thực tập IOC đã xác thực
            </h2>
            {state.profile.internships.length === 0 ? (
              <p className="rj-form-hint">Chưa có đợt thực tập nào được xác thực.</p>
            ) : (
              <ul className="rj-list-reset rj-stack-2">
                {state.profile.internships.map((internship, index) => (
                  <li key={`${internship.batchName}-${index}`} className="rj-stack-xs">
                    <span>{internship.batchName}</span>
                    <span className="rj-form-hint">
                      {[internship.topicName, internship.groupName, internship.period]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </article>
      ) : null}

      <footer className="rj-form-hint hs04-public-card-wide">
        Hồ sơ năng lực được xác thực bởi Rikkei Jobs · Thông tin hiển thị giới hạn ở dữ liệu đã kiểm
        chứng.
      </footer>
    </main>
  );
};

export default PublicProfilePage;
