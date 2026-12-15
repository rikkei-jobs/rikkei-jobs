import { ApiError } from '../../../shared/api/auth';
import { request } from '../../../shared/api/httpClient';
import type {
  SelfAssessmentTemplate,
  SubmitSelfAssessmentRequest,
  SubmitSelfAssessmentResponse,
} from '../types/selfAssessment';

export const fetchSelfAssessmentTemplate = (
  signal?: AbortSignal,
): Promise<SelfAssessmentTemplate> => {
  return request<SelfAssessmentTemplate>('/api/v1/me/self-assessment/template', {
    method: 'GET',
    signal,
  });
};

export const submitSelfAssessment = (
  data: SubmitSelfAssessmentRequest,
  signal?: AbortSignal,
): Promise<SubmitSelfAssessmentResponse> => {
  return request<SubmitSelfAssessmentResponse>('/api/v1/me/self-assessments', {
    method: 'POST',
    body: JSON.stringify(data),
    signal,
  });
};

export const mapAssessmentError = (err: unknown, fallbackMessage: string): string => {
  if (err instanceof Error && err.name === 'AbortError') {
    return '';
  }
  if (err instanceof ApiError) {
    if (err.code === 'SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED') {
      return 'Chưa có mẫu tự đánh giá. Vui lòng liên hệ quản trị viên.';
    }
    if (err.code === 'SELF_ASSESSMENT_TOO_SOON') {
      return 'Bạn chỉ được tự đánh giá một lần mỗi 7 ngày.';
    }
    if (err.status === 403) {
      return 'Bạn không có quyền truy cập tính năng này.';
    }
    if (err.status === 404) {
      return 'Không tìm thấy dữ liệu đánh giá.';
    }
    if (err.status === 400) {
      return err.message || 'Dữ liệu đánh giá không hợp lệ. Vui lòng kiểm tra lại.';
    }
    if (err.status >= 500) {
      return 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.';
    }
    return err.message || fallbackMessage;
  }
  return 'Không thể kết nối đến máy chủ. Vui lòng thử lại.';
};
