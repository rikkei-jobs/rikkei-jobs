import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { ApiError } from '../../../shared/api/auth';
import { EmptyState } from '../../../shared/components/EmptyState';
import { ErrorState } from '../../../shared/components/ErrorState';
import { Icon } from '../../../shared/components/Icon';
import { ListSkeleton } from '../../../shared/components/ListSkeleton';
import { PageHeader } from '../../../shared/components/PageHeader';
import { SectionTitle } from '../../../shared/components/SectionTitle';
import { formatSkillScore } from '../../../shared/i18n/skillLabels';
import { formatDisplayDate } from '../../../shared/utils/dateFormat';
import { enrollCourse, refreshEnrollments } from '../api/enrollments';
import { fetchLearningPath, generateLearningPath } from '../api/learningPath';
import type {
  LearningPath,
  LearningPathRadarSkill,
  LearningPathStep,
  SkillScoreDelta,
} from '../types';

export interface LearningPathSectionProps {
  /** Heading level for the section title; defaults to 2 for embedded use. */
  readonly headingLevel?: 1 | 2;
  /** Incremented by sibling sections when enrollment state changes so path reloads silently. */
  readonly syncKey?: number;
  /** Invoked after generate, enroll, or refresh succeeds so sibling sections can synchronize. */
  readonly onLearningMutated?: () => void;
}

type LoadState =
  | { kind: 'loading' }
  | { kind: 'ready'; path: LearningPath }
  | { kind: 'none' }
  | { kind: 'error'; message: string };

interface PathNotice {
  readonly tone: 'success' | 'error';
  readonly text: string;
  readonly targetMissing?: boolean;
  readonly seq: number;
}

const STEP_STATUS_LABELS: Readonly<Record<LearningPathStep['status'], string>> = {
  PENDING: 'Chưa bắt đầu',
  DOING: 'Đang học',
  DONE: 'Hoàn thành',
};

const STEP_BADGE_CLASS: Readonly<Record<LearningPathStep['status'], string>> = {
  PENDING: 'rj-badge-neutral',
  DOING: 'rj-badge-warning',
  DONE: 'rj-badge-success',
};

const RADAR_CX = 230;
const RADAR_CY = 160;
const RADAR_MAX_R = 90;
const RADAR_LABEL_R = 112;
const RADAR_LEVELS = [0.25, 0.5, 0.75, 1] as const;
const RING_RADIUS = 46;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const clampPercent = (value: number): number => {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round(value)));
};

const formatSkillDeltas = (deltas: readonly SkillScoreDelta[]): string => {
  if (deltas.length === 0) {
    return '';
  }
  const summary = deltas
    .map(
      (delta) =>
        `${delta.skillCode}: ${formatSkillScore(delta.before)} → ${formatSkillScore(delta.after)} điểm`,
    )
    .join(', ');
  return ` Cập nhật kỹ năng: ${summary}.`;
};

const describeLoadError = (err: unknown): string | null => {
  if (err instanceof Error && err.name === 'AbortError') {
    return null;
  }
  if (err instanceof ApiError) {
    if (err.status === 404) {
      return null;
    }
    return `Không tải được lộ trình học (${err.message})`;
  }
  return 'Không thể kết nối đến máy chủ. Vui lòng thử lại.';
};

const describeGenerateError = (err: unknown): { text: string; targetMissing: boolean } => {
  if (err instanceof ApiError) {
    if (err.status === 404) {
      return {
        text: 'Lỗi: Bạn chưa chọn mục tiêu nghề nghiệp. Hãy chọn vị trí mục tiêu trước khi sinh lộ trình.',
        targetMissing: true,
      };
    }
    return {
      text: `Lỗi: Không sinh được lộ trình (${err.message})`,
      targetMissing: false,
    };
  }
  return {
    text: 'Lỗi: Không thể kết nối đến máy chủ. Vui lòng thử lại.',
    targetMissing: false,
  };
};

const describeEnrollError = (err: unknown): string => {
  if (err instanceof ApiError) {
    if (err.status === 409) {
      return 'Lỗi: Bạn đã ghi danh khoá học này.';
    }
    if (err.status === 503) {
      return 'Lỗi: Hệ thống LMS tạm thời không khả dụng. Vui lòng thử lại sau.';
    }
    return `Lỗi: Không ghi danh được khoá học (${err.message})`;
  }
  return 'Lỗi: Không thể kết nối đến máy chủ. Vui lòng thử lại.';
};

const describeRefreshError = (err: unknown): string => {
  if (err instanceof ApiError) {
    if (err.status === 503) {
      return 'Lỗi: Hệ thống LMS tạm thời không khả dụng. Vui lòng thử lại sau.';
    }
    return `Lỗi: Không cập nhật được tiến độ (${err.message})`;
  }
  return 'Lỗi: Không thể kết nối đến máy chủ. Vui lòng thử lại.';
};

const truncateCode = (code: string, maxLength = 12): string =>
  code.length > maxLength ? `${code.slice(0, maxLength - 1)}…` : code;

const computePoint = (angleRad: number, radius: number): { x: number; y: number } => ({
  x: Number((RADAR_CX + radius * Math.cos(angleRad)).toFixed(1)),
  y: Number((RADAR_CY + radius * Math.sin(angleRad)).toFixed(1)),
});

interface RadarGeometryItem {
  readonly skill: LearningPathRadarSkill;
  readonly index: number;
  readonly angleRad: number;
  readonly outer: { x: number; y: number };
  readonly requiredPoint: { x: number; y: number };
  readonly currentPoint: { x: number; y: number };
  readonly labelPoint: { x: number; y: number };
  readonly textAnchor: 'start' | 'middle' | 'end';
  readonly dominantBaseline: 'auto' | 'middle' | 'hanging';
}

const buildRadarGeometry = (skills: readonly LearningPathRadarSkill[]): RadarGeometryItem[] => {
  const count = skills.length;
  return skills.map((skill, index) => {
    const angleRad = -Math.PI / 2 + (2 * Math.PI * index) / count;
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    const requiredR = (clampPercent(skill.required) / 100) * RADAR_MAX_R;
    const currentR = (clampPercent(skill.current) / 100) * RADAR_MAX_R;

    const textAnchor: 'start' | 'middle' | 'end' =
      Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end';
    const dominantBaseline: 'auto' | 'middle' | 'hanging' =
      sin < -0.5 ? 'auto' : sin > 0.5 ? 'hanging' : 'middle';

    return {
      skill,
      index,
      angleRad,
      outer: computePoint(angleRad, RADAR_MAX_R),
      requiredPoint: computePoint(angleRad, requiredR),
      currentPoint: computePoint(angleRad, currentR),
      labelPoint: computePoint(angleRad, RADAR_LABEL_R),
      textAnchor,
      dominantBaseline,
    };
  });
};

export const LearningPathSection: React.FC<LearningPathSectionProps> = ({
  headingLevel = 2,
  syncKey,
  onLearningMutated,
}) => {
  const inRouter = useInRouterContext();
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [retryCount, setRetryCount] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [pendingCourseIds, setPendingCourseIds] = useState<ReadonlySet<string>>(() => new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<PathNotice | null>(null);
  const [selectedRadarSkillId, setSelectedRadarSkillId] = useState<number | null>(null);
  const [hoveredRadarSkillId, setHoveredRadarSkillId] = useState<number | null>(null);
  const [focusedRadarSkillId, setFocusedRadarSkillId] = useState<number | null>(null);

  const isMountedRef = useRef(true);
  const generatingInFlightRef = useRef(false);
  const enrollInFlightRef = useRef<Set<string>>(new Set());
  const refreshInFlightRef = useRef(false);
  const noticeRef = useRef<HTMLDivElement | null>(null);
  const noticeSeqRef = useRef(0);
  const prevSyncKeyRef = useRef<number | undefined>(syncKey);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useLayoutEffect(() => {
    if (notice && notice.seq > 0) {
      noticeRef.current?.focus();
    }
  }, [notice]);

  const fetchPathState = useCallback(async (signal?: AbortSignal): Promise<LoadState | null> => {
    try {
      const path = await fetchLearningPath(signal);
      return { kind: 'ready', path };
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 404) {
        return { kind: 'none' };
      }
      const message = describeLoadError(err);
      if (message) {
        return { kind: 'error', message };
      }
      return null;
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const run = async () => {
      setState({ kind: 'loading' });
      const nextState = await fetchPathState(controller.signal);
      if (active && isMountedRef.current && nextState) {
        setState(nextState);
      }
    };
    void run();
    return () => {
      active = false;
      controller.abort();
    };
  }, [fetchPathState, retryCount]);

  useEffect(() => {
    if (syncKey === undefined || syncKey === prevSyncKeyRef.current) {
      return undefined;
    }
    prevSyncKeyRef.current = syncKey;

    const controller = new AbortController();
    let active = true;
    const syncSilently = async () => {
      const nextState = await fetchPathState(controller.signal);
      if (active && isMountedRef.current && nextState) {
        setState(nextState);
      }
    };
    void syncSilently();
    return () => {
      active = false;
      controller.abort();
    };
  }, [fetchPathState, syncKey]);

  const handleGenerate = async () => {
    if (generatingInFlightRef.current || state.kind === 'loading') {
      return;
    }
    generatingInFlightRef.current = true;
    setGenerating(true);
    setNotice(null);
    try {
      const path = await generateLearningPath();
      if (!isMountedRef.current) {
        return;
      }
      setState({ kind: 'ready', path });
      setSelectedRadarSkillId(null);
      setHoveredRadarSkillId(null);
      setFocusedRadarSkillId(null);
      setNotice({
        tone: 'success',
        text: `Đã sinh lộ trình với ${path.steps.length} bước tới mục tiêu "${path.targetName}".`,
        seq: ++noticeSeqRef.current,
      });
      onLearningMutated?.();
    } catch (err: unknown) {
      if (isMountedRef.current) {
        const described = describeGenerateError(err);
        setNotice({
          tone: 'error',
          text: described.text,
          targetMissing: described.targetMissing,
          seq: ++noticeSeqRef.current,
        });
      }
    } finally {
      generatingInFlightRef.current = false;
      if (isMountedRef.current) {
        setGenerating(false);
      }
    }
  };

  const handleStepEnroll = async (step: LearningPathStep) => {
    if (enrollInFlightRef.current.has(step.lmsCourseId) || refreshInFlightRef.current) {
      return;
    }
    enrollInFlightRef.current.add(step.lmsCourseId);
    setPendingCourseIds((prev) => {
      const next = new Set(prev);
      next.add(step.lmsCourseId);
      return next;
    });
    setNotice(null);

    try {
      await enrollCourse({ lmsCourseId: step.lmsCourseId, skillId: step.skillId });
      const nextState = await fetchPathState();
      if (!isMountedRef.current) {
        return;
      }
      if (nextState) {
        setState(nextState);
      }
      const displayName = step.courseName ?? step.lmsCourseId;
      setNotice({
        tone: 'success',
        text: `Đã ghi danh khoá "${displayName}". Tiến độ sẽ được cập nhật từ LMS.`,
        seq: ++noticeSeqRef.current,
      });
      onLearningMutated?.();
    } catch (err: unknown) {
      if (isMountedRef.current) {
        setNotice({
          tone: 'error',
          text: describeEnrollError(err),
          seq: ++noticeSeqRef.current,
        });
      }
    } finally {
      enrollInFlightRef.current.delete(step.lmsCourseId);
      if (isMountedRef.current) {
        setPendingCourseIds((prev) => {
          if (!prev.has(step.lmsCourseId)) {
            return prev;
          }
          const next = new Set(prev);
          next.delete(step.lmsCourseId);
          return next;
        });
      }
    }
  };

  const handleStepContinue = async () => {
    if (refreshInFlightRef.current || enrollInFlightRef.current.size > 0) {
      return;
    }
    refreshInFlightRef.current = true;
    setRefreshing(true);
    setNotice(null);

    try {
      const result = await refreshEnrollments();
      const nextState = await fetchPathState();
      if (!isMountedRef.current) {
        return;
      }
      if (nextState) {
        setState(nextState);
      }
      const completedNote =
        result.completed > 0
          ? ` Hoàn thành ${result.completed} khoá học, lộ trình và mức sẵn sàng đã được cập nhật.`
          : '';
      const deltaNote = formatSkillDeltas(result.skillDeltas);
      setNotice({
        tone: 'success',
        text: `Đã đồng bộ tiến độ ${result.checked} khoá học từ LMS.${completedNote}${deltaNote}`,
        seq: ++noticeSeqRef.current,
      });
      onLearningMutated?.();
    } catch (err: unknown) {
      if (isMountedRef.current) {
        setNotice({
          tone: 'error',
          text: describeRefreshError(err),
          seq: ++noticeSeqRef.current,
        });
      }
    } finally {
      refreshInFlightRef.current = false;
      if (isMountedRef.current) {
        setRefreshing(false);
      }
    }
  };

  const path = state.kind === 'ready' ? state.path : null;
  const radarSkills = useMemo(() => path?.radarSkills ?? [], [path]);
  const history = useMemo(() => path?.history ?? [], [path]);
  const radarGeometry = useMemo(
    () => (radarSkills.length >= 3 ? buildRadarGeometry(radarSkills) : []),
    [radarSkills],
  );
  const displayedRadarSkillId = selectedRadarSkillId ?? hoveredRadarSkillId ?? focusedRadarSkillId;
  const activeRadarSkill = useMemo(
    () => radarSkills.find((skill) => skill.skillId === displayedRadarSkillId) ?? null,
    [radarSkills, displayedRadarSkillId],
  );

  const toggleRadarSkillSelection = (skillId: number) => {
    if (selectedRadarSkillId === skillId) {
      setSelectedRadarSkillId(null);
      setFocusedRadarSkillId((prev) => (prev === skillId ? null : prev));
      setHoveredRadarSkillId((prev) => (prev === skillId ? null : prev));
      return;
    }
    setSelectedRadarSkillId(skillId);
  };

  const clearRadarSkillStates = () => {
    setSelectedRadarSkillId(null);
    setHoveredRadarSkillId(null);
    setFocusedRadarSkillId(null);
  };

  const subHeadingLevel: 2 | 3 = headingLevel === 1 ? 2 : 3;
  const CardHeadingTag = subHeadingLevel === 2 ? 'h2' : 'h3';

  const currentReadiness = path ? clampPercent(path.currentReadiness) : 0;
  const readinessAtStart = path ? clampPercent(path.readinessAtStart) : 0;
  const readinessDelta = path ? currentReadiness - readinessAtStart : 0;
  const completionPercent = path ? clampPercent(path.completionPercent) : 0;
  const ringOffset = RING_CIRCUMFERENCE * (1 - currentReadiness / 100);
  const showCelebration = Boolean(
    path && completionPercent === 100 && (path.steps.length > 0 || currentReadiness === 100),
  );

  const generateButton = (
    <button
      type="button"
      className="rj-btn rj-btn-primary rj-btn-sm"
      onClick={() => void handleGenerate()}
      disabled={generating || state.kind === 'loading'}
    >
      <Icon name="graduation-cap" size={16} />
      <span>{generating ? 'Đang sinh lộ trình...' : 'Sinh lộ trình từ mục tiêu'}</span>
    </button>
  );

  const renderTargetLink = (label = 'Chọn vị trí mục tiêu') =>
    inRouter ? (
      <Link to="/candidate/gap-analysis" className="rj-btn rj-btn-secondary rj-btn-sm">
        <Icon name="arrow-right" size={16} />
        <span>{label}</span>
      </Link>
    ) : (
      <a href="/candidate/gap-analysis" className="rj-btn rj-btn-secondary rj-btn-sm">
        <Icon name="arrow-right" size={16} />
        <span>{label}</span>
      </a>
    );

  return (
    <section className="rj-stack-lg" aria-label="Lộ trình học bổ sung">
      {headingLevel === 1 ? (
        <PageHeader
          title="Lộ trình học bổ sung"
          subtitle="Thứ tự học các khoá còn thiếu so với mục tiêu — kỹ năng bắt buộc và thiếu nhiều điểm lên trước. Tiến độ từng bước được cập nhật từ ghi danh LMS."
          className="rj-mb-0"
          actions={generateButton}
        />
      ) : (
        <SectionTitle
          title="Lộ trình học bổ sung"
          subtitle="Thứ tự học các khoá còn thiếu so với mục tiêu — kỹ năng bắt buộc và thiếu nhiều điểm lên trước. Tiến độ từng bước được cập nhật từ ghi danh LMS."
          headingLevel={2}
          actions={generateButton}
        />
      )}

      {notice && (
        <div
          ref={noticeRef}
          tabIndex={-1}
          className={`rj-alert ${notice.tone === 'error' ? 'rj-alert-danger' : 'rj-alert-success'} rj-mb-0`}
          role={notice.tone === 'error' ? 'alert' : 'status'}
        >
          <Icon name={notice.tone === 'error' ? 'alert-circle' : 'check-circle'} size={18} />
          <div className="rj-stack-xs rj-flex-1">
            <span>{notice.text}</span>
            {notice.targetMissing && <div className="rj-row">{renderTargetLink()}</div>}
          </div>
        </div>
      )}

      {state.kind === 'loading' && (
        <ListSkeleton variant="card" count={2} label="Đang tải lộ trình học..." />
      )}

      {state.kind === 'error' && (
        <ErrorState
          message={state.message}
          headingLevel={subHeadingLevel}
          onRetry={() => setRetryCount((count) => count + 1)}
        />
      )}

      {state.kind === 'none' && (
        <EmptyState
          icon="graduation-cap"
          headingLevel={subHeadingLevel}
          title="Bạn chưa có lộ trình học bổ sung"
          description="Hãy chọn vị trí hoặc JD mục tiêu rồi nhấn Sinh lộ trình từ mục tiêu để xem thứ tự các khoá cần học."
          action={renderTargetLink()}
        />
      )}

      {path && (
        <div className="rj-stack-lg">
          {showCelebration && (
            <div className="rj-alert rj-alert-success rj-mb-0" role="status">
              <Icon name="award" size={20} />
              <span>
                Chúc mừng! Bạn đã hoàn thành 100% lộ trình học bổ sung cho mục tiêu{' '}
                <strong>{path.targetName}</strong>.
              </span>
            </div>
          )}

          {/* Header Circular Readiness Gauge & Summary */}
          <article className="rj-surface-card rj-surface-card--elevated rj-card-accent-top rj-stack-md">
            <div className="rj-row" style={{ gap: 'var(--rj-primitive-space-5)' }}>
              <div
                style={{
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <svg
                  viewBox="0 0 120 120"
                  width={108}
                  height={108}
                  role="progressbar"
                  aria-label="Mức sẵn sàng hiện tại"
                  aria-valuenow={currentReadiness}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <circle
                    cx={60}
                    cy={60}
                    r={RING_RADIUS}
                    fill="none"
                    stroke="var(--rj-color-track-bg)"
                    strokeWidth={10}
                  />
                  <circle
                    cx={60}
                    cy={60}
                    r={RING_RADIUS}
                    fill="none"
                    stroke="var(--rj-color-positive-fill)"
                    strokeWidth={10}
                    strokeLinecap="round"
                    strokeDasharray={RING_CIRCUMFERENCE.toFixed(2)}
                    strokeDashoffset={ringOffset.toFixed(2)}
                    transform="rotate(-90 60 60)"
                  />
                  <text
                    x={60}
                    y={58}
                    textAnchor="middle"
                    fill="var(--rj-color-text-primary)"
                    fontSize={22}
                    fontWeight={800}
                  >
                    {currentReadiness}%
                  </text>
                  <text
                    x={60}
                    y={76}
                    textAnchor="middle"
                    fill="var(--rj-color-text-muted)"
                    fontSize={12}
                    fontWeight={600}
                  >
                    Sẵn sàng
                  </text>
                </svg>
              </div>

              <div className="rj-stack-sm" style={{ flex: '1 1 16rem', minWidth: 0 }}>
                <div className="rj-row-between">
                  <div className="rj-stack-xs">
                    <span className="rj-badge rj-badge-neutral" style={{ width: 'fit-content' }}>
                      <Icon
                        name={path.targetType === 'POSITION' ? 'award' : 'briefcase'}
                        size={14}
                      />
                      <span>
                        {path.targetType === 'POSITION' ? 'Vị trí mục tiêu' : 'JD mục tiêu'}
                      </span>
                    </span>
                    <CardHeadingTag className="rj-section-title-heading">
                      {path.targetName}
                      {path.targetCode ? ` (${path.targetCode})` : ''}
                    </CardHeadingTag>
                  </div>
                  <div className="rj-row">
                    {readinessDelta > 0 && (
                      <span className="rj-badge rj-badge-success rj-tabular-nums">
                        +{readinessDelta}%
                      </span>
                    )}
                    <span className="rj-badge rj-badge-brand rj-tabular-nums">
                      Đã hoàn thành {completionPercent}% lộ trình
                    </span>
                  </div>
                </div>

                <div
                  className="rj-progress-track"
                  role="progressbar"
                  aria-label="Tiến độ hoàn thành lộ trình"
                  aria-valuenow={completionPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <span
                    className="rj-progress-fill"
                    style={{ transform: `scaleX(${(completionPercent / 100).toFixed(3)})` }}
                  />
                </div>

                <div className="rj-metrics-strip">
                  <div className="rj-cand-tile rj-stack-xs">
                    <span className="rj-page-header-kicker">Mức sẵn sàng lúc tạo</span>
                    <strong className="rj-cand-metric-val rj-tabular-nums">
                      {readinessAtStart}%
                    </strong>
                  </div>
                  <div className="rj-cand-tile rj-stack-xs">
                    <span className="rj-page-header-kicker">Mức sẵn sàng hiện tại</span>
                    <strong className="rj-cand-metric-val rj-tabular-nums">
                      {currentReadiness}%
                    </strong>
                  </div>
                  <div className="rj-cand-tile rj-stack-xs">
                    <span className="rj-page-header-kicker">Tiến độ lộ trình</span>
                    <strong className="rj-cand-metric-val rj-tabular-nums">
                      {completionPercent}%
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          </article>

          {/* Main Grid: Step Timeline + 2-Layer Radar Comparison */}
          <div className="rj-grid-8-4">
            <article className="rj-surface-card rj-stack-md">
              <SectionTitle
                title="Dòng thời gian các bước học"
                count={path.steps.length}
                subtitle="Học theo thứ tự ưu tiên từ kỹ năng bắt buộc và khoảng thiếu lớn nhất."
                headingLevel={subHeadingLevel}
              />

              {path.steps.length === 0 ? (
                <EmptyState
                  icon="check-circle"
                  compact
                  headingLevel={subHeadingLevel === 2 ? 3 : 4}
                  title={
                    currentReadiness === 100
                      ? 'Bạn đã đạt toàn bộ yêu cầu kỹ năng'
                      : 'Lộ trình chưa có bước học nào'
                  }
                  description={
                    currentReadiness === 100
                      ? 'Điểm năng lực hiện tại đã đáp ứng mục tiêu này. Bạn có thể chọn mục tiêu nâng cao hơn tại trang Phân tích khoảng thiếu hụt.'
                      : 'Chưa có khoá học bổ sung phù hợp trong lộ trình. Hãy kiểm tra lại mục tiêu của bạn.'
                  }
                  action={renderTargetLink('Kiểm tra mục tiêu')}
                />
              ) : (
                <ol className="rj-list-reset rj-stack-sm">
                  {path.steps.map((step) => {
                    const isPending = pendingCourseIds.has(step.lmsCourseId);
                    const stepProgress = clampPercent(step.progress);
                    const courseLabel = step.courseName ?? step.lmsCourseId;

                    return (
                      <li key={step.stepOrder} className="rj-surface-card--inset rj-stack-sm">
                        <div className="rj-row-between rj-items-start">
                          <div className="rj-stack-xs" style={{ flex: '1 1 13rem', minWidth: 0 }}>
                            <div className="rj-row">
                              <span
                                className={`rj-badge ${STEP_BADGE_CLASS[step.status] ?? 'rj-badge-neutral'} rj-tabular-nums`}
                              >
                                Bước {step.stepOrder}
                              </span>
                              <strong className="rj-role-card-title">{courseLabel}</strong>
                              <span className="rj-badge rj-badge-neutral rj-mono">
                                {step.lmsCourseId}
                              </span>
                            </div>
                            <span className="rj-role-card-desc">
                              {step.skillName ?? step.skillCode ?? 'Kỹ năng mục tiêu'}
                              {step.skillCode ? ` (${step.skillCode})` : ''}
                              {step.gapAtStart != null && step.gapAtStart > 0
                                ? ` · Thiếu ${formatSkillScore(step.gapAtStart)} điểm`
                                : ''}
                            </span>
                          </div>

                          <div className="rj-row">
                            <span
                              className={`rj-badge ${STEP_BADGE_CLASS[step.status] ?? 'rj-badge-neutral'}`}
                            >
                              {STEP_STATUS_LABELS[step.status] ?? step.status}
                            </span>
                            {step.status === 'DOING' && (
                              <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                                Đang học {stepProgress}%
                              </span>
                            )}
                          </div>
                        </div>

                        {step.status === 'DOING' && (
                          <div
                            className="rj-progress-track"
                            role="progressbar"
                            aria-label={`Tiến độ bước ${step.stepOrder}: ${courseLabel}`}
                            aria-valuenow={stepProgress}
                            aria-valuemin={0}
                            aria-valuemax={100}
                          >
                            <span
                              className="rj-progress-fill"
                              style={{ transform: `scaleX(${(stepProgress / 100).toFixed(3)})` }}
                            />
                          </div>
                        )}

                        <div className="rj-row-between">
                          {step.status === 'DONE' && step.doneAt ? (
                            <span className="rj-role-card-desc rj-tabular-nums">
                              Hoàn thành: {formatDisplayDate(step.doneAt)}
                            </span>
                          ) : (
                            <span className="rj-role-card-desc">
                              {step.status === 'PENDING'
                                ? 'Chưa ghi danh trên LMS'
                                : 'Đang theo dõi tiến độ từ LMS'}
                            </span>
                          )}

                          {step.status === 'PENDING' && (
                            <button
                              type="button"
                              className="rj-btn rj-btn-primary rj-btn-sm"
                              onClick={() => void handleStepEnroll(step)}
                              disabled={isPending || refreshing}
                            >
                              <Icon name="graduation-cap" size={16} />
                              <span>{isPending ? 'Đang ghi danh...' : 'Ghi danh'}</span>
                            </button>
                          )}

                          {step.status === 'DOING' && (
                            <button
                              type="button"
                              className="rj-btn rj-btn-secondary rj-btn-sm"
                              onClick={() => void handleStepContinue()}
                              disabled={refreshing || pendingCourseIds.size > 0}
                            >
                              <Icon name="refresh" size={16} />
                              <span>{refreshing ? 'Đang đồng bộ...' : 'Tiếp tục học'}</span>
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </article>

            {/* 2-Layer Competency Radar Card */}
            <aside className="rj-surface-card rj-stack-md" aria-label="Biểu đồ radar kỹ năng">
              <SectionTitle
                title="So sánh kỹ năng mục tiêu"
                count={radarSkills.length}
                subtitle="Hiện tại so với mức yêu cầu của mục tiêu."
                headingLevel={subHeadingLevel}
              />

              {radarSkills.length === 0 ? (
                <p className="rj-role-card-desc">
                  Chưa có dữ liệu kỹ năng mục tiêu để hiển thị biểu đồ.
                </p>
              ) : radarSkills.length >= 3 ? (
                <div className="rj-stack-sm">
                  <div className="rj-row" style={{ gap: 'var(--rj-primitive-space-4)' }}>
                    <span className="rj-row" style={{ fontSize: 'var(--rj-text-code)' }}>
                      <span
                        aria-hidden="true"
                        style={{
                          width: '0.75rem',
                          height: '0.75rem',
                          borderRadius: 'var(--rj-radius-sm)',
                          backgroundColor: 'var(--rj-color-positive-fill)',
                          display: 'inline-block',
                        }}
                      />
                      <span>Hiện tại</span>
                    </span>
                    <span className="rj-row" style={{ fontSize: 'var(--rj-text-code)' }}>
                      <span
                        aria-hidden="true"
                        style={{
                          width: '0.75rem',
                          height: '0.75rem',
                          borderRadius: 'var(--rj-radius-sm)',
                          border: '2px dashed var(--rj-color-brand-primary)',
                          display: 'inline-block',
                        }}
                      />
                      <span>Yêu cầu</span>
                    </span>
                  </div>

                  <div style={{ width: '100%', maxWidth: '28.75rem', marginInline: 'auto' }}>
                    <svg
                      viewBox="0 0 460 320"
                      style={{
                        width: '100%',
                        height: 'auto',
                        display: 'block',
                        overflow: 'hidden',
                      }}
                      role="img"
                      aria-label={`Biểu đồ radar kỹ năng hiện tại so với yêu cầu của ${path.targetName}`}
                    >
                      {RADAR_LEVELS.map((ratio) => {
                        const points = radarGeometry
                          .map((item) => {
                            const pt = computePoint(item.angleRad, RADAR_MAX_R * ratio);
                            return `${pt.x},${pt.y}`;
                          })
                          .join(' ');
                        return (
                          <polygon
                            key={ratio}
                            points={points}
                            className={
                              ratio === 1
                                ? 'rj-radar-grid-line rj-radar-grid-outer'
                                : 'rj-radar-grid-line'
                            }
                          />
                        );
                      })}

                      {radarGeometry.map((item) => (
                        <line
                          key={`axis-${item.skill.skillId}`}
                          x1={RADAR_CX}
                          y1={RADAR_CY}
                          x2={item.outer.x}
                          y2={item.outer.y}
                          className={`rj-radar-axis-line${
                            activeRadarSkill?.skillId === item.skill.skillId ? ' is-active' : ''
                          }`}
                        />
                      ))}

                      <polygon
                        data-layer="required"
                        points={radarGeometry
                          .map((item) => `${item.requiredPoint.x},${item.requiredPoint.y}`)
                          .join(' ')}
                        fill="var(--rj-color-brand-primary)"
                        fillOpacity={0.08}
                        stroke="var(--rj-color-brand-primary)"
                        strokeWidth={2}
                        strokeDasharray="6 4"
                        strokeLinejoin="round"
                      />

                      <polygon
                        data-layer="current"
                        points={radarGeometry
                          .map((item) => `${item.currentPoint.x},${item.currentPoint.y}`)
                          .join(' ')}
                        fill="var(--rj-color-positive-fill)"
                        fillOpacity={0.22}
                        stroke="var(--rj-color-positive-fill)"
                        strokeWidth={2.5}
                        strokeLinejoin="round"
                      />

                      {radarGeometry.map((item) => {
                        const isSelected = selectedRadarSkillId === item.skill.skillId;
                        const isActive = displayedRadarSkillId === item.skill.skillId;
                        return (
                          <g
                            key={`skill-${item.skill.skillId}`}
                            role="button"
                            tabIndex={0}
                            aria-pressed={isSelected}
                            aria-label={`${item.skill.skillName} (${item.skill.skillCode}): Hiện tại ${formatSkillScore(item.skill.current)} trên Yêu cầu ${formatSkillScore(item.skill.required)}`}
                            className={`rj-radar-axis-trigger${isActive ? ' is-active' : ''}`}
                            onMouseEnter={() => setHoveredRadarSkillId(item.skill.skillId)}
                            onMouseLeave={() =>
                              setHoveredRadarSkillId((prev) =>
                                prev === item.skill.skillId ? null : prev,
                              )
                            }
                            onFocus={() => setFocusedRadarSkillId(item.skill.skillId)}
                            onBlur={() =>
                              setFocusedRadarSkillId((prev) =>
                                prev === item.skill.skillId ? null : prev,
                              )
                            }
                            onClick={() => toggleRadarSkillSelection(item.skill.skillId)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                toggleRadarSkillSelection(item.skill.skillId);
                              } else if (event.key === 'Escape') {
                                clearRadarSkillStates();
                              }
                            }}
                          >
                            <circle
                              cx={item.currentPoint.x}
                              cy={item.currentPoint.y}
                              r={14}
                              fill="transparent"
                            />
                            <circle
                              cx={item.currentPoint.x}
                              cy={item.currentPoint.y}
                              r={4}
                              fill="var(--rj-color-positive-fill)"
                              stroke="var(--rj-color-surface-card)"
                              strokeWidth={2}
                            />
                            <text
                              x={item.labelPoint.x}
                              y={item.labelPoint.y}
                              textAnchor={item.textAnchor}
                              dominantBaseline={item.dominantBaseline}
                              fontSize={13}
                              className={`rj-radar-label${isActive ? ' is-active' : ''}`}
                            >
                              {truncateCode(item.skill.skillCode)}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>

                  <div className="rj-radar-detail-box" aria-live="polite">
                    {activeRadarSkill ? (
                      <p className="rj-radar-detail-text">
                        <strong>
                          {activeRadarSkill.skillName} ({activeRadarSkill.skillCode}):
                        </strong>{' '}
                        Hiện tại {formatSkillScore(activeRadarSkill.current)} / Yêu cầu{' '}
                        {formatSkillScore(activeRadarSkill.required)}
                        {activeRadarSkill.gap > 0
                          ? ` · Thiếu ${formatSkillScore(activeRadarSkill.gap)}`
                          : ' · Đạt yêu cầu'}
                      </p>
                    ) : (
                      <p className="rj-radar-detail-hint">
                        Di chuột hoặc dùng phím Tab vào từng đỉnh kỹ năng để xem chi tiết điểm.
                      </p>
                    )}
                  </div>

                  <ul className="rj-list-reset rj-stack-xs">
                    {radarSkills.map((skill) => (
                      <li
                        key={skill.skillId}
                        className="rj-surface-card--inset rj-row-between"
                        style={{
                          padding: 'var(--rj-primitive-space-2) var(--rj-primitive-space-3)',
                        }}
                      >
                        <div className="rj-stack-xs" style={{ minWidth: 0 }}>
                          <span style={{ fontWeight: 600, fontSize: 'var(--rj-text-code)' }}>
                            {skill.skillName}
                          </span>
                          <span className="rj-role-card-desc rj-mono">{skill.skillCode}</span>
                        </div>
                        <div className="rj-row">
                          <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                            {formatSkillScore(skill.current)}/{formatSkillScore(skill.required)}
                          </span>
                          {skill.gap > 0 ? (
                            <span className="rj-badge rj-badge-error rj-tabular-nums">
                              Thiếu {formatSkillScore(skill.gap)}
                            </span>
                          ) : (
                            <span className="rj-badge rj-badge-success">Đạt</span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <ul className="rj-list-reset rj-stack-sm">
                  {radarSkills.map((skill) => {
                    const ratio =
                      skill.required > 0
                        ? Math.min(1, Math.max(0, skill.current / skill.required))
                        : 1;
                    return (
                      <li key={skill.skillId} className="rj-surface-card--inset rj-stack-xs">
                        <div className="rj-row-between">
                          <strong>
                            {skill.skillName} ({skill.skillCode})
                          </strong>
                          <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                            Hiện tại {formatSkillScore(skill.current)} / Yêu cầu{' '}
                            {formatSkillScore(skill.required)}
                          </span>
                        </div>
                        <div className="rj-progress-track" aria-hidden="true">
                          <span
                            className="rj-progress-fill"
                            style={{ transform: `scaleX(${ratio.toFixed(3)})` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </aside>
          </div>

          {/* Archived Path History */}
          {history.length > 0 && (
            <section className="rj-surface-card rj-stack-md" aria-label="Lịch sử lộ trình">
              <SectionTitle
                title="Lịch sử lộ trình"
                count={history.length}
                subtitle="Các lộ trình trước đây đã được lưu trữ khi bạn sinh lộ trình mới hoặc đổi mục tiêu."
                headingLevel={subHeadingLevel}
              />
              <ul className="rj-list-reset rj-stack-xs">
                {history.map((item) => (
                  <li key={item.id} className="rj-surface-card--inset rj-row-between">
                    <div className="rj-stack-xs">
                      <div className="rj-row">
                        <strong className="rj-role-card-title">{item.targetName}</strong>
                        {item.targetCode && (
                          <span className="rj-badge rj-badge-neutral rj-mono">
                            {item.targetCode}
                          </span>
                        )}
                        <span className="rj-badge rj-badge-neutral">Đã lưu trữ</span>
                      </div>
                      <span className="rj-role-card-desc rj-tabular-nums">
                        Mức sẵn sàng lúc tạo: {clampPercent(item.readinessAtStart)}% · Hoàn thành{' '}
                        {item.completedSteps}/{item.stepCount} bước (
                        {clampPercent(item.completionPercent)}
                        %)
                      </span>
                    </div>
                    <span className="rj-role-card-desc rj-tabular-nums">
                      Tạo: {formatDisplayDate(item.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </section>
  );
};
