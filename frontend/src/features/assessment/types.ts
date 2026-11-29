export type EvaluationContext = 'INTERNSHIP' | 'INTERVIEW';

export interface EvaluationCriterion {
  readonly id: number;
  readonly skillId: number | null;
  readonly description: string;
  /** Percentage weight on a 0.01..100.00 scale (template criteria sum to 100.00). */
  readonly weight: number;
}

export interface EvaluationTemplate {
  readonly id: number;
  readonly name: string;
  readonly position: string | null;
  readonly context: EvaluationContext | string;
  readonly active: boolean;
  readonly criteria: readonly EvaluationCriterion[];
}

export type MentorEvaluationStatus = 'NOT_STARTED' | 'DRAFT' | 'SUBMITTED';

export interface MentorEvaluationTask {
  readonly userId: number;
  readonly fullName: string;
  readonly email: string;
  readonly evaluationId: number | null;
  readonly status: MentorEvaluationStatus;
  readonly batchId: string | null;
  readonly batchName: string | null;
  readonly interviewRoundId: number | null;
  readonly roundNo?: number | null;
  readonly roundName?: string | null;
  readonly deadline?: string | null;
}

export interface MentorEvaluationTasksResponse {
  readonly context: EvaluationContext;
  readonly batchId: string | null;
  readonly total: number;
  readonly remainingCount: number;
  readonly items: readonly MentorEvaluationTask[];
}

export interface MentorCandidateSkillSummary {
  readonly skillId: number;
  readonly skillCode: string;
  readonly skillName: string;
  readonly verifiedScore: number | null;
  readonly selfScore: number | null;
  readonly level: string | null;
}

export interface MentorInternshipTaskSummary {
  readonly id: number;
  readonly title: string;
  readonly acceptedScore: number | null;
  readonly acceptedAt: string | null;
}

export interface MentorCandidateSummaryResponse {
  readonly userId: number;
  readonly skills: readonly MentorCandidateSkillSummary[];
  readonly internshipTasks: readonly MentorInternshipTaskSummary[];
}

export type EvaluationStatus = 'DRAFT' | 'SUBMITTED';

export interface EvaluationTemplateCriterionSummary {
  readonly criterionId: number;
  readonly skillId: number | null;
  readonly skillCode: string | null;
  readonly skillName: string | null;
  readonly description: string;
  readonly weight: number;
}

export interface EvaluationScore {
  readonly id: number | null;
  readonly criterionId: number;
  readonly score: number | null;
  readonly comment: string | null;
  readonly skillId?: number | null;
  readonly skillCode?: string | null;
  readonly skillName?: string | null;
  readonly criterionDescription?: string | null;
  readonly weight?: number | null;
}

export interface EvaluationResponse {
  readonly id: number;
  readonly templateId: number;
  readonly userId: number;
  readonly mentorId: number;
  readonly context: EvaluationContext;
  readonly batchId: string | null;
  readonly interviewRoundId: number | null;
  readonly status: EvaluationStatus;
  readonly overallComment: string | null;
  readonly submittedAt: string | null;
  readonly scores: readonly EvaluationScore[];
  readonly templateName?: string | null;
  readonly templatePosition?: string | null;
  readonly templateActive?: boolean | null;
  readonly templateCriteria?: readonly EvaluationTemplateCriterionSummary[] | null;
}

export interface CreateEvaluationRequest {
  readonly templateId: number;
  readonly userId: number;
  readonly context: EvaluationContext;
  readonly batchId: string | null;
  readonly interviewRoundId: number | null;
  readonly overallComment: string | null;
  readonly scores: ReadonlyArray<{
    readonly criterionId: number;
    readonly score: number | null;
    readonly comment: string | null;
  }>;
}

export interface UpdateEvaluationRequest {
  readonly overallComment: string | null;
  readonly scores: ReadonlyArray<{
    readonly criterionId: number;
    readonly score: number | null;
    readonly comment: string | null;
  }>;
}
