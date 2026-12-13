import React, {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import {
  fetchMySkills,
  recomputeMySkills,
  fetchMyCompetency,
  fetchUserCompetency,
  fetchUserBadges,
  type CandidateBadge,
  type OverallCompetency,
  type SkillProfileItem,
} from '../api/skillProfile';
import { GROUP_LABELS, GROUP_ORDER, LEVEL_LABELS, LEVEL_RANGES } from '../skillLabels';
import { SkillItem } from './SkillItem';
import { BadgeStrip } from './BadgeStrip';
import { CandidateEvaluations } from './CandidateEvaluations';
import { AuthContext } from '../../identity/context/authContextDef';
import '../skillProfile.css';
import { CandidateSkillAssessment } from './CandidateSkillAssessment';
import { CandidateInternships } from '../../internship/components/CandidateInternships';

export interface SkillProfilePageProps {
  readonly onLogout?: () => void;
  /** Hide the in-page logout button when the surrounding shell already provides one. */
  readonly showLogout?: boolean;
  /** Target candidate user ID for mentor evaluations; defaults to authenticated user ID. */
  readonly userId?: number;
  /** Optional candidate name for display header. */
  readonly candidateName?: string;
  /** Toggle visibility of mentor evaluations block; defaults to true. */
  readonly showEvaluations?: boolean;
  /** Heading level for the primary section title; defaults to 2 for embedded use. */
  readonly headingLevel?: 1 | 2;
  /** Show the candidate's IOC internship history on the profile. */
  readonly showInternships?: boolean;
}

type ExtrasState = {
  readonly userId: number;
  readonly competency: OverallCompetency | null;
  readonly badges: readonly CandidateBadge[];
  readonly competencyError: boolean;
  readonly badgesError: boolean;
  readonly loading: boolean;
};

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'ready'; readonly items: readonly SkillProfileItem[] };

const EMPTY_EXTRAS: ExtrasState = {
  userId: -1,
  competency: null,
  badges: [],
  competencyError: false,
  badgesError: false,
  loading: true,
};

const groupItems = (items: readonly SkillProfileItem[]) => {
  const groups = new Map<string, SkillProfileItem[]>();

  for (const item of items) {
    const list = groups.get(item.skill.group) ?? [];
    list.push(item);
    groups.set(item.skill.group, list);
  }

  const known = GROUP_ORDER.filter((group) => groups.has(group));
  const extra = [...groups.keys()].filter((group) => !GROUP_ORDER.includes(group));

  return [...known, ...extra].map((group) => ({
    group,
    items: groups.get(group) ?? [],
  }));
};

export const SkillProfilePage: React.FC<SkillProfilePageProps> = ({
  onLogout,
  showLogout = true,
  userId,
  candidateName,
  showEvaluations = true,
  headingLevel = 2,
  showInternships = false,
}) => {
  const authContext = useContext(AuthContext);
  const handleLogout = onLogout ?? authContext?.logout ?? (() => {});

  const resolvedUserId = userId ?? authContext?.user?.id;
  const resolvedCandidateName = candidateName ?? authContext?.user?.fullName;

  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [recomputing, setRecomputing] = useState(false);
  const [recomputeError, setRecomputeError] = useState<string | null>(null);
  const [recomputeErrorSeq, setRecomputeErrorSeq] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const [extrasRetryCount, setExtrasRetryCount] = useState(0);

  const [extras, setExtras] = useState<ExtrasState>(EMPTY_EXTRAS);

  const isMountedRef = useRef(true);
  const recomputeAbortRef = useRef<AbortController | null>(null);
  const recomputeBtnRef = useRef<HTMLButtonElement | null>(null);
  const recomputeRetryBtnRef = useRef<HTMLButtonElement | null>(null);
  const shouldRestoreFocusToRecomputeRef = useRef(false);

  const HeadingTag = headingLevel === 1 ? 'h1' : 'h2';
  const SectionHeadingTag = headingLevel === 1 ? 'h2' : 'h3';

  const describeError = useCallback((err: unknown): string | null => {
    if (err instanceof Error && err.name === 'AbortError') {
      return null;
    }

    return err instanceof ApiError || err instanceof Error
      ? `Không tải được hồ sơ kỹ năng (${err.message})`
      : 'Không thể kết nối đến máy chủ. Vui lòng thử lại.';
  }, []);

  const describeRecomputeError = useCallback((err: unknown): string | null => {
    if (err instanceof Error && err.name === 'AbortError') {
      return null;
    }

    return err instanceof ApiError || err instanceof Error
      ? `Không tính lại được hồ sơ kỹ năng (${err.message})`
      : 'Không thể kết nối đến máy chủ. Vui lòng thử lại.';
  }, []);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
      recomputeAbortRef.current?.abort();
    };
  }, []);

  // Load skill profile.
  useEffect(() => {
    const controller = new AbortController();

    const load = async () => {
      try {
        const items = await fetchMySkills(controller.signal);

        if (!controller.signal.aborted) {
          setState({ kind: 'ready', items });
        }
      } catch (err: unknown) {
        const message = describeError(err);

        if (message && !controller.signal.aborted) {
          setState({ kind: 'error', message });
        }
      }
    };

    void load();

    return () => controller.abort();
  }, [describeError, retryCount]);

  // Load competency and badges for the selected candidate.
  useEffect(() => {
    if (resolvedUserId == null) {
      return;
    }

    const controller = new AbortController();
    const isOwnProfile = authContext?.user?.id === resolvedUserId;

    const loadExtras = async () => {
      const competencyPromise = isOwnProfile
        ? fetchMyCompetency(controller.signal)
        : fetchUserCompetency(resolvedUserId, controller.signal);

      const badgesPromise = fetchUserBadges(resolvedUserId, controller.signal);

      const [competencyResult, badgesResult] = await Promise.allSettled([
        competencyPromise,
        badgesPromise,
      ]);

      if (controller.signal.aborted) {
        return;
      }

      setExtras({
        userId: resolvedUserId,
        competency: competencyResult.status === 'fulfilled' ? competencyResult.value : null,
        badges: badgesResult.status === 'fulfilled' ? badgesResult.value : [],
        competencyError: competencyResult.status === 'rejected',
        badgesError: badgesResult.status === 'rejected',
        loading: false,
      });
    };

    void loadExtras();

    return () => controller.abort();
  }, [resolvedUserId, authContext?.user?.id, extrasRetryCount]);

  // Avoid displaying data belonging to the previous candidate.
  const displayedExtras = useMemo<ExtrasState>(() => {
    if (resolvedUserId == null) {
      return {
        ...EMPTY_EXTRAS,
        loading: false,
      };
    }

    if (extras.userId !== resolvedUserId) {
      return {
        ...EMPTY_EXTRAS,
        userId: resolvedUserId,
        loading: true,
      };
    }

    return extras;
  }, [extras, resolvedUserId]);

  useLayoutEffect(() => {
    if (recomputeErrorSeq > 0 && recomputeError !== null) {
      recomputeRetryBtnRef.current?.focus();
    }
  }, [recomputeErrorSeq, recomputeError]);

  useLayoutEffect(() => {
    if (!recomputing && recomputeError === null && shouldRestoreFocusToRecomputeRef.current) {
      shouldRestoreFocusToRecomputeRef.current = false;
      recomputeBtnRef.current?.focus();
    }
  }, [recomputing, recomputeError]);

  const handleRetry = useCallback(() => {
    setState({ kind: 'loading' });
    setRetryCount((count) => count + 1);
  }, []);

  const recompute = useCallback(
    async (fromRetryButton = false) => {
      if (fromRetryButton) {
        shouldRestoreFocusToRecomputeRef.current = true;
      }

      recomputeAbortRef.current?.abort();

      const controller = new AbortController();
      recomputeAbortRef.current = controller;

      setRecomputing(true);
      setRecomputeError(null);

      try {
        const items = await recomputeMySkills(controller.signal);

        if (!controller.signal.aborted && isMountedRef.current) {
          setState({ kind: 'ready', items });
          setRecomputeError(null);
          setExtrasRetryCount((count) => count + 1);
        }
      } catch (err: unknown) {
        if (controller.signal.aborted || !isMountedRef.current) {
          return;
        }

        const message = describeRecomputeError(err);

        if (message) {
          setRecomputeError(message);
          setRecomputeErrorSeq((seq) => seq + 1);
        }
      } finally {
        if (isMountedRef.current && recomputeAbortRef.current === controller) {
          setRecomputing(false);
        }
      }
    },
    [describeRecomputeError],
  );

  const items = useMemo(() => (state.kind === 'ready' ? state.items : []), [state]);

  const groups = useMemo(() => groupItems(items), [items]);

  const verifiedCount = items.filter((item) => item.verifiedScore !== null).length;

  return (
    <section className="sp-page" aria-labelledby="sp-heading">
      <header className="sp-page-head">
        <div>
          <HeadingTag id="sp-heading" className="sp-heading">
            Hồ sơ năng lực
          </HeadingTag>

          <p className="sp-lead">
            Chỉ số 0 - 100 theo từng kỹ năng, tách rõ phần đã xác thực từ LMS, bài thi, thực tập và
            phần tự khai.
          </p>
        </div>

        {showLogout && (
          <button type="button" className="sp-btn sp-btn-quiet" onClick={() => handleLogout()}>
            <Icon name="log-out" size={18} />
            Đăng xuất
          </button>
        )}
      </header>

      {state.kind === 'loading' && (
        <div
          className="sp-layout"
          role="status"
          aria-busy="true"
          aria-live="polite"
          aria-label="Đang tải hồ sơ kỹ năng"
        >
          <span className="sp-sr-only">Đang tải hồ sơ kỹ năng...</span>

          <div className="sp-main" aria-hidden="true">
            <div className="sp-group">
              <div className="sp-skeleton sp-skeleton-heading" />
              <div className="sp-skeleton sp-skeleton-row" />
              <div className="sp-skeleton sp-skeleton-row" />
              <div className="sp-skeleton sp-skeleton-row" />
            </div>

            <div className="sp-group">
              <div className="sp-skeleton sp-skeleton-heading" />
              <div className="sp-skeleton sp-skeleton-row" />
              <div className="sp-skeleton sp-skeleton-row" />
            </div>
          </div>

          <div className="sp-aside" aria-hidden="true">
            <div className="sp-card sp-skeleton-card">
              <div className="sp-skeleton sp-skeleton-heading" />
              <div className="sp-skeleton sp-skeleton-line" />
              <div className="sp-skeleton sp-skeleton-line" />
              <div className="sp-skeleton sp-skeleton-btn" />
            </div>

            <div className="sp-card sp-skeleton-card">
              <div className="sp-skeleton sp-skeleton-heading" />
              <div className="sp-skeleton sp-skeleton-line" />
              <div className="sp-skeleton sp-skeleton-line" />
            </div>
          </div>
        </div>
      )}

      {state.kind === 'error' && (
        <div className="sp-status sp-status-error sp-status-alert" role="alert">
          <Icon name="alert-circle" size={20} />

          <div className="sp-status-body">
            <p className="sp-status-message">{state.message}</p>

            <button type="button" className="sp-btn" onClick={handleRetry}>
              <Icon name="refresh" size={16} />
              <span>Thử lại</span>
            </button>
          </div>
        </div>
      )}

      {state.kind === 'ready' && (
        <div className="sp-layout">
          <div className="sp-main">
            {groups.length === 0 && (
              <p className="sp-status">
                Chưa có kỹ năng nào. Nhấn &quot;Tính lại từ dữ liệu học tập&quot; để tổng hợp từ kết
                quả học tập.
              </p>
            )}

            {groups.map(({ group, items: groupSkills }) => (
              <section key={group} className="sp-group" aria-labelledby={`sp-group-${group}`}>
                <SectionHeadingTag id={`sp-group-${group}`} className="sp-group-title">
                  {GROUP_LABELS[group] ?? group}
                </SectionHeadingTag>

                <ul className="sp-skill-list">
                  {groupSkills.map((item) => (
                    <SkillItem
                      key={item.skill.code}
                      item={item}
                      headingLevel={headingLevel === 1 ? 3 : 4}
                    />
                  ))}
                </ul>
              </section>
            ))}

            {/* Chỉ hiển thị đánh giá năng lực khi ứng viên xem hồ sơ của chính mình */}
            {authContext?.user?.id != null && resolvedUserId === authContext.user.id && (
              <CandidateSkillAssessment headingLevel={2} />
            )}

            {showEvaluations && (
              <CandidateEvaluations
                userId={authContext?.user?.id === resolvedUserId ? undefined : resolvedUserId}
                candidateName={resolvedCandidateName}
                headingLevel={2}
              />
            )}

            {showInternships && resolvedUserId != null && (
              <CandidateInternships
                userId={authContext?.user?.id === resolvedUserId ? undefined : resolvedUserId}
                candidateName={resolvedCandidateName}
                headingLevel={2}
              />
            )}
          </div>

          <aside className="sp-aside" aria-label="Tóm tắt hồ sơ">
            <section className="sp-card sp-overall-card" aria-labelledby="sp-overall-title">
              <SectionHeadingTag id="sp-overall-title" className="sp-card-title">
                Chỉ số năng lực chung
              </SectionHeadingTag>

              {displayedExtras.competency ? (
                <>
                  <div className="sp-overall-score">
                    {typeof displayedExtras.competency.score === 'number'
                      ? displayedExtras.competency.score.toFixed(2)
                      : '—'}
                    <span>/100</span>
                  </div>

                  <p className="sp-overall-level">
                    {displayedExtras.competency.level
                      ? LEVEL_LABELS[displayedExtras.competency.level]
                      : 'Chưa xác định bậc'}
                  </p>

                  <p className="sp-note">Trung bình các kỹ năng thuộc vị trí mục tiêu.</p>
                </>
              ) : (
                <p className="sp-note" role={displayedExtras.competencyError ? 'alert' : undefined}>
                  {displayedExtras.competencyError
                    ? 'Chưa tải được chỉ số năng lực chung.'
                    : displayedExtras.loading
                      ? 'Đang tải chỉ số năng lực chung...'
                      : 'Chưa có thông tin người dùng để tính chỉ số.'}
                </p>
              )}
            </section>

            {displayedExtras.loading ? (
              <p className="sp-note" role="status">
                Đang tải danh sách huy hiệu...
              </p>
            ) : displayedExtras.badgesError ? (
              <p className="sp-note" role="alert">
                Chưa tải được danh sách huy hiệu.
              </p>
            ) : (
              <BadgeStrip
                badges={displayedExtras.badges}
                headingLevel={headingLevel === 1 ? 2 : 3}
              />
            )}

            <div className="sp-card">
              <SectionHeadingTag className="sp-card-title">Tóm tắt</SectionHeadingTag>

              <dl className="sp-summary">
                <div>
                  <dt>Tổng số kỹ năng</dt>
                  <dd data-testid="summary-total">{items.length}</dd>
                </div>

                <div>
                  <dt>Đã xác thực</dt>
                  <dd data-testid="summary-verified">{verifiedCount}</dd>
                </div>

                <div>
                  <dt>Chỉ tự khai</dt>
                  <dd data-testid="summary-self">{items.length - verifiedCount}</dd>
                </div>
              </dl>

              <button
                ref={recomputeBtnRef}
                type="button"
                className="sp-btn"
                onClick={() => void recompute(false)}
                disabled={recomputing}
              >
                <Icon name="refresh" size={18} />
                {recomputing ? 'Đang tính lại...' : 'Tính lại từ dữ liệu học tập'}
              </button>

              {recomputeError && (
                <div
                  className="sp-status sp-status-error sp-status-alert sp-recompute-alert"
                  role="alert"
                >
                  <Icon name="alert-circle" size={20} />

                  <div className="sp-status-body">
                    <p className="sp-status-message">{recomputeError}</p>

                    <button
                      ref={recomputeRetryBtnRef}
                      type="button"
                      className="sp-btn"
                      onClick={() => void recompute(true)}
                      disabled={recomputing}
                    >
                      <Icon name="refresh" size={16} />
                      <span>Thử lại</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="sp-card">
              <SectionHeadingTag className="sp-card-title">Thang bậc</SectionHeadingTag>

              <ul className="sp-bands">
                {LEVEL_RANGES.map(({ level, range }) => (
                  <li key={level}>
                    <span>{LEVEL_LABELS[level]}</span>
                    <span className="sp-band-range">{range}</span>
                  </li>
                ))}
              </ul>

              <p className="sp-note">
                Chỉ số xác thực là trung bình có trọng số của bằng chứng; bằng chứng cũ hơn 1 năm
                được tính nửa trọng số.
              </p>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
};
