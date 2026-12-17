import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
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
import {
  enrollCourse,
  fetchCourseSuggestions,
  fetchMyEnrollments,
  refreshEnrollments,
} from '../api/enrollments';
import type {
  Enrollment,
  EnrollmentStatus,
  GapPriorityName,
  SkillCourseSuggestion,
  SkillLevelName,
  SkillScoreDelta,
  SuggestedCourse,
} from '../types';

export interface CourseSuggestionsSectionProps {
  /** Heading level for the section title; defaults to 2 for embedded use. */
  readonly headingLevel?: 1 | 2;
  /** Incremented by sibling sections when enrollment/path changes so suggestions reload silently. */
  readonly syncKey?: number;
  /** Invoked after enroll or refresh succeeds so sibling sections can synchronize. */
  readonly onLearningMutated?: () => void;
}

interface LearningNotice {
  readonly tone: 'success' | 'error';
  readonly text: string;
  readonly seq: number;
}

const LEVEL_LABELS: Readonly<Record<SkillLevelName, string>> = {
  BASIC: 'Cơ bản',
  INTERMEDIATE: 'Trung cấp',
  ADVANCED: 'Nâng cao',
  EXPERT: 'Chuyên gia',
};

const STATUS_LABELS: Readonly<Record<EnrollmentStatus, string>> = {
  ENROLLED: 'Đã ghi danh',
  IN_PROGRESS: 'Đang học',
  COMPLETED: 'Hoàn thành',
};

const STATUS_BADGE_CLASS: Readonly<Record<EnrollmentStatus, string>> = {
  ENROLLED: 'rj-badge-info',
  IN_PROGRESS: 'rj-badge-warning',
  COMPLETED: 'rj-badge-success',
};

const PRIORITY_BADGE_CLASS: Readonly<Record<GapPriorityName, string>> = {
  HIGH: 'rj-badge-error',
  MEDIUM: 'rj-badge-warning',
  LOW: 'rj-badge-info',
};

const formatLevelRange = (course: SuggestedCourse): string => {
  const from = LEVEL_LABELS[course.levelFrom] ?? course.levelFrom;
  const to = LEVEL_LABELS[course.levelTo] ?? course.levelTo;
  return from === to ? from : `${from} – ${to}`;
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

const describeLearningError = (err: unknown): string | null => {
  if (err instanceof Error && err.name === 'AbortError') {
    return null;
  }
  if (err instanceof ApiError) {
    if (err.status === 404) {
      return 'Bạn chưa chọn mục tiêu nghề nghiệp. Hãy chọn vị trí mục tiêu ở mục Lộ trình trước.';
    }
    return `Không tải được dữ liệu khoá học (${err.message})`;
  }
  return 'Không thể kết nối đến máy chủ. Vui lòng thử lại.';
};

const describeEnrollError = (err: unknown): string => {
  if (err instanceof ApiError) {
    if (err.status === 409) {
      return 'Bạn đã ghi danh khoá học này.';
    }
    if (err.status === 503) {
      return 'Hệ thống LMS tạm thời không khả dụng. Vui lòng thử lại sau.';
    }
    return `Không ghi danh được khoá học (${err.message})`;
  }
  return 'Không thể kết nối đến máy chủ. Vui lòng thử lại.';
};

const describeRefreshError = (err: unknown): string => {
  if (err instanceof ApiError) {
    if (err.status === 503) {
      return 'Hệ thống LMS tạm thời không khả dụng. Vui lòng thử lại sau.';
    }
    return `Không cập nhật được tiến độ (${err.message})`;
  }
  return 'Không thể kết nối đến máy chủ. Vui lòng thử lại.';
};

// Index by lmsCourseId because DB enrollments are unique per (user_id, lms_course_id) across skills.
const buildEnrollmentIndex = (enrollments: readonly Enrollment[]): Map<string, Enrollment> => {
  const index = new Map<string, Enrollment>();
  for (const enrollment of enrollments) {
    index.set(enrollment.lmsCourseId, enrollment);
  }
  return index;
};

export const CourseSuggestionsSection: React.FC<CourseSuggestionsSectionProps> = ({
  headingLevel = 2,
  syncKey,
  onLearningMutated,
}) => {
  const inRouter = useInRouterContext();
  const [skills, setSkills] = useState<SkillCourseSuggestion[]>([]);
  const [enrollments, setEnrollments] = useState<Map<string, Enrollment>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [pendingCourseIds, setPendingCourseIds] = useState<ReadonlySet<string>>(() => new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<LearningNotice | null>(null);

  const isMountedRef = useRef(true);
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

  const load = useCallback(async (signal?: AbortSignal) => {
    const [suggestionResponse, enrollmentList] = await Promise.all([
      fetchCourseSuggestions(signal),
      fetchMyEnrollments(signal),
    ]);
    return {
      skills: suggestionResponse.skills,
      enrollments: buildEnrollmentIndex(enrollmentList),
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const nextData = await load(controller.signal);
        if (active) {
          setSkills(nextData.skills);
          setEnrollments(nextData.enrollments);
          setLoading(false);
        }
      } catch (err: unknown) {
        const message = describeLearningError(err);
        if (active) {
          if (message) {
            setError(message);
          }
          setLoading(false);
        }
      }
    };
    void run();

    return () => {
      active = false;
      controller.abort();
    };
  }, [load, retryCount]);

  useEffect(() => {
    if (syncKey === undefined || syncKey === prevSyncKeyRef.current) {
      return undefined;
    }
    prevSyncKeyRef.current = syncKey;

    const controller = new AbortController();
    let active = true;

    const syncSilently = async () => {
      try {
        const nextData = await load(controller.signal);
        if (active && isMountedRef.current) {
          setSkills(nextData.skills);
          setEnrollments(nextData.enrollments);
          setError(null);
        }
      } catch (err: unknown) {
        const message = describeLearningError(err);
        if (active && isMountedRef.current && message) {
          setError(message);
        }
      }
    };
    void syncSilently();

    return () => {
      active = false;
      controller.abort();
    };
  }, [load, syncKey]);

  const handleEnroll = async (skill: SkillCourseSuggestion, course: SuggestedCourse) => {
    if (enrollInFlightRef.current.has(course.lmsCourseId) || refreshInFlightRef.current) {
      return;
    }
    enrollInFlightRef.current.add(course.lmsCourseId);
    setPendingCourseIds((prev) => {
      const next = new Set(prev);
      next.add(course.lmsCourseId);
      return next;
    });
    setNotice(null);

    try {
      await enrollCourse({ lmsCourseId: course.lmsCourseId, skillId: skill.skillId });
      const nextData = await load();
      if (!isMountedRef.current) {
        return;
      }
      setSkills(nextData.skills);
      setEnrollments(nextData.enrollments);
      setNotice({
        tone: 'success',
        text: `Đã ghi danh khoá "${course.courseName}". Tiến độ sẽ được cập nhật từ LMS.`,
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
      enrollInFlightRef.current.delete(course.lmsCourseId);
      if (isMountedRef.current) {
        setPendingCourseIds((prev) => {
          if (!prev.has(course.lmsCourseId)) {
            return prev;
          }
          const next = new Set(prev);
          next.delete(course.lmsCourseId);
          return next;
        });
      }
    }
  };

  const handleRefresh = async () => {
    if (refreshInFlightRef.current || enrollInFlightRef.current.size > 0 || loading) {
      return;
    }
    refreshInFlightRef.current = true;
    setRefreshing(true);
    setNotice(null);

    try {
      const result = await refreshEnrollments();
      const nextData = await load();
      if (!isMountedRef.current) {
        return;
      }
      setSkills(nextData.skills);
      setEnrollments(nextData.enrollments);
      const completedNote =
        result.completed > 0
          ? ` Hoàn thành ${result.completed} khoá học, điểm kỹ năng đã được cập nhật.`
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

  const currentEnrollment = (course: SuggestedCourse): Enrollment | null =>
    enrollments.get(course.lmsCourseId) ?? null;

  const subHeadingLevel: 2 | 3 = headingLevel === 1 ? 2 : 3;
  const SkillHeadingTag = subHeadingLevel === 2 ? 'h2' : 'h3';

  const refreshButton = (
    <button
      type="button"
      className="rj-btn rj-btn-secondary rj-btn-sm"
      onClick={() => void handleRefresh()}
      disabled={loading || refreshing || pendingCourseIds.size > 0}
    >
      <Icon name="refresh" size={16} />
      <span>{refreshing ? 'Đang cập nhật...' : 'Cập nhật tiến độ'}</span>
    </button>
  );

  const gapAction = inRouter ? (
    <Link to="/candidate/gap-analysis" className="rj-btn rj-btn-secondary rj-btn-sm">
      <Icon name="arrow-right" size={16} />
      <span>Xem Lộ trình</span>
    </Link>
  ) : (
    <a href="/candidate/gap-analysis" className="rj-btn rj-btn-secondary rj-btn-sm">
      <Icon name="arrow-right" size={16} />
      <span>Xem Lộ trình</span>
    </a>
  );

  return (
    <section className="rj-stack-lg" aria-label="Khoá học bổ sung">
      {headingLevel === 1 ? (
        <PageHeader
          title="Khoá học bổ sung"
          subtitle="Gợi ý khoá học LMS cho các kỹ năng còn thiếu so với mục tiêu. Ghi danh để theo dõi tiến độ và cập nhật điểm năng lực khi hoàn thành."
          className="rj-mb-0"
          actions={refreshButton}
        />
      ) : (
        <SectionTitle
          title="Khoá học bổ sung"
          count={skills.length}
          subtitle="Gợi ý khoá học LMS cho các kỹ năng còn thiếu so với mục tiêu. Ghi danh để theo dõi tiến độ và cập nhật điểm năng lực khi hoàn thành."
          headingLevel={2}
          actions={refreshButton}
        />
      )}

      {notice && (
        <div
          ref={noticeRef}
          tabIndex={-1}
          className={`rj-alert ${notice.tone === 'error' ? 'rj-alert-danger' : 'rj-alert-success'}`}
          role={notice.tone === 'error' ? 'alert' : 'status'}
        >
          <Icon name={notice.tone === 'error' ? 'alert-circle' : 'check-circle'} size={18} />
          <span>{notice.text}</span>
        </div>
      )}

      {loading && <ListSkeleton variant="card" count={3} label="Đang tải khoá học gợi ý..." />}

      {!loading && error && (
        <ErrorState
          message={error}
          headingLevel={subHeadingLevel}
          onRetry={() => setRetryCount((count) => count + 1)}
        />
      )}

      {!loading && !error && skills.length === 0 && (
        <EmptyState
          icon="graduation-cap"
          headingLevel={subHeadingLevel}
          title="Không có kỹ năng nào còn thiếu"
          description="Không có kỹ năng nào còn thiếu so với mục tiêu hiện tại. Hãy kiểm tra lại Lộ trình của bạn."
          action={gapAction}
        />
      )}

      {!loading && !error && skills.length > 0 && (
        <div className="rj-stack-lg">
          {skills.map((skill) => (
            <article key={skill.skillId} className="rj-surface-card rj-stack-md">
              <div className="rj-row-between rj-items-start">
                <div className="rj-row">
                  <SkillHeadingTag className="rj-role-card-title">
                    {skill.skillName}
                  </SkillHeadingTag>
                  <span className="rj-badge rj-badge-neutral rj-mono">{skill.skillCode}</span>
                </div>
                <div className="rj-row">
                  <span className="rj-badge rj-badge-neutral">
                    Trình độ hiện tại: {LEVEL_LABELS[skill.currentLevel] ?? skill.currentLevel}
                  </span>
                  <span
                    className={`rj-badge ${PRIORITY_BADGE_CLASS[skill.priority] ?? 'rj-badge-warning'} rj-tabular-nums`}
                  >
                    Thiếu {formatSkillScore(skill.gap)} điểm
                  </span>
                </div>
              </div>

              <ul className="rj-list-reset rj-stack-sm">
                {skill.courses.map((course) => {
                  const enrollment = currentEnrollment(course);
                  const isPending = pendingCourseIds.has(course.lmsCourseId);
                  const status = enrollment?.status ?? null;
                  const rawProgress = enrollment?.progress ?? course.progress;
                  const progress = Math.max(0, Math.min(100, Math.round(rawProgress)));
                  const dateLabel = enrollment?.completedAt
                    ? `Hoàn thành: ${formatDisplayDate(enrollment.completedAt)}`
                    : enrollment?.enrolledAt
                      ? `Ghi danh: ${formatDisplayDate(enrollment.enrolledAt)}`
                      : null;

                  return (
                    <li key={course.lmsCourseId} className="rj-surface-card--inset rj-stack-sm">
                      <div className="rj-stack-xs">
                        <div className="rj-row">
                          <strong className="rj-role-card-title">{course.courseName}</strong>
                          <span className="rj-badge rj-badge-neutral rj-mono">
                            {course.lmsCourseId}
                          </span>
                        </div>
                        <span className="rj-role-card-desc">
                          Phù hợp: {formatLevelRange(course)}
                        </span>
                        {course.lessonHint && (
                          <p className="rj-role-card-desc">{course.lessonHint}</p>
                        )}
                        {dateLabel && (
                          <span className="rj-role-card-desc rj-tabular-nums">{dateLabel}</span>
                        )}
                      </div>

                      <div className="rj-row">
                        {status ? (
                          <>
                            <span
                              className={`rj-badge ${STATUS_BADGE_CLASS[status] ?? 'rj-badge-neutral'}`}
                            >
                              {STATUS_LABELS[status] ?? status}
                            </span>
                            {status === 'IN_PROGRESS' && (
                              <span className="rj-badge rj-badge-neutral rj-tabular-nums">
                                Đang học {progress}%
                              </span>
                            )}
                            {status === 'COMPLETED' && enrollment?.score != null && (
                              <span className="rj-badge rj-badge-success rj-tabular-nums">
                                Điểm {formatSkillScore(enrollment.score)}
                              </span>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            className="rj-btn rj-btn-primary rj-btn-sm"
                            onClick={() => void handleEnroll(skill, course)}
                            disabled={isPending || refreshing}
                          >
                            <Icon name="graduation-cap" size={16} />
                            <span>{isPending ? 'Đang ghi danh...' : 'Ghi danh'}</span>
                          </button>
                        )}
                      </div>

                      {(status === 'IN_PROGRESS' || status === 'COMPLETED') && (
                        <div
                          className="rj-progress-track"
                          role="progressbar"
                          aria-label={`Tiến độ ${course.courseName}: ${status === 'COMPLETED' ? 100 : progress}%`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={status === 'COMPLETED' ? 100 : progress}
                        >
                          <span
                            className="rj-progress-fill"
                            style={{
                              transform: `scaleX(${((status === 'COMPLETED' ? 100 : progress) / 100).toFixed(3)})`,
                            }}
                          />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
