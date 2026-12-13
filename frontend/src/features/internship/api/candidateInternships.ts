import type { CandidateInternshipsData, InternshipDetail } from '../types';
import { request } from '../../../shared/api/httpClient';

/**
 * Lấy và đồng bộ danh sách thực tập của ứng viên đang đăng nhập.
 * GET /api/v1/profiles/me/internships
 */
export const fetchMyInternships = (
  signal?: AbortSignal,
): Promise<CandidateInternshipsData> =>
  request<CandidateInternshipsData>('/api/v1/profiles/me/internships', {
    method: 'GET',
    signal,
  });

/**
 * Lấy danh sách thực tập đã lưu theo userId.
 * GET /api/v1/profiles/{userId}/internships
 */
export const fetchCandidateInternships = (
  userId: number,
  signal?: AbortSignal,
): Promise<CandidateInternshipsData> =>
  request<CandidateInternshipsData>(`/api/v1/profiles/${userId}/internships`, {
    method: 'GET',
    signal,
  });

/**
 * Lấy chi tiết một đợt thực tập:
 * task nghiệm thu, thống kê theo tuần và nhận xét DG-01.
 * GET /api/v1/profiles/{userId}/internships/{internshipId}
 */
export const fetchCandidateInternshipDetail = (
  userId: number,
  internshipId: number,
  signal?: AbortSignal,
): Promise<InternshipDetail> =>
  request<InternshipDetail>(
    `/api/v1/profiles/${userId}/internships/${internshipId}`,
    {
      method: 'GET',
      signal,
    },
  );