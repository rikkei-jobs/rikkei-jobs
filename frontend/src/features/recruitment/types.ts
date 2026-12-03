export type ApplicationStatus =
  'SUBMITTED' | 'SCREENING' | 'INTERVIEW' | 'OFFER' | 'HIRED' | 'REJECTED' | 'WITHDRAWN';

export type InterviewResult = 'PENDING' | 'PASS' | 'FAIL';

export type OfferStatus = 'SENT' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';

export interface InterviewRound {
  readonly id: number;
  readonly applicationId: number;
  readonly roundNo: number;
  readonly name: string;
  readonly interviewerEmail: string;
  readonly scheduledAt: string | null;
  readonly result: InterviewResult;
  readonly score: number | null;
  readonly note: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ApplicationStatusHistory {
  readonly id: number;
  readonly fromStatus: ApplicationStatus | null;
  readonly toStatus: ApplicationStatus;
  readonly actorId: number;
  readonly note: string | null;
  readonly createdAt: string;
}

export interface OfferInfo {
  readonly id: number;
  readonly applicationId: number;
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyId: number | null;
  readonly companyName: string;
  readonly candidateUserId: number;
  readonly candidateName: string;
  readonly candidateEmail: string;
  readonly position: string;
  readonly salary: string;
  readonly startDate: string;
  readonly workLocation: string;
  readonly note: string | null;
  readonly responseDeadline: string;
  readonly status: OfferStatus;
  readonly respondedAt: string | null;
  readonly declineReason: string | null;
  readonly confirmedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface EmploymentRecord {
  readonly id: number;
  readonly userId: number;
  readonly companyId: number;
  readonly companyName: string;
  readonly jobId: number;
  readonly applicationId: number | null;
  readonly position: string;
  readonly startDate: string;
  readonly confirmedAt: string | null;
  readonly createdAt: string;
}

export interface ApplicationProcessDetail {
  readonly id: number;
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyId: number | null;
  readonly companyName: string;
  readonly candidateUserId: number;
  readonly candidateName: string;
  readonly candidateEmail: string;
  readonly cvId: number | null;
  readonly cvSnapshotUrl: string;
  readonly coverLetter: string | null;
  readonly status: ApplicationStatus;
  readonly matchScore: number;
  readonly canWithdraw: boolean;
  readonly canSendOffer: boolean;
  readonly allowedTransitions: readonly ApplicationStatus[];
  readonly rounds: readonly InterviewRound[];
  readonly histories: readonly ApplicationStatusHistory[];
  readonly offer: OfferInfo | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface StaffApplicationSummary {
  readonly id: number;
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyId: number | null;
  readonly companyName: string;
  readonly candidateUserId: number;
  readonly candidateName: string;
  readonly candidateEmail: string;
  readonly status: ApplicationStatus;
  readonly roundCount: number;
  readonly matchScore: number;
  readonly hasOffer: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface RecruitmentPageResponse<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export interface CreateOfferPayload {
  readonly position: string;
  readonly salary: string;
  readonly startDate: string;
  readonly workLocation: string;
  readonly note?: string;
  readonly responseDeadline: string;
}

export interface DeclineOfferPayload {
  readonly reason: string;
}

export interface CreateInterviewRoundPayload {
  readonly name: string;
  readonly interviewerEmail: string;
  readonly scheduledAt?: string | null;
}

export interface UpdateInterviewRoundPayload {
  readonly result: InterviewResult;
  readonly score?: number | null;
  readonly note?: string;
}

export interface TransitionApplicationPayload {
  readonly toStatus: ApplicationStatus;
  readonly note?: string;
}
