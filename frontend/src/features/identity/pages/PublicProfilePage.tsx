import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { BrandMark } from '../../../shared/components/BrandMark';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { fetchPublicProfile, type PublicProfile } from '../../candidate';
import { InternshipDetailContent } from '../../internship';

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
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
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
              Thực tập IOC
            </h2>
            {state.profile.internships.length === 0 ? (
              <p className="rj-form-hint">Chưa có đợt thực tập nào được xác thực.</p>
            ) : (
              <ul className="rj-list-reset rj-stack-sm">
                {state.profile.internships.map((internship, index) => {
                  const hasFinalScore =
                    internship.finalScore !== null &&
                    internship.finalScore !== undefined &&
                    Number.isFinite(internship.finalScore);
                  const isInProgress = Boolean(internship.inProgress) || !hasFinalScore;
                  const isExpanded = expandedIndex === index;
                  const tasks = Array.isArray(internship.tasks) ? internship.tasks : [];
                  const weeklyTasks = Array.isArray(internship.weeklyAcceptedTasks)
                    ? internship.weeklyAcceptedTasks
                    : [];
                  const mentorComments = Array.isArray(internship.mentorComments)
                    ? internship.mentorComments
                    : [];
                  const acceptedTaskCount =
                    typeof internship.acceptedTaskCount === 'number'
                      ? internship.acceptedTaskCount
                      : tasks.filter((t) => t.acceptedAt != null).length;

                  return (
                    <li
                      key={`${internship.id ?? internship.batchName}-${index}`}
                      className="rj-surface-card--inset rj-stack-sm"
                    >
                      <div className="rj-row-between rj-items-start">
                        <div className="rj-stack-xs rj-min-w-0">
                          <div className="rj-row">
                            <h3 className="rj-role-card-title">{internship.batchName}</h3>
                            {internship.batchId && (
                              <span className="rj-badge rj-badge-neutral rj-mono rj-tabular-nums">
                                {internship.batchId}
                              </span>
                            )}
                          </div>
                          <span className="rj-badge rj-badge-success">
                            <Icon name="badge-check" size={14} aria-hidden />
                            <span>Đã xác thực từ lms-pm</span>
                          </span>
                        </div>

                        <span
                          className={`rj-badge rj-tabular-nums ${hasFinalScore ? 'rj-badge-success' : 'rj-badge-info'}`}
                        >
                          {hasFinalScore
                            ? `Điểm cuối kỳ: ${internship.finalScore!.toFixed(2)}/10`
                            : 'Đang thực tập'}
                        </span>
                      </div>

                      <dl className="rj-spec-dl">
                        {internship.topicName && (
                          <div className="rj-spec-row">
                            <dt>Đề tài</dt>
                            <dd>{internship.topicName}</dd>
                          </div>
                        )}
                        {internship.groupName && (
                          <div className="rj-spec-row">
                            <dt>Nhóm</dt>
                            <dd>{internship.groupName}</dd>
                          </div>
                        )}
                        {internship.period && (
                          <div className="rj-spec-row">
                            <dt>Thời gian</dt>
                            <dd className="rj-tabular-nums">{internship.period}</dd>
                          </div>
                        )}
                        {internship.mentorDisplay && (
                          <div className="rj-spec-row">
                            <dt>Mentor</dt>
                            <dd>{internship.mentorDisplay}</dd>
                          </div>
                        )}
                      </dl>

                      <div className="rj-row-between rj-divider-top">
                        <span className="rj-form-hint rj-tabular-nums">
                          {acceptedTaskCount} task nghiệm thu
                        </span>
                        <button
                          type="button"
                          className="rj-btn rj-btn-secondary rj-btn-sm"
                          aria-expanded={isExpanded}
                          onClick={() => setExpandedIndex(isExpanded ? null : index)}
                        >
                          <Icon name="file-check" size={16} aria-hidden />
                          <span>{isExpanded ? 'Ẩn danh sách task' : 'Xem danh sách task'}</span>
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="rj-divider-top">
                          <InternshipDetailContent
                            detail={{
                              acceptedTaskCount,
                              averageAcceptedScore: internship.averageAcceptedScore ?? null,
                              finalScore: internship.finalScore ?? null,
                              inProgress: isInProgress,
                              weeklyAcceptedTasks: weeklyTasks,
                              tasks,
                              mentorComments,
                            }}
                            subHeadingLevel={4}
                            nestedInWell
                          />
                        </div>
                      )}
                    </li>
                  );
                })}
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
