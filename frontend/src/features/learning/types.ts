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
