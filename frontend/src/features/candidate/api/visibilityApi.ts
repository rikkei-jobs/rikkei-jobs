import { ApiError } from '../../../shared/api/auth';
import { request } from '../../../shared/api/httpClient';
import type { ProfileReviewPage, ProfileVisibilityState } from './visibilityTypes';

const PROFILES_ME = '/api/v1/profiles/me';

export const fetchVisibilityState = (signal?: AbortSignal): Promise<ProfileVisibilityState> =>
  request<ProfileVisibilityState>(`${PROFILES_ME}/visibility`, { method: 'GET', signal });

export const fetchReviewHistory = (signal?: AbortSignal, page = 1): Promise<ProfileReviewPage> =>
  request<ProfileReviewPage>(`${PROFILES_ME}/review-history?page=${page}&size=20`, {
    method: 'GET',
    signal,
  });

export const publishProfile = (
  consent: boolean,
  signal?: AbortSignal,
): Promise<ProfileVisibilityState> =>
  request<ProfileVisibilityState>(`${PROFILES_ME}/publish`, {
    method: 'POST',
    body: JSON.stringify({ consent }),
    signal,
  });

export const withdrawProfile = (signal?: AbortSignal): Promise<ProfileVisibilityState> =>
  request<ProfileVisibilityState>(`${PROFILES_ME}/withdraw`, { method: 'POST', signal });

/** Calm Vietnamese copy for HS-05 failures; never surfaces raw error codes. */
export function mapVisibilityError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 400) {
      // 400 also covers invalid pagination/sort on the history endpoint, so only show the
      // consent copy when the server explicitly rejected the consent payload.
      return err.code === 'VALIDATION_ERROR' && err.message.includes('đồng ý')
        ? 'Bạn cần đồng ý điều khoản công khai hồ sơ trước khi gửi duyệt.'
        : 'Yêu cầu chưa hợp lệ. Vui lòng kiểm tra lại rồi thử lại.';
    }
    if (err.status === 409) {
      return 'Trạng thái hồ sơ hiện tại không cho phép thao tác này. Hệ thống đã cập nhật lại trạng thái mới nhất.';
    }
    if (err.status === 401) {
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    }
    if (err.status === 403) {
      return 'Bạn không có quyền thực hiện thao tác này.';
    }
    if (err.status === 404) {
      return 'Không tìm thấy hồ sơ ứng viên.';
    }
  }
  if (err instanceof Error && err.name === 'AbortError') {
    return '';
  }
  return 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra mạng và thử lại.';
}

export const visibilityApi = {
  fetchVisibilityState,
  fetchReviewHistory,
  publishProfile,
  withdrawProfile,
  mapVisibilityError,
};
