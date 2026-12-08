import { ApiError } from '../../../shared/api/auth';
import { request, requestBlob, type BlobResponse } from '../../../shared/api/httpClient';
import type {
  AiDraft,
  AiDraftHistory,
  CreateAiDraftPayload,
  CreateCvPayload,
  Cv,
  CvContent,
  PublicProfile,
  UpdateCvPayload,
  UpdateCvSectionsPayload,
} from './cvTypes';

const CVS = '/api/v1/cvs';
const AI_DRAFTS = '/api/v1/ai-drafts';

export const fetchMyCvs = (signal?: AbortSignal): Promise<Cv[]> =>
  request<Cv[]>(CVS, { method: 'GET', signal });

export const fetchCv = (id: number, signal?: AbortSignal): Promise<Cv> =>
  request<Cv>(`${CVS}/${id}`, { method: 'GET', signal });

export const createCv = (payload: CreateCvPayload): Promise<Cv> =>
  request<Cv>(CVS, { method: 'POST', body: JSON.stringify(payload) });

export const updateCv = (id: number, payload: UpdateCvPayload): Promise<Cv> =>
  request<Cv>(`${CVS}/${id}`, { method: 'PUT', body: JSON.stringify(payload) });

export const deleteCv = (id: number): Promise<void> =>
  request<void>(`${CVS}/${id}`, { method: 'DELETE' });

export const updateCvSections = (
  id: number,
  payload: UpdateCvSectionsPayload,
): Promise<Cv> =>
  request<Cv>(`${CVS}/${id}/sections`, { method: 'PUT', body: JSON.stringify(payload) });

export const fetchCvCatalog = (id: number, signal?: AbortSignal): Promise<CvContent> =>
  request<CvContent>(`${CVS}/${id}/catalog`, { method: 'GET', signal });

export const fetchCvPreview = (id: number, signal?: AbortSignal): Promise<CvContent> =>
  request<CvContent>(`${CVS}/${id}/preview`, { method: 'GET', signal });

export const downloadCvPdf = (id: number, signal?: AbortSignal): Promise<BlobResponse> =>
  requestBlob(`${CVS}/${id}/pdf`, { method: 'GET', signal });

/** AI-02: generates one draft; the CV is untouched until the draft is accepted. */
export const createAiDraft = (
  cvId: number,
  payload: CreateAiDraftPayload,
  signal?: AbortSignal,
): Promise<AiDraft> =>
  request<AiDraft>(`${CVS}/${cvId}/ai-write`, {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });

export const fetchAiDrafts = (
  cvId: number,
  page = 1,
  size = 20,
  signal?: AbortSignal,
): Promise<AiDraftHistory> =>
  request<AiDraftHistory>(`${CVS}/${cvId}/ai-drafts?page=${page}&size=${size}`, {
    method: 'GET',
    signal,
  });

export const acceptAiDraft = (draftId: number, signal?: AbortSignal): Promise<AiDraft> =>
  request<AiDraft>(`${AI_DRAFTS}/${draftId}/accept`, { method: 'POST', signal });

export const discardAiDraft = (draftId: number, signal?: AbortSignal): Promise<AiDraft> =>
  request<AiDraft>(`${AI_DRAFTS}/${draftId}/discard`, { method: 'POST', signal });

export const fetchPublicProfile = (token: string, signal?: AbortSignal): Promise<PublicProfile> =>
  request<PublicProfile>(`/api/v1/public/profiles/${encodeURIComponent(token)}`, {
    method: 'GET',
    signal,
  });

/** Maps HS-04 failures to calm Vietnamese copy. */
export function mapCvError(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'CV_LIMIT_REACHED':
        return 'Mỗi ứng viên chỉ được tạo tối đa 5 CV. Hãy xoá một CV trước khi tạo CV mới.';
      case 'MUST_CHANGE_PASSWORD':
        return 'Bạn cần đổi mật khẩu trước khi tiếp tục.';
      case 'AI_DISABLED':
        return 'AI đang tạm tắt nên chưa viết được bản nháp. Vui lòng thử lại sau.';
      case 'AI_EMPTY_DRAFT':
        return 'AI chưa trả về nội dung. Hãy thử viết lại.';
      case 'AI_DRAFT_ALREADY_RESOLVED':
        return 'Bản nháp này đã được dùng hoặc đã bỏ. Hãy viết lại bản mới.';
      case 'RATE_LIMITED':
        return 'Bạn đã đạt hạn mức AI trong ngày. Vui lòng thử lại ngày mai.';
      default:
        break;
    }
    switch (err.status) {
      case 400:
        return 'Thông tin chưa hợp lệ. Vui lòng kiểm tra tên CV và vị trí ứng tuyển.';
      case 401:
        return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
      case 403:
        return 'Bạn không có quyền thực hiện thao tác này.';
      case 404:
        return 'Không tìm thấy CV yêu cầu.';
      case 429:
        return 'Bạn đã đạt hạn mức AI trong ngày. Vui lòng thử lại ngày mai.';
      default:
        break;
    }
  }
  if (err instanceof Error && err.name === 'AbortError') {
    return '';
  }
  return 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra mạng và thử lại.';
}

export const cvApi = {
  fetchMyCvs,
  fetchCv,
  createCv,
  updateCv,
  deleteCv,
  updateCvSections,
  fetchCvCatalog,
  fetchCvPreview,
  downloadCvPdf,
  createAiDraft,
  fetchAiDrafts,
  acceptAiDraft,
  discardAiDraft,
  fetchPublicProfile,
  mapCvError,
};
