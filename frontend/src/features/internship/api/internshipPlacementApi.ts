import { request } from '../../../shared/api/httpClient';
import type { InternshipDetail } from '../types';

export interface InternshipDemand {
  readonly jobId: number;
  readonly title: string;
  readonly companyId: number;
  readonly companyName: string;
  readonly preferredBatch: string | null;
  readonly durationWeeks: number | null;
  readonly deadline: string | null;
  readonly hiredWaitingPlacement: number;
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

export interface CompanyInternshipDetail {
  readonly placementId: number;
  readonly jobId: number;
  readonly jobTitle: string;
  readonly batchId: string;
  readonly internship: InternshipDetail | null;
}

export interface CompanyInternDetail {
  readonly userId: number;
  readonly fullName: string | null;
  readonly email: string | null;
  readonly internships: readonly CompanyInternshipDetail[];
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

export const fetchInternshipDemands = (
  signal?: AbortSignal,
): Promise<InternshipDemand[]> =>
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

export const fetchCompanyInterns = (
  signal?: AbortSignal,
): Promise<CompanyIntern[]> =>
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