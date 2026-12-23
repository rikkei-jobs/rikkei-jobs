export interface InternshipTask {
  readonly id: number;
  readonly title: string;
  readonly acceptedScore: number | null;
  readonly acceptedAt: string | null;
}

export interface WeeklyAcceptedTask {
  readonly weekStart: string;
  readonly weekLabel: string;
  readonly acceptedCount: number;
}

export interface InternshipMentorComment {
  readonly evaluationId: number;
  readonly mentorId: number;
  readonly mentorName: string;
  readonly batchId: string | null;
  readonly overallComment: string | null;
  readonly submittedAt: string | null;
}

export interface CandidateInternship {
  readonly id: number;
  readonly batchId: string;
  readonly batchName: string | null;
  readonly groupName: string | null;
  readonly topicName: string | null;
  readonly mentorEmail: string | null;
  readonly startDate: string | null;
  readonly endDate: string | null;
  readonly finalScore: number | null;
  readonly syncedAt: string | null;
  readonly tasks: readonly InternshipTask[];
}

export interface InternshipDetail {
  readonly id: number;
  readonly userId: number;
  readonly batchId: string;
  readonly batchName: string | null;
  readonly topicName: string | null;
  readonly groupName: string | null;
  readonly mentorEmail: string | null;
  readonly startDate: string | null;
  readonly endDate: string | null;
  readonly finalScore: number | null;
  readonly averageAcceptedScore: number | null;
  readonly acceptedTaskCount: number;
  readonly inProgress: boolean;
  readonly syncedAt: string | null;
  readonly weeklyAcceptedTasks: readonly WeeklyAcceptedTask[];
  readonly tasks: readonly InternshipTask[];
  readonly mentorComments: readonly InternshipMentorComment[];
}

export type CandidateInternshipsData = readonly CandidateInternship[];
