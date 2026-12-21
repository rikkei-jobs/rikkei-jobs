import { formatRoleList } from '../../shared/i18n/enumLabels';

/**
 * Module 5: Learning (Đào tạo bổ sung & LMS)
 * Phân tích khoảng thiếu hụt kỹ năng (Skill Gap), đề xuất môn học bổ sung trên LMS.
 */
export interface CourseRecommendationSummary {
  courseId: string;
  courseName: string;
  targetSkill: string;
  gapScore: number;
}

export const learningModuleConfig = {
  id: 'learning',
  code: 'MOD-05',
  name: 'Đào tạo bổ sung (Learning)',
  description:
    'Phân tích khoảng thiếu hụt kỹ năng (Skill Gap) so với JD mục tiêu, gợi ý khóa học LMS để hoàn thiện năng lực.',
  roleTarget: formatRoleList(['CANDIDATE', 'MENTOR', 'STAFF']),
  badge: 'Module 5',
};

export type {
  CourseSuggestionsResponse,
  EnrollCourseRequest,
  Enrollment,
  EnrollmentRefreshResponse,
  EnrollmentStatus,
  GapPriorityName,
  LearningPath,
  LearningPathHistoryItem,
  LearningPathRadarSkill,
  LearningPathStep,
  LearningPathStepStatus,
  SkillCourseSuggestion,
  SkillLevelName,
  SkillScoreDelta,
  StaffMissingSkill,
  StaffTopMissingSkill,
  StaffUpskillingCandidate,
  StaffUpskillingEnrollment,
  StaffUpskillingFilters,
  StaffUpskillingListPage,
  StaffUpskillingSummary,
  StaffUpskillingTarget,
  SuggestedCourse,
} from './types';
export {
  enrollCourse,
  fetchCourseSuggestions,
  fetchMyEnrollments,
  refreshEnrollments,
} from './api/enrollments';
export { fetchLearningPath, generateLearningPath } from './api/learningPath';
export type { SkillOption } from './api/staffUpskilling';
export {
  downloadStaffUpskillingExport,
  fetchSkillOptions,
  fetchStaffUpskilling,
  fetchStaffUpskillingLearningPath,
  fetchStaffUpskillingSummary,
} from './api/staffUpskilling';
export { StaffUpskillingPathDialog } from './components/StaffUpskillingPathDialog';
export { CourseSuggestionsSection } from './components/CourseSuggestionsSection';
export { LearningPathSection } from './components/LearningPathSection';
export { CandidateLearningPage } from './pages/CandidateLearningPage';
export { StaffUpskillingPage } from './pages/StaffUpskillingPage';
