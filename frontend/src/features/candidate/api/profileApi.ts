import { ApiError } from '../../../shared/api/auth';
import { request, postFormData } from '../../../shared/api/httpClient';
import type { SkillProfileItem } from './skillProfile';
import type {
  CandidateProfile,
  Certificate,
  CertificatePayload,
  Education,
  EducationPayload,
  SelfSkillPayload,
  UpdateProfilePayload,
  UploadedFile,
} from './profileTypes';

const PROFILES_ME = '/api/v1/profiles/me';

export const fetchMyProfile = (signal?: AbortSignal): Promise<CandidateProfile> =>
  request<CandidateProfile>(PROFILES_ME, { method: 'GET', signal });

export const updateMyProfile = (payload: UpdateProfilePayload): Promise<CandidateProfile> =>
  request<CandidateProfile>(PROFILES_ME, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

export const fetchMyEducations = (signal?: AbortSignal): Promise<Education[]> =>
  request<Education[]>(`${PROFILES_ME}/educations`, { method: 'GET', signal });

export const createEducation = (payload: EducationPayload): Promise<Education> =>
  request<Education>(`${PROFILES_ME}/educations`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const updateEducation = (id: number, payload: EducationPayload): Promise<Education> =>
  request<Education>(`${PROFILES_ME}/educations/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

export const deleteEducation = (id: number): Promise<void> =>
  request<void>(`${PROFILES_ME}/educations/${id}`, { method: 'DELETE' });

export const fetchMyCertificates = (signal?: AbortSignal): Promise<Certificate[]> =>
  request<Certificate[]>(`${PROFILES_ME}/certificates`, { method: 'GET', signal });

export const createCertificate = (payload: CertificatePayload): Promise<Certificate> =>
  request<Certificate>(`${PROFILES_ME}/certificates`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const updateCertificate = (id: number, payload: CertificatePayload): Promise<Certificate> =>
  request<Certificate>(`${PROFILES_ME}/certificates/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

export const deleteCertificate = (id: number): Promise<void> =>
  request<void>(`${PROFILES_ME}/certificates/${id}`, { method: 'DELETE' });

export const updateSelfSkills = (
  payload: readonly SelfSkillPayload[],
): Promise<SkillProfileItem[]> =>
  request<SkillProfileItem[]>(`${PROFILES_ME}/self-skills`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

export const uploadCandidateFile = (file: File): Promise<UploadedFile> => {
  const formData = new FormData();
  formData.append('file', file);
  return postFormData<UploadedFile>('/api/v1/files', formData);
};

/** Maps HS-02 API failures to calm Vietnamese copy; never leaks raw codes to the UI. */
export function mapProfileError(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.status) {
      case 400:
        return 'Thông tin gửi lên chưa hợp lệ. Vui lòng kiểm tra lại các trường đã nhập.';
      case 401:
        return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
      case 403:
        return 'Bạn không có quyền thực hiện thao tác này.';
      case 404:
        return 'Không tìm thấy dữ liệu yêu cầu. Vui lòng tải lại trang.';
      case 413:
        return 'Tệp tải lên vượt quá dung lượng cho phép (tối đa 5 MB).';
      default:
        break;
    }
  }
  if (err instanceof Error && err.name === 'AbortError') {
    return '';
  }
  return 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra mạng và thử lại.';
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const VN_PHONE_PATTERN = /^0\d{9}$/;

export const profileApi = {
  fetchMyProfile,
  updateMyProfile,
  fetchMyEducations,
  createEducation,
  updateEducation,
  deleteEducation,
  fetchMyCertificates,
  createCertificate,
  updateCertificate,
  deleteCertificate,
  updateSelfSkills,
  uploadCandidateFile,
  mapProfileError,
};
