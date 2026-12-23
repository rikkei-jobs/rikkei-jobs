import { httpClient } from '../../../shared/api/httpClient';
import type {
  PublicJobDetailResponse,
  PublicJobFacetsResponse,
  PublicJobSearchParams,
  PublicJobSearchResponse,
} from '../types';

export async function searchPublicJobs(
  params: PublicJobSearchParams = {},
  signal?: AbortSignal,
  /** Sends the access token so a candidate gets match scores. */
  asCandidate = false,
): Promise<PublicJobSearchResponse> {
  const query = new URLSearchParams();

  if (typeof params.q === 'string') {
    const trimmedQuery = params.q.trim();
    if (trimmedQuery.length > 0) {
      query.set('q', trimmedQuery);
    }
  }

  if (typeof params.location === 'string') {
    const trimmedLocation = params.location.trim();
    if (trimmedLocation.length > 0) {
      query.set('location', trimmedLocation);
    }
  }

  if (Array.isArray(params.skillCode)) {
    const seen = new Set<string>();
    for (const rawCode of params.skillCode) {
      if (typeof rawCode !== 'string') {
        continue;
      }
      const trimmedCode = rawCode.trim();
      if (trimmedCode.length > 0 && !seen.has(trimmedCode)) {
        seen.add(trimmedCode);
        query.append('skillCode', trimmedCode);
      }
    }
  }

  for (const key of ['position', 'level', 'type'] as const) {
    const value = params[key]?.trim();
    if (value) {
      query.set(key, value);
    }
  }

  if (params.sort === 'newest' || params.sort === 'match' || params.sort === 'deadline_asc') {
    query.set('sort', params.sort);
  }

  if (typeof params.page === 'number' && Number.isFinite(params.page) && params.page >= 1) {
    query.set('page', String(Math.floor(params.page)));
  }

  if (typeof params.size === 'number' && Number.isFinite(params.size) && params.size >= 1) {
    query.set('size', String(Math.min(Math.floor(params.size), 50)));
  }

  const queryString = query.toString();
  const endpoint = queryString ? `/api/v1/public/jobs?${queryString}` : '/api/v1/public/jobs';

  return httpClient.request<PublicJobSearchResponse>(endpoint, {
    method: 'GET',
    skipAuth: !asCandidate,
    signal,
  });
}

export async function fetchPublicJobFacets(signal?: AbortSignal): Promise<PublicJobFacetsResponse> {
  return httpClient.request<PublicJobFacetsResponse>('/api/v1/public/jobs/facets', {
    method: 'GET',
    skipAuth: true,
    signal,
  });
}

export async function fetchPublicJobDetail(
  jobId: number | string,
  signal?: AbortSignal,
  /** Sends the access token so the view is recorded with the candidate's id. */
  asCandidate = false,
): Promise<PublicJobDetailResponse> {
  const safeId = encodeURIComponent(String(jobId).trim());
  return httpClient.request<PublicJobDetailResponse>(`/api/v1/public/jobs/${safeId}`, {
    method: 'GET',
    skipAuth: !asCandidate,
    signal,
  });
}

export const publicJobsApi = {
  searchPublicJobs,
  fetchPublicJobFacets,
  fetchPublicJobDetail,
};

export default publicJobsApi;
