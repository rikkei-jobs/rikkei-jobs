import { request } from '../../../shared/api/httpClient';

export type ModerationStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CLOSED';

export interface StaffJobItem {
  readonly id: number;
  readonly title: string;
  readonly companyId: number;
  readonly companyName: string;
  readonly city: string | null;
  readonly deadline: string;
  readonly status: string;
  readonly submittedAt: string | null;
  readonly rejectionReason: string | null;
}

export interface StaffJobPage {
  readonly items: readonly StaffJobItem[];
  readonly page: number;
  readonly totalItems: number;
  readonly totalPages: number;
}

export interface StaffJobDetail {
  readonly id: number;
  readonly title: string;
  readonly companyName: string;
  readonly location: string | null;
  readonly salaryRange: string | null;
  readonly deadline: string;
  readonly description: string | null;
  readonly requirements: string | null;
  readonly benefits: string | null;
  readonly quantity: number | null;
  readonly status: string;
  readonly rejectionReason: string | null;
  readonly skills: readonly {
    readonly skillCode: string;
    readonly skillName: string;
    readonly minScore: number;
    readonly required: boolean;
  }[];
}

export interface CompanyHistoryEntry {
  readonly id: number;
  readonly action: 'LOCK' | 'UNLOCK' | 'APPROVE_JD' | 'REJECT_JD';
  readonly targetId: number | null;
  readonly targetTitle: string | null;
  readonly reason: string | null;
  readonly staffName: string | null;
  readonly createdAt: string;
}

export interface CompanyHistoryPage {
  readonly items: readonly CompanyHistoryEntry[];
  readonly page: number;
  readonly totalPages: number;
}

export function fetchStaffJobs(
  status: ModerationStatus,
  page: number,
  signal?: AbortSignal,
): Promise<StaffJobPage> {
  return request<StaffJobPage>(`/api/v1/staff/jobs?status=${status}&page=${page}&size=20`, {
    signal,
  });
}

export function fetchStaffJob(jobId: number, signal?: AbortSignal): Promise<StaffJobDetail> {
  return request<StaffJobDetail>(`/api/v1/staff/jobs/${jobId}`, { signal });
}

export function approveStaffJob(jobId: number): Promise<StaffJobDetail> {
  return request<StaffJobDetail>(`/api/v1/staff/jobs/${jobId}/approve`, { method: 'POST' });
}

export function rejectStaffJob(jobId: number, reason: string): Promise<StaffJobDetail> {
  return request<StaffJobDetail>(`/api/v1/staff/jobs/${jobId}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export function closeStaffJob(jobId: number): Promise<StaffJobDetail> {
  return request<StaffJobDetail>(`/api/v1/staff/jobs/${jobId}/close`, { method: 'POST' });
}

export function lockStaffCompany(companyId: number, reason: string): Promise<void> {
  return request<void>(`/api/v1/staff/companies/${companyId}/lock`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export function unlockStaffCompany(companyId: number): Promise<void> {
  return request<void>(`/api/v1/staff/companies/${companyId}/unlock`, { method: 'POST' });
}

export function fetchCompanyHistory(
  companyId: number,
  page: number,
  signal?: AbortSignal,
): Promise<CompanyHistoryPage> {
  return request<CompanyHistoryPage>(
    `/api/v1/staff/companies/${companyId}/history?page=${page}&size=10`,
    { signal },
  );
}
