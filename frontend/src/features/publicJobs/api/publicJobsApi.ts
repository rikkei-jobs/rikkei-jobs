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

  if (params.sort === 'newest' || params.sort === 'deadline_asc') {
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
    skipAuth: true,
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
): Promise<PublicJobDetailResponse> {
  const safeId = encodeURIComponent(String(jobId).trim());
  return httpClient.request<PublicJobDetailResponse>(`/api/v1/public/jobs/${safeId}`, {
    method: 'GET',
    skipAuth: true,
    signal,
  });
}

export const publicJobsApi = {
  searchPublicJobs,
  fetchPublicJobFacets,
  fetchPublicJobDetail,
};

export default publicJobsApi;
