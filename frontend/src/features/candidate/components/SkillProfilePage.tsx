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
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import {
  fetchMyCompetency,
  fetchMySkills,
  fetchUserBadges,
  fetchUserCompetency,
  fetchUserSkills,
  recomputeMySkills,
  type CandidateBadge,
  type OverallCompetency,
  type SkillEvidence,
  type SkillLevel,
  type SkillProfileItem,
} from '../api/skillProfile';
import { GROUP_LABELS, GROUP_ORDER, LEVEL_LABELS, LEVEL_RANGES } from '../skillLabels';
import { BadgeStrip } from './BadgeStrip';
import { DataReportDialog } from './DataReportDialog';
import { MyDataReportsSection } from './MyDataReportsSection';
import { SkillItem } from './SkillItem';
import { CandidateEvaluations } from './CandidateEvaluations';
import { AuthContext } from '../../identity/context/authContextDef';
import { CandidateSkillAssessment } from './CandidateSkillAssessment';
import { CandidateInternships } from '../../internship';
import '../skillProfile.css';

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

const LEVEL_BADGE_CLASS: Readonly<Record<SkillLevel, string>> = {
  BASIC: 'rj-badge-neutral',
  INTERMEDIATE: 'rj-badge-warning',
  ADVANCED: 'rj-badge-info',
  EXPERT: 'rj-badge-success',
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
  return [...known, ...extra].map((group) => ({ group, items: groups.get(group) ?? [] }));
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
  const isAuthenticated = Boolean(authContext?.isAuthenticated || authContext?.user?.id != null);
  const isOwnProfile =
    userId == null || (authContext?.user?.id != null && userId === authContext.user.id);
  const shouldLoadExtras = (isAuthenticated || userId != null) && resolvedUserId != null;

  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [recomputing, setRecomputing] = useState(false);
  const [recomputeError, setRecomputeError] = useState<string | null>(null);
  const [recomputeErrorSeq, setRecomputeErrorSeq] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const [extrasRetryCount, setExtrasRetryCount] = useState(0);
  const [extras, setExtras] = useState<ExtrasState>(EMPTY_EXTRAS);
  const [reportEvidence, setReportEvidence] = useState<SkillEvidence | null>(null);
  const [reportsReloadNonce, setReportsReloadNonce] = useState(0);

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

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setState({ kind: 'loading' });
      try {
        const items =
          isOwnProfile || resolvedUserId == null
            ? await fetchMySkills(controller.signal)
            : await fetchUserSkills(resolvedUserId, controller.signal);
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
  }, [describeError, isOwnProfile, resolvedUserId, retryCount]);

  // Fetch competency and badges only when authenticated or when an explicit userId prop is provided.
  useEffect(() => {
    if (!shouldLoadExtras || resolvedUserId == null) {
      return;
    }

    const controller = new AbortController();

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

      const rawCompetency = competencyResult.status === 'fulfilled' ? competencyResult.value : null;
      const normalizedCompetency: OverallCompetency | null =
        rawCompetency &&
        typeof rawCompetency === 'object' &&
        !Array.isArray(rawCompetency) &&
        ('score' in rawCompetency || 'level' in rawCompetency)
          ? {
              score:
                typeof rawCompetency.score === 'number' && Number.isFinite(rawCompetency.score)
                  ? rawCompetency.score
                  : null,
              level: rawCompetency.level ?? null,
            }
          : null;
      const rawBadges = badgesResult.status === 'fulfilled' ? badgesResult.value : [];

      setExtras({
        userId: resolvedUserId,
        competency: normalizedCompetency,
        badges: Array.isArray(rawBadges) ? rawBadges : [],
        competencyError: competencyResult.status === 'rejected',
        badgesError: badgesResult.status === 'rejected',
        loading: false,
      });
    };

    void loadExtras();
    return () => controller.abort();
  }, [shouldLoadExtras, isOwnProfile, resolvedUserId, extrasRetryCount]);

  const displayedExtras = useMemo<ExtrasState>(() => {
    if (!shouldLoadExtras || resolvedUserId == null) {
      return { ...EMPTY_EXTRAS, loading: false };
    }
    if (extras.userId !== resolvedUserId) {
      return { ...EMPTY_EXTRAS, userId: resolvedUserId, loading: true };
    }
    return extras;
  }, [extras, resolvedUserId, shouldLoadExtras]);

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
          if (shouldLoadExtras) {
            setExtrasRetryCount((count) => count + 1);
          }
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
    [describeRecomputeError, shouldLoadExtras],
  );

  const items = useMemo(() => (state.kind === 'ready' ? state.items : []), [state]);
  const groups = useMemo(() => groupItems(items), [items]);
  const verifiedCount = items.filter((item) => item.verifiedScore !== null).length;

  return (
    <section className="sp-page" aria-labelledby="sp-heading">
      <div className="rj-surface-card rj-card-accent-top rj-stack-md rj-sp-identity-banner">
        <div className="rj-row-between rj-items-start">
          <div>
            <HeadingTag id="sp-heading" className="rj-page-title rj-mb-0">
              Hồ sơ năng lực
            </HeadingTag>
            <p className="rj-page-subtitle">
              Chỉ số 0 - 100 theo từng kỹ năng, tách rõ phần đã xác thực từ LMS, bài thi, thực tập
              và phần tự khai.
            </p>
          </div>
          <div className="rj-row">
            {state.kind === 'ready' && isOwnProfile && (
              <button
                ref={recomputeBtnRef}
                type="button"
                className="rj-btn rj-btn-primary"
                onClick={() => void recompute(false)}
                disabled={recomputing}
              >
                <Icon name="refresh" size={18} />
                {recomputing ? 'Đang tính lại...' : 'Tính lại từ dữ liệu học tập'}
              </button>
            )}
            {showLogout && (
              <button type="button" className="rj-btn rj-btn-quiet" onClick={() => handleLogout()}>
                <Icon name="log-out" size={18} />
                Đăng xuất
              </button>
            )}
          </div>
        </div>

        {state.kind === 'ready' && (
          <div className="rj-sp-summary-bar" aria-label="Tóm tắt hồ sơ">
            <SectionHeadingTag className="rj-sr-only">Tóm tắt</SectionHeadingTag>
            <dl className="rj-row rj-mb-0">
              <div className="rj-sp-summary-pill">
                <dt>Tổng số kỹ năng</dt>
                <dd data-testid="summary-total">{items.length}</dd>
              </div>
              <div className="rj-sp-summary-pill">
                <dt>Đã xác thực</dt>
                <dd data-testid="summary-verified">{verifiedCount}</dd>
              </div>
              <div className="rj-sp-summary-pill">
                <dt>Chỉ tự khai</dt>
                <dd data-testid="summary-self">{items.length - verifiedCount}</dd>
              </div>
            </dl>
          </div>
        )}

        {state.kind === 'ready' && recomputeError && (
          <div className="rj-error-state" role="alert">
            <div className="rj-error-state-body">
              <Icon name="alert-circle" size={20} className="rj-error-state-icon" />
              <div className="rj-error-state-content">
                <p className="rj-error-state-message">
                  <span className="rj-error-state-prefix">Lỗi:</span> {recomputeError}
                </p>
              </div>
            </div>
            <div className="rj-error-state-actions">
              <button
                ref={recomputeRetryBtnRef}
                type="button"
                className="rj-btn rj-btn-secondary rj-btn-sm"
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

      {state.kind === 'loading' && (
        <ListSkeleton variant="card" count={3} label="Đang tải hồ sơ kỹ năng..." />
      )}

      {state.kind === 'error' && (
        <ErrorState
          message={state.message}
          headingLevel={headingLevel === 1 ? 2 : 3}
          onRetry={handleRetry}
        />
      )}

      {state.kind === 'ready' && (
        <div>
          {shouldLoadExtras && (
            <div
              className="rj-split-console rj-split-50-50"
              style={{ marginBottom: 'var(--rj-primitive-space-6)' }}
            >
              <section className="rj-surface-card rj-stack-sm" aria-labelledby="sp-overall-title">
                <SectionHeadingTag id="sp-overall-title" className="rj-role-card-title">
                  Chỉ số năng lực chung
                </SectionHeadingTag>

                {displayedExtras.loading ? (
                  <p className="rj-role-card-desc" role="status">
                    Đang tải chỉ số năng lực chung...
                  </p>
                ) : displayedExtras.competencyError ? (
                  <p className="rj-error-state-message" role="alert">
                    <span className="rj-error-state-prefix">Lỗi:</span> Chưa tải được chỉ số năng
                    lực chung.
                  </p>
                ) : displayedExtras.competency &&
                  typeof displayedExtras.competency.score === 'number' &&
                  Number.isFinite(displayedExtras.competency.score) ? (
                  <>
                    <div className="rj-row" style={{ alignItems: 'baseline' }}>
                      <strong className="rj-kpi-val rj-mono" data-testid="overall-competency-score">
                        {displayedExtras.competency.score.toFixed(2)}
                      </strong>
                      <span className="rj-role-card-desc">/100</span>
                      {displayedExtras.competency.level && (
                        <span
                          className={`rj-badge ${LEVEL_BADGE_CLASS[displayedExtras.competency.level]}`}
                          data-testid="overall-competency-level"
                        >
                          {LEVEL_LABELS[displayedExtras.competency.level]}
                        </span>
                      )}
                    </div>
                    <p className="rj-role-card-desc">
                      Trung bình các kỹ năng thuộc vị trí mục tiêu (DT-01).
                    </p>
                  </>
                ) : (
                  <>
                    <div className="rj-row" style={{ alignItems: 'baseline' }}>
                      <strong className="rj-kpi-val rj-mono" data-testid="overall-competency-score">
                        —
                      </strong>
                      <span className="rj-role-card-desc">/100</span>
                      <span
                        className="rj-badge rj-badge-neutral"
                        data-testid="overall-competency-level"
                      >
                        Chưa xác định bậc
                      </span>
                    </div>
                    <p className="rj-role-card-desc">
                      Chưa chọn vị trí mục tiêu hoặc chưa có điểm kỹ năng mục tiêu để tính chỉ số
                      chung.
                    </p>
                  </>
                )}
              </section>

              {displayedExtras.loading ? (
                <section
                  className="rj-surface-card rj-stack-sm"
                  aria-labelledby="sp-badges-loading-title"
                >
                  <SectionHeadingTag id="sp-badges-loading-title" className="rj-role-card-title">
                    Huy hiệu năng lực
                  </SectionHeadingTag>
                  <p className="rj-role-card-desc" role="status">
                    Đang tải danh sách huy hiệu...
                  </p>
                </section>
              ) : displayedExtras.badgesError ? (
                <section
                  className="rj-surface-card rj-stack-sm"
                  aria-labelledby="sp-badges-error-title"
                >
                  <SectionHeadingTag id="sp-badges-error-title" className="rj-role-card-title">
                    Huy hiệu năng lực
                  </SectionHeadingTag>
                  <p className="rj-error-state-message" role="alert">
                    <span className="rj-error-state-prefix">Lỗi:</span> Chưa tải được danh sách huy
                    hiệu.
                  </p>
                </section>
              ) : (
                <BadgeStrip
                  badges={displayedExtras.badges}
                  headingLevel={headingLevel === 1 ? 2 : 3}
                />
              )}
            </div>
          )}

          <section
            className="rj-surface-card rj-stack-sm rj-sp-scale-bar"
            aria-label="Thang bậc và chú giải"
          >
            <div className="rj-row-between">
              <SectionHeadingTag className="rj-role-card-title">Thang bậc</SectionHeadingTag>
              <div className="rj-sp-scale-legend">
                <span className="rj-sp-legend-item">
                  <span
                    className="rj-sp-legend-dot rj-sp-legend-dot--verified"
                    aria-hidden="true"
                  />
                  <span>Điểm đã xác thực</span>
                </span>
                <span className="rj-sp-legend-item">
                  <span className="rj-sp-legend-dot rj-sp-legend-dot--self" aria-hidden="true" />
                  <span>Điểm tự khai</span>
                </span>
              </div>
            </div>
            <ul className="rj-list-reset rj-sp-bands-row">
              {LEVEL_RANGES.map(({ level, range }) => (
                <li key={level}>
                  <span>{LEVEL_LABELS[level]}</span>
                  <span className="sp-band-range">({range})</span>
                </li>
              ))}
            </ul>
            <p className="rj-role-card-desc">
              Chỉ số xác thực là trung bình có trọng số của bằng chứng; bằng chứng cũ hơn 1 năm được
              tính nửa trọng số.
            </p>
          </section>

          {groups.length === 0 ? (
            <EmptyState
              icon="award"
              headingLevel={headingLevel === 1 ? 2 : 3}
              title="Chưa có kỹ năng nào"
              description='Nhấn "Tính lại từ dữ liệu học tập" để tổng hợp hồ sơ năng lực từ kết quả học tập.'
            />
          ) : (
            <div className="rj-skill-clusters-grid">
              {groups.map(({ group, items: groupSkills }) => (
                <section
                  key={group}
                  className="rj-surface-card sp-group"
                  aria-labelledby={`sp-group-${group}`}
                >
                  <SectionHeadingTag id={`sp-group-${group}`} className="sp-group-title">
                    {GROUP_LABELS[group] ?? group}
                  </SectionHeadingTag>
                  <ul className="rj-list-reset">
                    {groupSkills.map((item) => (
                      <SkillItem
                        key={item.skill.code}
                        item={item}
                        headingLevel={headingLevel === 1 ? 3 : 4}
                        onReportEvidence={isOwnProfile ? setReportEvidence : undefined}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}

          {/* Chỉ hiển thị đánh giá năng lực khi ứng viên xem hồ sơ của chính mình */}
          {authContext?.user?.id != null && resolvedUserId === authContext.user.id && (
            <CandidateSkillAssessment headingLevel={headingLevel === 1 ? 2 : 3} />
          )}

          {isOwnProfile && (
            <MyDataReportsSection
              headingLevel={headingLevel === 1 ? 2 : 3}
              reloadNonce={reportsReloadNonce}
            />
          )}

          {showEvaluations && (
            <CandidateEvaluations
              userId={resolvedUserId}
              candidateName={resolvedCandidateName}
              headingLevel={2}
            />
          )}

          {showInternships && resolvedUserId != null && (
            <CandidateInternships
              userId={isOwnProfile ? undefined : resolvedUserId}
              useMe={isOwnProfile}
              selfUserId={resolvedUserId}
              candidateName={resolvedCandidateName}
              headingLevel={headingLevel === 1 ? 2 : 3}
              quietNotFound
            />
          )}
        </div>
      )}

      {reportEvidence && (
        <DataReportDialog
          evidence={reportEvidence}
          onClose={() => setReportEvidence(null)}
          onSubmitted={() => setReportsReloadNonce((n) => n + 1)}
        />
      )}
    </section>
  );
};
