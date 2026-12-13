export interface InternshipTask {
  readonly id: number;
  readonly title: string;
  readonly acceptedScore: number | null;
  readonly acceptedAt: string | null;
}

export interface WeeklyAcceptedTask {
  readonly weekStart: string;
  readonly taskCount: number;
}

export interface InternshipMentorComment {
  readonly mentorId: number;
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

export interface InternshipDetail extends Omit<CandidateInternship, 'tasks'> {
  readonly acceptedTaskCount: number;
  readonly averageAcceptedScore: number | null;
  readonly acceptedTasks: readonly InternshipTask[];
  readonly weeklyAcceptedTasks: readonly WeeklyAcceptedTask[];
  readonly mentorComment: InternshipMentorComment | null;
}

export type CandidateInternshipsData = readonly CandidateInternship[];