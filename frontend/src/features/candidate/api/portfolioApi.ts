import { ApiError } from '../../../shared/api/auth';
import { postFormData, request } from '../../../shared/api/httpClient';
import type { PortfolioProject, PortfolioProjectPayload } from './portfolioTypes';

const ME_PORTFOLIO = '/api/v1/profiles/me/portfolio';

export const fetchMyPortfolio = (signal?: AbortSignal): Promise<PortfolioProject[]> =>
  request<PortfolioProject[]>(ME_PORTFOLIO, { method: 'GET', signal });

export const getCandidatePortfolio = (
  userId: number,
  signal?: AbortSignal,
): Promise<PortfolioProject[]> =>
  request<PortfolioProject[]>(`/api/v1/profiles/${userId}/portfolio`, {
    method: 'GET',
    signal,
  });

export const createPortfolioProject = (
  payload: PortfolioProjectPayload,
): Promise<PortfolioProject> =>
  request<PortfolioProject>(ME_PORTFOLIO, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const updatePortfolioProject = (
  id: number,
  payload: PortfolioProjectPayload,
): Promise<PortfolioProject> =>
  request<PortfolioProject>(`${ME_PORTFOLIO}/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

export const deletePortfolioProject = (id: number): Promise<void> =>
  request<void>(`${ME_PORTFOLIO}/${id}`, { method: 'DELETE' });

export const reorderPortfolio = (ids: readonly number[]): Promise<PortfolioProject[]> =>
  request<PortfolioProject[]>(`${ME_PORTFOLIO}/order`, {
    method: 'PUT',
    body: JSON.stringify(ids),
  });

export const uploadPortfolioImage = (
  id: number,
  file: File,
  caption?: string,
): Promise<PortfolioProject> => {
  const formData = new FormData();
  formData.append('file', file);
  const query = caption ? `?caption=${encodeURIComponent(caption)}` : '';
  return postFormData<PortfolioProject>(`${ME_PORTFOLIO}/${id}/media${query}`, formData);
};

export const HTTP_URL_PATTERN = /^https?:\/\/\S+$/;

export const deletePortfolioImage = (projectId: number, mediaId: number): Promise<void> =>
  request<void>(`${ME_PORTFOLIO}/${projectId}/media/${mediaId}`, { method: 'DELETE' });

export const reorderPortfolioImages = (
  projectId: number,
  ids: readonly number[],
): Promise<PortfolioProject> =>
  request<PortfolioProject>(`${ME_PORTFOLIO}/${projectId}/media/order`, {
    method: 'PUT',
    body: JSON.stringify(ids),
  });

/** Maps HS-03 failures to calm Vietnamese copy. */
export function mapPortfolioError(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.status) {
      case 400:
        return 'Thông tin chưa hợp lệ. Vui lòng kiểm tra tên dự án, đường dẫn và số lượng ảnh.';
      case 401:
        return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
      case 403:
        return 'Bạn không có quyền thực hiện thao tác này.';
      case 404:
        return 'Không tìm thấy dự án yêu cầu.';
      case 413:
        return 'Ảnh vượt quá dung lượng cho phép (tối đa 5 MB).';
      default:
        break;
    }
  }
  if (err instanceof Error && err.name === 'AbortError') {
    return '';
  }
  return 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra mạng và thử lại.';
}

export const portfolioApi = {
  fetchMyPortfolio,
  getCandidatePortfolio,
  createPortfolioProject,
  updatePortfolioProject,
  deletePortfolioProject,
  reorderPortfolio,
  uploadPortfolioImage,
  deletePortfolioImage,
  reorderPortfolioImages,
  mapPortfolioError,
};
