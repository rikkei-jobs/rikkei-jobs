export type EnrollmentStatus = 'ENROLLED' | 'IN_PROGRESS' | 'COMPLETED';

export type SkillLevelName = 'BASIC' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';

export type GapPriorityName = 'HIGH' | 'MEDIUM' | 'LOW';

/** One LMS course suggested for a missing skill, including the current enrollment state. */
export interface SuggestedCourse {
  lmsCourseId: string;
  courseName: string;
  lessonHint: string | null;
  levelFrom: SkillLevelName;
  levelTo: SkillLevelName;
  enrollmentStatus: EnrollmentStatus | null;
  progress: number;
  score: number | null;
}

/** Suggested courses grouped under one missing skill of the DT-01 gap analysis. */
export interface SkillCourseSuggestion {
  skillId: number;
  skillCode: string;
  skillName: string;
  required: number;
  current: number;
  gap: number;
  priority: GapPriorityName;
  currentLevel: SkillLevelName;
  courses: SuggestedCourse[];
}

export interface CourseSuggestionsResponse {
  skills: SkillCourseSuggestion[];
}

export interface Enrollment {
  id: number;
  lmsCourseId: string;
  skillId: number;
  status: EnrollmentStatus;
  progress: number;
  score: number | null;
  enrolledAt: string;
  completedAt: string | null;
}

export interface SkillScoreDelta {
  skillId: number;
  skillCode: string;
  before: number;
  after: number;
}

export interface EnrollmentRefreshResponse {
  checked: number;
  updated: number;
  completed: number;
  enrollments: Enrollment[];
  skillDeltas: SkillScoreDelta[];
}

export interface EnrollCourseRequest {
  lmsCourseId: string;
  skillId: number;
}

/** Step status derived from the DT-02 enrollment of the step course. */
export type LearningPathStepStatus = 'PENDING' | 'DOING' | 'DONE';

/** One ordered step of the DT-03 supplementary learning path. */
export interface LearningPathStep {
  stepOrder: number;
  skillId: number;
  skillCode: string | null;
  skillName: string | null;
  gapAtStart: number | null;
  priority: string | null;
  lmsCourseId: string;
  courseName: string | null;
  status: LearningPathStepStatus;
  progress: number;
  doneAt: string | null;
}

/** Skill comparison point for the 2-layer radar chart (Hiện tại vs Yêu cầu). */
export interface LearningPathRadarSkill {
  skillId: number;
  skillCode: string;
  skillName: string;
  required: number;
  current: number;
  gap: number;
  mandatory: boolean;
}

/** Archived learning path summary displayed in path history. */
export interface LearningPathHistoryItem {
  id: number;
  targetType: 'POSITION' | 'JOB';
  targetId: number;
  targetCode: string | null;
  targetName: string;
  status: 'ARCHIVED';
  readinessAtStart: number;
  completionPercent: number;
  stepCount: number;
  completedSteps: number;
  createdAt: string;
  archivedAt: string;
}

/** One missing skill of a candidate target, as shared with the STAFF cohort screen (DT-04). */
export interface StaffMissingSkill {
  skillId: number;
  skillCode: string;
  skillName: string;
  required: number;
  current: number;
  gap: number;
  priority: GapPriorityName;
  currentLevel: SkillLevelName;
  mandatory: boolean;
}

/** Saved DT-01 target of a candidate shown on the STAFF cohort screen (DT-04). */
export interface StaffUpskillingTarget {
  type: 'POSITION' | 'JOB';
  id: number;
  code: string | null;
  name: string;
  description: string | null;
}

/** One supplementary enrollment of a candidate on the STAFF cohort screen (DT-04). */
export interface StaffUpskillingEnrollment {
  lmsCourseId: string;
  courseName: string | null;
  skillId: number;
  status: EnrollmentStatus;
  progress: number;
  score: number | null;
}

/** One candidate row of the STAFF upskilling cohort (DT-04). */
export interface StaffUpskillingCandidate {
  candidateId: number;
  candidateName: string;
  classCode: string | null;
  courseName: string | null;
  target: StaffUpskillingTarget | null;
  missingSkills: StaffMissingSkill[];
  enrollments: StaffUpskillingEnrollment[];
  readiness: number | null;
}

/** 1-based paged cohort response of `GET /staff/upskilling` (DT-04). */
export interface StaffUpskillingListPage {
  items: StaffUpskillingCandidate[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

/** One ranked missing skill of the DT-04 cohort summary. */
export interface StaffTopMissingSkill {
  skillId: number;
  skillCode: string;
  skillName: string;
  candidateCount: number;
}

/** Cohort totals of `GET /staff/upskilling/summary` (DT-04). */
export interface StaffUpskillingSummary {
  totalCandidates: number;
  inProgressCandidates: number;
  completedCandidates: number;
  totalEnrollments: number;
  topMissingSkills: StaffTopMissingSkill[];
}

/** Filters shared by the DT-04 list and export endpoints. */
export interface StaffUpskillingFilters {
  courseName?: string;
  classCode?: string;
  status?: EnrollmentStatus | '';
  skillId?: number | null;
  page?: number;
  size?: number;
}

/** The ACTIVE supplementary learning path with readiness comparison (DT-03). */
export interface LearningPath {
  id: number;
  targetType: 'POSITION' | 'JOB';
  targetId: number;
  targetCode: string | null;
  targetName: string;
  status: 'ACTIVE' | 'ARCHIVED';
  readinessAtStart: number;
  currentReadiness: number;
  completionPercent: number;
  steps: LearningPathStep[];
  radarSkills: LearningPathRadarSkill[];
  history: LearningPathHistoryItem[];
  createdAt: string;
}
