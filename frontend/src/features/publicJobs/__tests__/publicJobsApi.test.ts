import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../shared/api/auth';
import {
  resetAuthSessionState,
  setAuthSessionHandlers,
  setAuthToken,
} from '../../../shared/api/httpClient';
import { fetchPublicJobDetail, fetchPublicJobFacets, searchPublicJobs } from '../api/publicJobsApi';
import type {
  PublicJobDetailResponse,
  PublicJobFacetsResponse,
  PublicJobSearchResponse,
} from '../types';

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('publicJobsApi', () => {
  beforeEach(() => {
    setAuthToken(null);
    setAuthSessionHandlers({});
    resetAuthSessionState();
  });

  afterEach(() => {
    setAuthToken(null);
    setAuthSessionHandlers({});
    resetAuthSessionState();
    vi.restoreAllMocks();
  });

  it('searchPublicJobs serializes query params cleanly and omits Authorization even when a token is in memory', async () => {
    setAuthToken('sensitive-in-memory-jwt');

    const payload: PublicJobSearchResponse = {
      items: [
        {
          id: 1,
          title: 'Kỹ sư Lập trình Java Backend',
          companyId: 1,
          companyName: 'Rikkeisoft',
          companyLogoUrl: null,
          location: 'Hà Nội',
          salaryRange: '15 - 25 triệu',
          deadline: '2027-12-31T16:59:59Z',
          createdAt: '2026-11-01T08:00:00Z',
          requiredSkills: [
            {
              skillCode: 'JAVA',
              skillName: 'Lập trình Java',
              requiredLevel: 75,
              mandatory: true,
            },
          ],
        },
      ],
      page: 2,
      size: 20,
      totalItems: 21,
      totalPages: 2,
    };

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(createJsonResponse(payload));
    const controller = new AbortController();

    const result = await searchPublicJobs(
      {
        q: '  java backend  ',
        location: ' Hà Nội ',
        skillCode: ['JAVA', ' ', 'JAVA', 'SQL'],
        sort: 'deadline_asc',
        page: 2,
        size: 80,
      },
      controller.signal,
    );

    expect(result).toEqual(payload);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe(
      '/api/v1/public/jobs?q=java+backend&location=H%C3%A0+N%E1%BB%99i&skillCode=JAVA&skillCode=SQL&sort=deadline_asc&page=2&size=50',
    );
    expect(init?.method).toBe('GET');
    expect(init?.signal).toBe(controller.signal);

    const headers = init?.headers as Headers;
    expect(headers.get('Authorization')).toBeNull();
    expect(headers.get('Accept')).toBe('application/json');
  });

  it('searchPublicJobs calls base endpoint when all params are omitted or blank', async () => {
    const emptyPage: PublicJobSearchResponse = {
      items: [],
      page: 1,
      size: 20,
      totalItems: 0,
      totalPages: 0,
    };

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(createJsonResponse(emptyPage));

    const result = await searchPublicJobs({
      q: '   ',
      location: '',
      skillCode: ['  '],
      page: 0,
      size: 0,
    });

    expect(result).toEqual(emptyPage);
    expect(fetchSpy.mock.calls[0]?.[0]).toBe('/api/v1/public/jobs');
  });

  it('fetchPublicJobFacets sends GET /api/v1/public/jobs/facets without Authorization header', async () => {
    setAuthToken('must-change-password-jwt');

    const facetsPayload: PublicJobFacetsResponse = {
      totalOpenJobs: 10,
      closingSoonCount: 2,
      locations: [{ location: 'Hà Nội', jobCount: 5 }],
      skills: [
        {
          skillCode: 'JAVA',
          skillName: 'Lập trình Java',
          skillGroup: 'BACKEND',
          jobCount: 7,
        },
      ],
    };

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(createJsonResponse(facetsPayload));
    const controller = new AbortController();

    const facets = await fetchPublicJobFacets(controller.signal);

    expect(facets).toEqual(facetsPayload);
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe('/api/v1/public/jobs/facets');
    expect(init?.method).toBe('GET');
    expect(init?.signal).toBe(controller.signal);
    expect((init?.headers as Headers).get('Authorization')).toBeNull();
  });

  it('fetchPublicJobDetail encodes jobId, omits Authorization, and handles nullable company', async () => {
    setAuthToken('active-user-jwt');

    const detailPayload: PublicJobDetailResponse = {
      id: 1,
      title: 'Kỹ sư Java',
      companyId: 1,
      companyName: 'Rikkeisoft',
      companyLogoUrl: null,
      location: 'Hà Nội',
      salaryRange: '15 - 25 triệu',
      deadline: '2027-12-31T16:59:59Z',
      createdAt: '2026-11-01T08:00:00Z',
      description: 'Mô tả chi tiết',
      requiredSkills: [
        {
          skillCode: 'JAVA',
          skillName: 'Lập trình Java',
          requiredLevel: 75,
          mandatory: true,
        },
      ],
      company: null,
      relatedJobs: [],
    };

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(createJsonResponse(detailPayload));

    const detail = await fetchPublicJobDetail(1);

    expect(detail).toEqual(detailPayload);
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe('/api/v1/public/jobs/1');
    expect(init?.method).toBe('GET');
    expect((init?.headers as Headers).get('Authorization')).toBeNull();
  });

  it('propagates 404 NOT_FOUND and 429 RATE_LIMITED without clearing auth session or triggering redirects', async () => {
    setAuthToken('existing-candidate-jwt');
    const onUnauthorized = vi.fn();
    const onMustChangePassword = vi.fn();
    setAuthSessionHandlers({ onUnauthorized, onMustChangePassword });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        createJsonResponse(
          { code: 'NOT_FOUND', message: 'Không tìm thấy JD đang tuyển dụng' },
          404,
        ),
      )
      .mockResolvedValueOnce(
        createJsonResponse(
          { code: 'RATE_LIMITED', message: 'Bạn gửi quá nhiều yêu cầu, vui lòng thử lại sau' },
          429,
        ),
      );

    await expect(fetchPublicJobDetail(999)).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
      code: 'NOT_FOUND',
      message: 'Không tìm thấy JD đang tuyển dụng',
    });

    await expect(searchPublicJobs({ q: 'java' })).rejects.toBeInstanceOf(ApiError);

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(onUnauthorized).not.toHaveBeenCalled();
    expect(onMustChangePassword).not.toHaveBeenCalled();
  });
});
