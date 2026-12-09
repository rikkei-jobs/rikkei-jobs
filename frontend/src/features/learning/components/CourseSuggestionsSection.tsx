import React, { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../../shared/api/auth';
import { Icon } from '../../../shared/components/Icon';
import {
  enrollCourse,
  fetchCourseSuggestions,
  fetchMyEnrollments,
  refreshEnrollments,
} from '../api/enrollments';
import type {
  Enrollment,
  EnrollmentStatus,
  SkillCourseSuggestion,
  SkillLevelName,
  SuggestedCourse,
} from '../types';
import '../learning.css';

export interface CourseSuggestionsSectionProps {
  /** Heading level for the section title; defaults to 2 for embedded use. */
  readonly headingLevel?: 1 | 2;
}

const LEVEL_LABELS: Record<SkillLevelName, string> = {
  BASIC: 'Cơ bản',
  INTERMEDIATE: 'Trung cấp',
  ADVANCED: 'Nâng cao',
  EXPERT: 'Chuyên gia',
};

const STATUS_LABELS: Record<EnrollmentStatus, string> = {
  ENROLLED: 'Đã ghi danh',
  IN_PROGRESS: 'Đang học',
  COMPLETED: 'Hoàn thành',
};

const formatLevelRange = (course: SuggestedCourse): string => {
  const from = LEVEL_LABELS[course.levelFrom] ?? course.levelFrom;
  const to = LEVEL_LABELS[course.levelTo] ?? course.levelTo;
  return from === to ? from : `${from} – ${to}`;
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

const buildEnrollmentIndex = (enrollments: Enrollment[]): Map<string, Enrollment> => {
  const index = new Map<string, Enrollment>();
  for (const enrollment of enrollments) {
    index.set(`${enrollment.skillId}:${enrollment.lmsCourseId}`, enrollment);
  }
  return index;
};

export const CourseSuggestionsSection: React.FC<CourseSuggestionsSectionProps> = ({
  headingLevel = 2,
}) => {
  const [skills, setSkills] = useState<SkillCourseSuggestion[]>([]);
  const [enrollments, setEnrollments] = useState<Map<string, Enrollment>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const HeadingTag = headingLevel === 1 ? 'h1' : 'h2';

  const load = useCallback(async (signal?: AbortSignal) => {
    const [suggestionResponse, enrollmentList] = await Promise.all([
      fetchCourseSuggestions(signal),
      fetchMyEnrollments(signal),
    ]);
    setSkills(suggestionResponse.skills);
    setEnrollments(buildEnrollmentIndex(enrollmentList));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        await load(controller.signal);
      } catch (err: unknown) {
        const message = describeLearningError(err);
        if (active && message) {
          setError(message);
        }
      } finally {
        if (active) {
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

  const handleEnroll = async (skill: SkillCourseSuggestion, course: SuggestedCourse) => {
    const key = `${skill.skillId}:${course.lmsCourseId}`;
    setPendingKey(key);
    setNotice(null);
    try {
      await enrollCourse({ lmsCourseId: course.lmsCourseId, skillId: skill.skillId });
      setNotice({
        tone: 'success',
        text: `Đã ghi danh khoá "${course.courseName}". Tiến độ sẽ được cập nhật từ LMS.`,
      });
      await load();
    } catch (err: unknown) {
      setNotice({ tone: 'error', text: describeEnrollError(err) });
    } finally {
      setPendingKey(null);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    setNotice(null);
    try {
      const result = await refreshEnrollments();
      const completedNote =
        result.completed > 0
          ? ` Hoàn thành ${result.completed} khoá học, điểm kỹ năng đã được cập nhật.`
          : '';
      setNotice({
        tone: 'success',
        text: `Đã đồng bộ tiến độ ${result.checked} khoá học từ LMS.${completedNote}`,
      });
      await load();
    } catch (err: unknown) {
      setNotice({ tone: 'error', text: describeRefreshError(err) });
    } finally {
      setRefreshing(false);
    }
  };

  const currentEnrollment = (skill: SkillCourseSuggestion, course: SuggestedCourse) =>
    enrollments.get(`${skill.skillId}:${course.lmsCourseId}`) ?? null;

  return (
    <section className="learn-section" aria-labelledby="learn-heading">
      <div className="learn-section-head">
        <div>
          <HeadingTag id="learn-heading" className="learn-title">
            Khoá học bổ sung
          </HeadingTag>
          <p className="learn-subtitle">
            Gợi ý khoá học LMS cho các kỹ năng còn thiếu so với mục tiêu. Ghi danh để theo dõi tiến
            độ và cập nhật điểm năng lực khi hoàn thành.
          </p>
        </div>
        <button
          type="button"
          className="rj-btn learn-refresh-btn"
          onClick={handleRefresh}
          disabled={loading || refreshing}
        >
          <Icon name="refresh" size={16} />
          <span>{refreshing ? 'Đang cập nhật...' : 'Cập nhật tiến độ'}</span>
        </button>
      </div>

      {notice && (
        <div
          className={`learn-notice learn-notice-${notice.tone}`}
          role={notice.tone === 'error' ? 'alert' : 'status'}
        >
          <Icon name={notice.tone === 'error' ? 'alert-circle' : 'check-circle'} size={18} />
          <p className="learn-notice-text">{notice.text}</p>
        </div>
      )}

      {loading && (
        <div className="learn-status" role="status" aria-busy="true" aria-live="polite">
          Đang tải khoá học gợi ý...
        </div>
      )}

      {!loading && error && (
        <div className="learn-status learn-status-error" role="alert">
          <Icon name="alert-circle" size={20} />
          <p className="learn-status-message">{error}</p>
          <button
            type="button"
            className="rj-btn rj-btn-primary learn-retry-btn"
            onClick={() => setRetryCount((count) => count + 1)}
          >
            <Icon name="refresh" size={16} />
            <span>Thử lại</span>
          </button>
        </div>
      )}

      {!loading && !error && skills.length === 0 && (
        <div className="learn-status">
          Không có kỹ năng nào còn thiếu so với mục tiêu hiện tại. Hãy kiểm tra lại Lộ trình của
          bạn.
        </div>
      )}

      {!loading && !error && skills.length > 0 && (
        <ul className="learn-skill-list">
          {skills.map((skill) => (
            <li key={skill.skillId} className="learn-skill-group">
              <div className="learn-skill-head">
                <div>
                  <h3 className="learn-skill-name">{skill.skillName}</h3>
                  <span className="learn-skill-code">{skill.skillCode}</span>
                </div>
                <div className="learn-skill-meta">
                  <span className="learn-skill-level">
                    Trình độ hiện tại: {LEVEL_LABELS[skill.currentLevel] ?? skill.currentLevel}
                  </span>
                  <span className="learn-skill-gap">Thiếu {skill.gap} điểm</span>
                </div>
              </div>

              <ul className="learn-course-list">
                {skill.courses.map((course) => {
                  const enrollment = currentEnrollment(skill, course);
                  const key = `${skill.skillId}:${course.lmsCourseId}`;
                  const isPending = pendingKey === key;
                  const status = enrollment?.status ?? null;

                  return (
                    <li key={course.lmsCourseId} className="learn-course">
                      <div className="learn-course-main">
                        <span className="learn-course-name">{course.courseName}</span>
                        <span className="learn-course-id">{course.lmsCourseId}</span>
                        <span className="learn-course-level">
                          Phù hợp: {formatLevelRange(course)}
                        </span>
                        {course.lessonHint && (
                          <p className="learn-course-hint">{course.lessonHint}</p>
                        )}
                      </div>

                      <div className="learn-course-side">
                        {status ? (
                          <div className="learn-course-status">
                            <span
                              className={`learn-status-chip learn-status-${status.toLowerCase()}`}
                            >
                              {STATUS_LABELS[status] ?? status}
                            </span>
                            {status === 'IN_PROGRESS' && (
                              <span className="learn-course-progress">
                                Đang học {enrollment?.progress ?? course.progress}%
                              </span>
                            )}
                            {status === 'COMPLETED' && enrollment?.score != null && (
                              <span className="learn-course-score">
                                Điểm {enrollment.score}
                              </span>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="rj-btn rj-btn-primary learn-enroll-btn"
                            onClick={() => handleEnroll(skill, course)}
                            disabled={isPending}
                          >
                            <Icon name="graduation-cap" size={16} />
                            <span>{isPending ? 'Đang ghi danh...' : 'Ghi danh'}</span>
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
