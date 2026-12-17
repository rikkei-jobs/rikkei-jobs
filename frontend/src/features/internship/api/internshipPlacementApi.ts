import { request } from '../../../shared/api/httpClient';
import type { InternshipMentorComment, InternshipTask, WeeklyAcceptedTask } from '../types';

export interface ActivePlacementSummary {
  readonly placementId: number;
  readonly userId: number;
  readonly fullName: string | null;
  readonly email: string | null;
  readonly applicationId: number;
  readonly batchId: string;
  readonly placedAt: string;
}

export interface InternshipDemand {
  readonly jobId: number;
  readonly title: string;
  readonly companyId: number;
  readonly companyName: string;
  readonly preferredBatch: string | null;
  readonly durationWeeks: number | null;
  readonly deadline: string | null;
  readonly hiredWaitingPlacement: number;
  readonly activePlacements: readonly ActivePlacementSummary[];
}

export interface CreateInternshipPlacementRequest {
  readonly jobId: number;
  readonly userId: number;
  readonly batchId: string;
}

export interface InternshipPlacement {
  readonly id: number;
  readonly jobId: number;
  readonly userId: number;
  readonly applicationId: number;
  readonly batchId: string;
  readonly status: 'PLACED' | 'CANCELLED';
  readonly placedBy: number;
  readonly placedAt: string;
}

export interface CompanyInternBatchDetail {
  readonly placementId: number;
  readonly jobId: number;
  readonly jobTitle: string | null;
  readonly applicationId: number;
  readonly batchId: string;
  readonly batchName: string | null;
  readonly placementStatus: string;
  readonly placedAt: string;
  readonly internshipId: number | null;
  readonly topicName: string | null;
  readonly groupName: string | null;
  readonly mentorEmail: string | null;
  readonly startDate: string | null;
  readonly endDate: string | null;
  readonly finalScore: number | null;
  readonly averageAcceptedScore: number | null;
  readonly acceptedTaskCount: number;
  readonly inProgress: boolean;
  readonly weeklyAcceptedTasks: readonly WeeklyAcceptedTask[];
  readonly tasks: readonly InternshipTask[];
  readonly mentorComments: readonly InternshipMentorComment[];
}

export interface CompanyInternDetail {
  readonly userId: number;
  readonly fullName: string | null;
  readonly email: string | null;
  readonly lmsUserId: string | null;
  readonly companyId: number;
  readonly batches: readonly CompanyInternBatchDetail[];
}

export interface CompanyIntern {
  readonly placementId: number;
  readonly userId: number;
  readonly fullName: string | null;
  readonly email: string | null;
  readonly jobId: number | null;
  readonly jobTitle: string | null;
  readonly batchId: string;
  readonly batchName: string | null;
  readonly groupName: string | null;
  readonly topicName: string | null;
  readonly startDate: string | null;
  readonly endDate: string | null;
  readonly mentorEmail: string | null;
  readonly acceptedTaskCount: number;
  readonly progressScore: number | null;
  readonly finalScore: number | null;
  readonly placedAt: string;
}

export const fetchInternshipDemands = (signal?: AbortSignal): Promise<InternshipDemand[]> =>
  request<InternshipDemand[]>('/api/v1/staff/internship-demands', {
    method: 'GET',
    signal,
  });

export const createInternshipPlacement = (
  payload: CreateInternshipPlacementRequest,
): Promise<InternshipPlacement> =>
  request<InternshipPlacement>('/api/v1/staff/internship-placements', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const cancelInternshipPlacement = (id: number): Promise<InternshipPlacement> =>
  request<InternshipPlacement>(`/api/v1/staff/internship-placements/${id}/cancel`, {
    method: 'POST',
  });

export const fetchCompanyInterns = (signal?: AbortSignal): Promise<CompanyIntern[]> =>
  request<CompanyIntern[]>('/api/v1/companies/me/interns', {
    method: 'GET',
    signal,
  });

export const fetchCompanyInternDetail = (
  userId: number,
  signal?: AbortSignal,
): Promise<CompanyInternDetail> =>
  request<CompanyInternDetail>(`/api/v1/companies/me/interns/${userId}`, {
    method: 'GET',
    signal,
  });
