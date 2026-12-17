import { ApiError } from '../../../shared/api/auth';
import { request } from '../../../shared/api/httpClient';
import type { JobMatchSkillItem } from '../../../shared/api/jobMatch';
import type {
  HrJobApplicationSummary,
  HrJobStatusFilter,
  HrJobSummaryPageResponse,
  JobApplicationStatusCounts,
} from '../../company/types/hrJob.types';
import type { ContactAccessVia, ContactRequestResponse } from '../types';

export type JobInvitationStatus = 'SENT' | 'APPLIED' | 'DECLINED';

export interface SourcedCandidateItem {
  readonly userId: number;
  readonly fullName: string;
  readonly classCode: string | null;
  readonly courseName: string | null;
  readonly headline: string | null;
  readonly avatarUrl: string | null;
  readonly matchScore: number;
  readonly belowMinimum: boolean;
  readonly met: readonly JobMatchSkillItem[];
  readonly missing: readonly JobMatchSkillItem[];
  readonly shortlisted: boolean;
  readonly invitationStatus: JobInvitationStatus | null;
  readonly canSeeContact?: boolean;
  readonly accessVia?: ContactAccessVia | null;
  readonly latestContactRequest?: ContactRequestResponse | null;
}

export interface SourcedCandidatesPageResponse {
  readonly items: readonly SourcedCandidateItem[];
  readonly page: number;
  readonly size: number;
  readonly totalItems: number;
  readonly totalPages: number;
}

export interface ShortlistCandidateItem {
  readonly userId: number;
  readonly fullName: string;
  readonly classCode: string | null;
  readonly courseName: string | null;
  readonly headline: string | null;
  readonly avatarUrl: string | null;
  readonly matchScore: number;
  readonly belowMinimum: boolean;
  readonly met: readonly JobMatchSkillItem[];
  readonly missing: readonly JobMatchSkillItem[];
  readonly note: string | null;
  readonly shortlistedAt: string;
  readonly invitationStatus: JobInvitationStatus | null;
  readonly canSeeContact?: boolean;
  readonly accessVia?: ContactAccessVia | null;
  readonly latestContactRequest?: ContactRequestResponse | null;
}

export interface ShortlistMutationResponse {
  readonly id: number;
  readonly jobId: number;
  readonly userId: number;
  readonly note: string | null;
  readonly createdBy: number;
  readonly createdAt: string;
}

export interface JobInvitationSummary {
  readonly id: number;
  readonly jobId: number;
  readonly userId: number;
  readonly status: JobInvitationStatus;
  readonly message: string;
  readonly createdAt: string;
}

export interface CandidateInvitationItem {
  readonly id: number;
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyName: string;
  readonly jobStatus: string;
  readonly jobDeadline: string;
  readonly jobEligibleToApply: boolean;
  readonly message: string;
  readonly status: JobInvitationStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface FetchHrJobsSummaryParams {
  readonly status?: HrJobStatusFilter;
  readonly page?: number;
  readonly size?: number;
}

export interface FetchJobCandidatesParams {
  readonly minScore?: number;
  readonly skillIds?: readonly number[];
  readonly page?: number;
  readonly size?: number;
}

const EMPTY_STATUS_COUNTS: JobApplicationStatusCounts = {
  submitted: 0,
  screening: 0,
  interview: 0,
  offer: 0,
  hired: 0,
  rejected: 0,
};

function normalizeSummaryItem(raw: HrJobApplicationSummary): HrJobApplicationSummary {
  return {
    ...raw,
    statusCounts: raw.statusCounts ?? EMPTY_STATUS_COUNTS,
    totalApplications: typeof raw.totalApplications === 'number' ? raw.totalApplications : 0,
    shortlistCount: typeof raw.shortlistCount === 'number' ? raw.shortlistCount : 0,
  };
}

function normalizeSourcedCandidate(raw: SourcedCandidateItem): SourcedCandidateItem {
  return {
    ...raw,
    met: Array.isArray(raw.met) ? raw.met : [],
    missing: Array.isArray(raw.missing) ? raw.missing : [],
    shortlisted: Boolean(raw.shortlisted),
    invitationStatus: raw.invitationStatus ?? null,
    canSeeContact: Boolean(raw.canSeeContact),
    accessVia: raw.accessVia ?? null,
    latestContactRequest: raw.latestContactRequest ?? null,
  };
}

function normalizeShortlistCandidate(raw: ShortlistCandidateItem): ShortlistCandidateItem {
  return {
    ...raw,
    met: Array.isArray(raw.met) ? raw.met : [],
    missing: Array.isArray(raw.missing) ? raw.missing : [],
    invitationStatus: raw.invitationStatus ?? null,
    canSeeContact: Boolean(raw.canSeeContact),
    accessVia: raw.accessVia ?? null,
    latestContactRequest: raw.latestContactRequest ?? null,
  };
}

export async function fetchHrJobsSummary(
  params: FetchHrJobsSummaryParams = {},
  signal?: AbortSignal,
): Promise<HrJobSummaryPageResponse> {
  const page = params.page ?? 1;
  const size = params.size ?? 10;
  const search = new URLSearchParams();
  search.set('page', String(page));
  search.set('size', String(size));
  if (params.status && params.status !== 'ALL') {
    search.set('status', params.status);
  }

  const raw = await request<
    Partial<HrJobSummaryPageResponse> & { readonly content?: readonly HrJobApplicationSummary[] }
  >(`/api/v1/companies/me/jobs/summary?${search.toString()}`, { signal });

  const rawItems = Array.isArray(raw.items)
    ? raw.items
    : Array.isArray(raw.content)
      ? raw.content
      : [];
  const items = rawItems.map(normalizeSummaryItem);
  const resolvedSize = typeof raw.size === 'number' && raw.size > 0 ? raw.size : size;
  const totalItems = typeof raw.totalItems === 'number' ? raw.totalItems : items.length;
  const totalPages =
    typeof raw.totalPages === 'number'
      ? raw.totalPages
      : Math.max(1, Math.ceil(totalItems / resolvedSize));

  return {
    items,
    page: typeof raw.page === 'number' && raw.page > 0 ? raw.page : page,
    size: resolvedSize,
    totalItems,
    totalPages,
  };
}

export async function fetchJobCandidates(
  jobId: number,
  params: FetchJobCandidatesParams = {},
  signal?: AbortSignal,
): Promise<SourcedCandidatesPageResponse> {
  const page = params.page ?? 1;
  const size = params.size ?? 12;
  const search = new URLSearchParams();
  search.set('page', String(page));
  search.set('size', String(size));
  if (
    typeof params.minScore === 'number' &&
    Number.isFinite(params.minScore) &&
    params.minScore > 0
  ) {
    search.set('minScore', String(Math.round(params.minScore)));
  }
  if (params.skillIds && params.skillIds.length > 0) {
    params.skillIds.forEach((skillId) => {
      search.append('skillIds', String(skillId));
    });
  }

  const raw = await request<
    Partial<SourcedCandidatesPageResponse> & { readonly content?: readonly SourcedCandidateItem[] }
  >(`/api/v1/jobs/${jobId}/candidates?${search.toString()}`, { signal });

  const rawItems = Array.isArray(raw.items)
    ? raw.items
    : Array.isArray(raw.content)
      ? raw.content
      : [];
  const items = rawItems.map(normalizeSourcedCandidate);
  const resolvedSize = typeof raw.size === 'number' && raw.size > 0 ? raw.size : size;
  const totalItems = typeof raw.totalItems === 'number' ? raw.totalItems : items.length;
  const totalPages =
    typeof raw.totalPages === 'number'
      ? raw.totalPages
      : Math.max(1, Math.ceil(totalItems / resolvedSize));

  return {
    items,
    page: typeof raw.page === 'number' && raw.page > 0 ? raw.page : page,
    size: resolvedSize,
    totalItems,
    totalPages,
  };
}

export async function fetchJobShortlist(
  jobId: number,
  signal?: AbortSignal,
): Promise<ShortlistCandidateItem[]> {
  const raw = await request<
    readonly ShortlistCandidateItem[] | { readonly items?: readonly ShortlistCandidateItem[] }
  >(`/api/v1/jobs/${jobId}/shortlist`, { signal });

  const items = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && 'items' in raw && Array.isArray(raw.items)
      ? raw.items
      : [];

  return items.map(normalizeShortlistCandidate);
}

export async function shortlistCandidate(
  jobId: number,
  userId: number,
  note?: string | null,
  signal?: AbortSignal,
): Promise<ShortlistMutationResponse> {
  return request<ShortlistMutationResponse>(`/api/v1/jobs/${jobId}/shortlist/${userId}`, {
    method: 'POST',
    body: JSON.stringify({ note: note ?? null }),
    signal,
  });
}

export async function removeCandidateFromShortlist(
  jobId: number,
  userId: number,
  signal?: AbortSignal,
): Promise<void> {
  await request<void>(`/api/v1/jobs/${jobId}/shortlist/${userId}`, {
    method: 'DELETE',
    signal,
  });
}

export async function inviteCandidateToJob(
  jobId: number,
  userId: number,
  message: string,
  signal?: AbortSignal,
): Promise<JobInvitationSummary> {
  return request<JobInvitationSummary>(`/api/v1/jobs/${jobId}/invite/${userId}`, {
    method: 'POST',
    body: JSON.stringify({ message }),
    signal,
  });
}

export async function fetchMyInvitations(signal?: AbortSignal): Promise<CandidateInvitationItem[]> {
  const raw = await request<
    readonly CandidateInvitationItem[] | { readonly items?: readonly CandidateInvitationItem[] }
  >('/api/v1/me/invitations', { signal });

  return Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && 'items' in raw && Array.isArray(raw.items)
      ? [...raw.items]
      : [];
}

export async function declineMyInvitation(
  invitationId: number,
  signal?: AbortSignal,
): Promise<CandidateInvitationItem> {
  return request<CandidateInvitationItem>(`/api/v1/me/invitations/${invitationId}/decline`, {
    method: 'POST',
    signal,
  });
}

export function mapJobCandidateError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 401) {
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    }
    if (err.status === 403) {
      return 'Bạn không có quyền thực hiện thao tác này.';
    }
    if (err.status === 404) {
      return 'Không tìm thấy tin tuyển dụng, ứng viên hoặc lời mời yêu cầu.';
    }
    if (err.status === 409) {
      return err.message?.trim()
        ? err.message
        : 'Trạng thái hiện tại không cho phép thực hiện thao tác này.';
    }
    if (err.status === 400) {
      return err.message?.trim() ? err.message : 'Dữ liệu gửi lên chưa hợp lệ.';
    }
  }
  return fallback;
}
