import { request, requestBlob } from '../../../shared/api/httpClient';
import type { BlobResponse } from '../../../shared/api/httpClient';
import type {
  LearningPath,
  StaffUpskillingFilters,
  StaffUpskillingListPage,
  StaffUpskillingSummary,
} from '../types';

export interface SkillOption {
  id: number;
  code: string;
  name: string;
}

const buildFilterParams = (filters: StaffUpskillingFilters): URLSearchParams => {
  const params = new URLSearchParams();
  const courseName = filters.courseName?.trim();
  if (courseName) {
    params.set('courseName', courseName);
  }
  const classCode = filters.classCode?.trim();
  if (classCode) {
    params.set('classCode', classCode);
  }
  if (filters.status) {
    params.set('status', filters.status);
  }
  if (filters.skillId != null && filters.skillId > 0) {
    params.set('skillId', String(filters.skillId));
  }
  return params;
};

/** DT-04: paged STAFF cohort filtered by class/course, enrollment status and missing skill. */
export const fetchStaffUpskilling = (
  filters: StaffUpskillingFilters,
  signal?: AbortSignal,
): Promise<StaffUpskillingListPage> => {
  const params = buildFilterParams(filters);
  params.set('page', String(filters.page ?? 1));
  params.set('size', String(filters.size ?? 20));
  return request<StaffUpskillingListPage>(`/api/v1/staff/upskilling?${params.toString()}`, {
    method: 'GET',
    signal,
  });
};

/** DT-04: cohort totals, optionally narrowed to one class/course. */
export const fetchStaffUpskillingSummary = (
  filters: Pick<StaffUpskillingFilters, 'courseName' | 'classCode'>,
  signal?: AbortSignal,
): Promise<StaffUpskillingSummary> => {
  const params = buildFilterParams(filters);
  const query = params.toString();
  return request<StaffUpskillingSummary>(
    `/api/v1/staff/upskilling/summary${query ? `?${query}` : ''}`,
    { method: 'GET', signal },
  );
};

/** DT-04: DT-03 ACTIVE learning path of one candidate, opened from a table row. */
export const fetchStaffUpskillingLearningPath = (
  candidateId: number,
  signal?: AbortSignal,
): Promise<LearningPath> =>
  request<LearningPath>(`/api/v1/staff/upskilling/${candidateId}/learning-path`, {
    method: 'GET',
    signal,
  });

/** DT-04: XLSX export of exactly the rows matching the active filters. */
export const downloadStaffUpskillingExport = (
  filters: StaffUpskillingFilters,
  signal?: AbortSignal,
): Promise<BlobResponse> => {
  const params = buildFilterParams(filters);
  return requestBlob(`/api/v1/staff/upskilling/export?${params.toString()}`, {
    method: 'GET',
    signal,
  });
};

/** Standard 20-skill catalogue entries used by the missing-skill filter dropdown. */
export const fetchSkillOptions = (signal?: AbortSignal): Promise<SkillOption[]> =>
  request<SkillOption[]>('/api/v1/skills', { method: 'GET', signal });
