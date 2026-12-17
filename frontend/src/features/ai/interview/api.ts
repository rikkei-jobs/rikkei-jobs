import { ApiError } from '../../../shared/api/auth';
import { request } from '../../../shared/api/httpClient';
import type {
  InterviewPractice,
  InterviewPracticePage,
  InterviewPracticeQuestion,
} from './types';

const BASE = '/api/v1/me/interview-practices';

export const createInterviewPractice = (
  jobId: number,
  signal?: AbortSignal,
): Promise<InterviewPractice> =>
  request<InterviewPractice>(BASE, {
    method: 'POST',
    body: JSON.stringify({ jobId }),
    signal,
  });

export const fetchInterviewPractices = (
  page = 1,
  size = 10,
  signal?: AbortSignal,
): Promise<InterviewPracticePage> =>
  request<InterviewPracticePage>(`${BASE}?page=${page}&size=${size}`, {
    method: 'GET',
    signal,
  });

export const fetchInterviewPractice = (
  practiceId: number,
  signal?: AbortSignal,
): Promise<InterviewPractice> =>
  request<InterviewPractice>(`${BASE}/${practiceId}`, {
    method: 'GET',
    signal,
  });

export const submitInterviewAnswer = (
  practiceId: number,
  questionId: number,
  answer: string,
  signal?: AbortSignal,
): Promise<InterviewPracticeQuestion> =>
  request<InterviewPracticeQuestion>(`${BASE}/${practiceId}/questions/${questionId}/answer`, {
    method: 'POST',
    body: JSON.stringify({ answer }),
    signal,
  });

export const finishInterviewPractice = (
  practiceId: number,
  signal?: AbortSignal,
): Promise<InterviewPractice> =>
  request<InterviewPractice>(`${BASE}/${practiceId}/finish`, {
    method: 'POST',
    signal,
  });

export function mapInterviewPracticeError(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'AI_DISABLED':
        return 'AI đang tạm tắt nên chưa thể luyện phỏng vấn. Vui lòng thử lại sau.';
      case 'AI_INVALID_RESPONSE':
        return 'AI trả về dữ liệu không hợp lệ. Vui lòng thử lại sau.';
      case 'PRACTICE_ALREADY_DONE':
        return 'Bài luyện phỏng vấn này đã hoàn thành, không thể trả lời thêm.';
      case 'RATE_LIMITED':
        return 'Bạn đã đạt hạn mức AI trong ngày. Vui lòng thử lại ngày mai.';
      case 'VALIDATION_ERROR':
        return 'Nội dung gửi lên chưa hợp lệ. Vui lòng kiểm tra lại và thử lại.';
      case 'MUST_CHANGE_PASSWORD':
        return 'Bạn cần đổi mật khẩu trước khi tiếp tục.';
      default:
        break;
    }
    if (err.status === 400) {
      return 'Nội dung gửi lên chưa hợp lệ. Vui lòng kiểm tra lại và thử lại.';
    }
    if (err.status === 401) {
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    }
    if (err.status === 403) {
      return 'Bạn không có quyền thực hiện thao tác này.';
    }
    if (err.status === 404) {
      return 'Không tìm thấy JD hoặc bài luyện phỏng vấn yêu cầu.';
    }
    if (err.status === 409) {
      return 'Trạng thái bài luyện đã thay đổi. Vui lòng tải lại trang và thử lại.';
    }
    if (err.status === 429) {
      return 'Bạn đã đạt hạn mức AI trong ngày. Vui lòng thử lại ngày mai.';
    }
    if (err.status === 502 || err.status === 503) {
      return 'Dịch vụ AI tạm thời không khả dụng. Vui lòng thử lại sau.';
    }
  }
  if (err instanceof Error && err.name === 'AbortError') {
    return '';
  }
  return 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra mạng và thử lại.';
}
