import { request } from '../../../shared/api/httpClient';
import type {
  CourseSuggestionsResponse,
  EnrollCourseRequest,
  Enrollment,
  EnrollmentRefreshResponse,
} from '../types';

export const fetchCourseSuggestions = (
  signal?: AbortSignal,
): Promise<CourseSuggestionsResponse> =>
  request<CourseSuggestionsResponse>('/api/v1/me/course-suggestions', {
    method: 'GET',
    signal,
  });

export const fetchMyEnrollments = (signal?: AbortSignal): Promise<Enrollment[]> =>
  request<Enrollment[]>('/api/v1/me/enrollments', { method: 'GET', signal });

export const enrollCourse = (payload: EnrollCourseRequest): Promise<Enrollment> =>
  request<Enrollment>('/api/v1/me/enrollments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const refreshEnrollments = (): Promise<EnrollmentRefreshResponse> =>
  request<EnrollmentRefreshResponse>('/api/v1/me/enrollments/refresh', {
    method: 'POST',
  });
