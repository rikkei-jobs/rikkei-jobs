export type InterviewPracticeStatus = 'IN_PROGRESS' | 'DONE';

export type PracticeQuestionType = 'TECH' | 'BEHAVIOR';

export interface InterviewPracticeQuestion {
  readonly id: number;
  readonly practiceId: number;
  readonly qOrder: number;
  readonly question: string;
  readonly type: PracticeQuestionType;
  readonly answer: string | null;
  readonly score: number | null;
  readonly feedback: string | null;
  readonly suggestion: string | null;
}

export interface InterviewPractice {
  readonly id: number;
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyName: string;
  readonly status: InterviewPracticeStatus;
  readonly overallScore: number | null;
  readonly summary: string | null;
  readonly createdAt: string;
  readonly questions: readonly InterviewPracticeQuestion[];
}

export interface InterviewPracticeSummary {
  readonly id: number;
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyName: string;
  readonly status: InterviewPracticeStatus;
  readonly overallScore: number | null;
  readonly summary: string | null;
  readonly answeredCount: number;
  readonly totalQuestions: number;
  readonly createdAt: string;
}

export interface InterviewPracticePage {
  readonly items: readonly InterviewPracticeSummary[];
  readonly page: number;
  readonly size: number;
  readonly totalItems: number;
  readonly totalPages: number;
}
