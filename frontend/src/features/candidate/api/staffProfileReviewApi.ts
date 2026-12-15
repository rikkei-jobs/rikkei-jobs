import { ApiError } from '../../../shared/api/auth';
import { request } from '../../../shared/api/httpClient';
import type {
  StaffProfilePage,
  StaffProfilePreview,
  StaffSelfDeclaredPayload,
} from './staffProfileReviewTypes';

const STAFF_BASE = '/api/v1/staff';

export interface StaffQueueParams {
  readonly page: number;
  readonly size: number;
  readonly q?: string;
  readonly classCode?: string;
  readonly courseName?: string;
}

function buildQueueQuery(params: StaffQueueParams): string {
  const search = new URLSearchParams();
  search.set('status', 'PENDING');
  search.set('page', String(params.page));
  search.set('size', String(params.size));
  search.set('sort', 'submittedAt,asc');
  if (params.q) {
    search.set('q', params.q);
  }
  if (params.classCode) {
    search.set('classCode', params.classCode);
  }
  if (params.courseName) {
    search.set('courseName', params.courseName);
  }
  return search.toString();
}

export const fetchStaffQueue = (
  params: StaffQueueParams,
  signal?: AbortSignal,
): Promise<StaffProfilePage> =>
  request<StaffProfilePage>(`${STAFF_BASE}/profile-reviews?${buildQueueQuery(params)}`, {
    method: 'GET',
    signal,
  });

export const fetchStaffPreview = (
  userId: number,
  signal?: AbortSignal,
): Promise<StaffProfilePreview> =>
  request<StaffProfilePreview>(`${STAFF_BASE}/profiles/${userId}/preview`, {
    method: 'GET',
    signal,
  });

export const approveStaffProfile = (userId: number): Promise<unknown> =>
  request<unknown>(`${STAFF_BASE}/profiles/${userId}/approve`, { method: 'POST' });

export const rejectStaffProfile = (userId: number, reason: string): Promise<unknown> =>
  request<unknown>(`${STAFF_BASE}/profiles/${userId}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });

export const editStaffSelfDeclared = (
  userId: number,
  payload: StaffSelfDeclaredPayload,
): Promise<StaffProfilePreview> =>
  request<StaffProfilePreview>(`${STAFF_BASE}/profiles/${userId}/self-declared`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

/** Calm Vietnamese copy for HS-06 failures; never surfaces raw codes to staff. */
export function mapStaffReviewError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 409) {
      return 'Trạng thái hồ sơ đã thay đổi. Hệ thống đã tải lại hàng chờ mới nhất.';
    }
    if (err.status === 400) {
      return 'Yêu cầu chưa hợp lệ. Vui lòng kiểm tra lý do và nội dung rồi thử lại.';
    }
    if (err.status === 404) {
      return 'Không tìm thấy hồ sơ ứng viên.';
    }
    if (err.status === 403) {
      return 'Bạn không có quyền duyệt hồ sơ.';
    }
    if (err.status === 401) {
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    }
  }
  if (err instanceof Error && err.name === 'AbortError') {
    return '';
  }
  return 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra mạng và thử lại.';
}

export const staffProfileReviewApi = {
  fetchStaffQueue,
  fetchStaffPreview,
  approveStaffProfile,
  rejectStaffProfile,
  editStaffSelfDeclared,
  mapStaffReviewError,
};
