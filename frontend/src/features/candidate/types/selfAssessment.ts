export interface SelfAssessmentSkillCriteria {
  readonly skillId: number;
  readonly skillCode: string;
  readonly skillName: string;
  readonly description: string | null;
  readonly weight: number;
}

export interface SelfAssessmentTemplate {
  readonly templateId: number;
  readonly templateName: string;
  readonly position: string;
  readonly lastSubmittedAt: string | null;
  readonly nextAvailableAt: string | null;
  readonly canSubmit: boolean;
  readonly criteria: readonly SelfAssessmentSkillCriteria[];
}

export interface SelfAssessmentScoreRequest {
  readonly skillId: number;
  readonly score: number;
  readonly note: string | null;
}

export interface SubmitSelfAssessmentRequest {
  readonly templateId: number;
  readonly scores: readonly SelfAssessmentScoreRequest[];
}

export interface SubmitSelfAssessmentResponse {
  readonly id: number;
  readonly submittedAt: string;
}
