import { request } from '../../../shared/api/httpClient';
import type {
  HrJobDetail,
  HrJobPageResponse,
  HrJobSkillInput,
  HrJobStatusFilter,
  HrJobSummary,
  SaveHrJobRequest,
  SkillCatalogItem,
} from '../types/hrJob.types';

export interface FetchMyCompanyJobsParams {
  readonly status?: HrJobStatusFilter;
  readonly page?: number;
  readonly size?: number;
}

interface RawHrJobPageResponse extends Partial<HrJobPageResponse> {
  readonly content?: readonly HrJobSummary[];
}

function normalizeJobPageResponse(
  raw: RawHrJobPageResponse,
  fallbackPage: number,
  fallbackSize: number,
): HrJobPageResponse {
  const items = Array.isArray(raw.items)
    ? raw.items
    : Array.isArray(raw.content)
      ? raw.content
      : [];
  const size = typeof raw.size === 'number' && raw.size > 0 ? raw.size : fallbackSize;
  const totalItems = typeof raw.totalItems === 'number' ? raw.totalItems : items.length;
  const totalPages =
    typeof raw.totalPages === 'number' ? raw.totalPages : Math.max(1, Math.ceil(totalItems / size));

  return {
    items,
    page: typeof raw.page === 'number' && raw.page > 0 ? raw.page : fallbackPage,
    size,
    totalItems,
    totalPages,
  };
}

export async function fetchSkillCatalog(signal?: AbortSignal): Promise<SkillCatalogItem[]> {
  return request<SkillCatalogItem[]>('/api/v1/skills', { signal });
}

export async function fetchMyCompanyJobs(
  params: FetchMyCompanyJobsParams = {},
  signal?: AbortSignal,
): Promise<HrJobPageResponse> {
  const page = params.page ?? 1;
  const size = params.size ?? 10;
  const search = new URLSearchParams();
  search.set('page', String(page));
  search.set('size', String(size));
  if (params.status && params.status !== 'ALL') {
    search.set('status', params.status);
  }

  const raw = await request<RawHrJobPageResponse>(
    `/api/v1/companies/me/jobs?${search.toString()}`,
    { signal },
  );
  return normalizeJobPageResponse(raw, page, size);
}

export async function fetchJobDetail(jobId: number, signal?: AbortSignal): Promise<HrJobDetail> {
  return request<HrJobDetail>(`/api/v1/jobs/${jobId}`, { signal });
}

export async function createHrJob(
  payload: SaveHrJobRequest,
  signal?: AbortSignal,
): Promise<HrJobDetail> {
  return request<HrJobDetail>('/api/v1/jobs', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function updateHrJob(
  jobId: number,
  payload: SaveHrJobRequest,
  signal?: AbortSignal,
): Promise<HrJobDetail> {
  return request<HrJobDetail>(`/api/v1/jobs/${jobId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function updateHrJobSkills(
  jobId: number,
  skills: readonly HrJobSkillInput[],
  signal?: AbortSignal,
): Promise<HrJobDetail> {
  return request<HrJobDetail>(`/api/v1/jobs/${jobId}/skills`, {
    method: 'PUT',
    body: JSON.stringify(skills),
    signal,
  });
}

export async function submitHrJob(jobId: number, signal?: AbortSignal): Promise<HrJobDetail> {
  return request<HrJobDetail>(`/api/v1/jobs/${jobId}/submit`, {
    method: 'POST',
    signal,
  });
}

export async function closeHrJob(jobId: number, signal?: AbortSignal): Promise<HrJobDetail> {
  return request<HrJobDetail>(`/api/v1/jobs/${jobId}/close`, {
    method: 'POST',
    signal,
  });
}
