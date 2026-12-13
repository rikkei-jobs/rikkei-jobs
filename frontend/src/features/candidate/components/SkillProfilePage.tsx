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
import { fetchMySkills, recomputeMySkills, type SkillProfileItem } from '../api/skillProfile';
import { GROUP_LABELS, GROUP_ORDER, LEVEL_LABELS, LEVEL_RANGES } from '../skillLabels';
import { SkillItem } from './SkillItem';
import { CandidateEvaluations } from './CandidateEvaluations';
import { AuthContext } from '../../identity/context/authContextDef';
import { CandidateSkillAssessment } from './CandidateSkillAssessment';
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
}

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'ready'; readonly items: readonly SkillProfileItem[] };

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
      <div className="rj-surface-card rj-card-accent-top rj-sp-identity-banner">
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
            {state.kind === 'ready' && (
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
          <section className="rj-surface-card rj-sp-scale-bar" aria-label="Thang bậc và chú giải">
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

          {showEvaluations && (
            <CandidateEvaluations
              userId={resolvedUserId}
              candidateName={resolvedCandidateName}
              headingLevel={2}
            />
          )}
        </div>
      )}
    </section>
  );
};
