/* cspell:words openxmlformats officedocument spreadsheetml */
import { ApiError } from '../../../shared/api/auth';
import { httpClient, type BlobResponse } from '../../../shared/api/httpClient';
import type { IconName } from '../../../shared/components/Icon';
import type {
  ApplicationDetailResponse,
  ApplicationProcessDetailResponse,
  ApplicationStatus,
  ApplicationSummaryResponse,
  ApplyJobRequest,
  BoardCardItem,
  BoardColumn,
  CandidateCvItem,
  CandidateCvListResult,
  CandidateContactAccessLogResponse,
  CandidateContactResponse,
  CandidateInterviewInvitationResponse,
  CompanySummaryOption,
  ContactAccessVia,
  ContactRequestResponse,
  ContactRequestStatus,
  CreateContactRequestPayload,
  CreateInterviewRoundRequest,
  CreateOfferRequest,
  DeclineOfferRequest,
  EmploymentRecordResponse,
  HrApplicationSummaryResponse,
  HrCandidateSummaryResponse,
  HrInterviewCalendarItemResponse,
  HrJobSummaryResponse,
  InterviewResult,
  InterviewRoundResponse,
  InterviewScheduleResponse,
  InterviewScheduleStatus,
  InterviewSlotResponse,
  InterviewSlotStatus,
  JobBoardData,
  ListHrCandidatesParams,
  ListHrJobApplicationsParams,
  ListHrJobsParams,
  ListMyApplicationsParams,
  ListStaffApplicationsParams,
  ListStaffContactAccessLogsParams,
  ListStaffContactRequestsParams,
  OfferResponse,
  OfferStatus,
  PageResponse,
  PickInterviewSlotPayload,
  ProposeInterviewSlotsPayload,
  RecruitmentReportData,
  RecruitmentReportFilterParams,
  RejectContactRequestPayload,
  StaffApplicationSummaryResponse,
  StaffContactAccessLogResponse,
  TransitionApplicationRequest,
  UpdateInterviewRoundRequest,
  WithdrawApplicationRequest,
} from '../types';

export type RecruitmentErrorContext =
  | 'apply'
  | 'list'
  | 'detail'
  | 'withdraw'
  | 'download'
  | 'transition'
  | 'round'
  | 'jobs'
  | 'offer'
  | 'interview'
  | 'contact';

export interface StatusMeta {
  readonly status: ApplicationStatus;
  readonly label: string;
  readonly icon: IconName;
  readonly toneClass: string;
  readonly description: string;
}

export const APPLICATION_STATUS_ORDER: readonly ApplicationStatus[] = [
  'SUBMITTED',
  'SCREENING',
  'INTERVIEW',
  'OFFER',
  'HIRED',
  'REJECTED',
  'WITHDRAWN',
];

export const MAIN_PIPELINE_STATUSES: readonly ApplicationStatus[] = [
  'SUBMITTED',
  'SCREENING',
  'INTERVIEW',
  'OFFER',
  'HIRED',
];

export const APPLICATION_STATUS_META: Readonly<Record<ApplicationStatus, StatusMeta>> = {
  SUBMITTED: {
    status: 'SUBMITTED',
    label: 'Đã gửi',
    icon: 'clock',
    toneClass: 'rec-status-badge--submitted',
    description: 'Hồ sơ đã được gửi tới bộ phận tuyển dụng.',
  },
  SCREENING: {
    status: 'SCREENING',
    label: 'Sàng lọc',
    icon: 'file-text',
    toneClass: 'rec-status-badge--screening',
    description: 'Nhà tuyển dụng đang xem xét mức độ phù hợp của hồ sơ.',
  },
  INTERVIEW: {
    status: 'INTERVIEW',
    label: 'Phỏng vấn',
    icon: 'calendar',
    toneClass: 'rec-status-badge--interview',
    description: 'Hồ sơ đang ở giai đoạn trao đổi và phỏng vấn.',
  },
  OFFER: {
    status: 'OFFER',
    label: 'Đề nghị nhận việc',
    icon: 'sparkles',
    toneClass: 'rec-status-badge--offer',
    description: 'Doanh nghiệp đã gửi đề nghị nhận việc cho bạn.',
  },
  HIRED: {
    status: 'HIRED',
    label: 'Nhận việc',
    icon: 'check-circle',
    toneClass: 'rec-status-badge--hired',
    description: 'Bạn đã hoàn tất quy trình và nhận việc ở vị trí này.',
  },
  REJECTED: {
    status: 'REJECTED',
    label: 'Không đạt',
    icon: 'x',
    toneClass: 'rec-status-badge--rejected',
    description: 'Hồ sơ chưa phù hợp ở đợt tuyển dụng lần này.',
  },
  WITHDRAWN: {
    status: 'WITHDRAWN',
    label: 'Đã rút',
    icon: 'arrow-left',
    toneClass: 'rec-status-badge--withdrawn',
    description: 'Bạn đã chủ động rút hồ sơ ứng tuyển khỏi vị trí này.',
  },
};

export function getStatusMeta(status: ApplicationStatus): StatusMeta {
  return APPLICATION_STATUS_META[status] ?? APPLICATION_STATUS_META.SUBMITTED;
}

export interface OfferStatusMeta {
  readonly status: OfferStatus;
  readonly label: string;
  readonly icon: IconName;
  readonly toneClass: string;
}

export const OFFER_STATUS_META: Readonly<Record<OfferStatus, OfferStatusMeta>> = {
  SENT: {
    status: 'SENT',
    label: 'Đang chờ phản hồi',
    icon: 'clock',
    toneClass: 'rj-badge-info',
  },
  ACCEPTED: {
    status: 'ACCEPTED',
    label: 'Đã nhận Offer',
    icon: 'check-circle',
    toneClass: 'rj-badge-success',
  },
  DECLINED: {
    status: 'DECLINED',
    label: 'Đã từ chối',
    icon: 'x',
    toneClass: 'rj-badge-error',
  },
  EXPIRED: {
    status: 'EXPIRED',
    label: 'Đã hết hạn',
    icon: 'alert-circle',
    toneClass: 'rj-badge-neutral',
  },
};

export function getOfferStatusMeta(status: OfferStatus): OfferStatusMeta {
  return OFFER_STATUS_META[status] ?? OFFER_STATUS_META.SENT;
}

export interface InterviewResultMeta {
  readonly result: InterviewResult;
  readonly label: string;
  readonly icon: IconName;
  readonly toneClass: string;
}

export const INTERVIEW_RESULT_META: Readonly<Record<InterviewResult, InterviewResultMeta>> = {
  PENDING: {
    result: 'PENDING',
    label: 'Chờ kết quả',
    icon: 'clock',
    toneClass: 'rec-round-badge--pending',
  },
  PASS: {
    result: 'PASS',
    label: 'Đạt',
    icon: 'check-circle',
    toneClass: 'rec-round-badge--pass',
  },
  FAIL: {
    result: 'FAIL',
    label: 'Không đạt',
    icon: 'x',
    toneClass: 'rec-round-badge--fail',
  },
};

export const INTERVIEW_RESULT_ORDER: readonly InterviewResult[] = ['PASS', 'FAIL', 'PENDING'];

export function getInterviewResultMeta(result: InterviewResult): InterviewResultMeta {
  return INTERVIEW_RESULT_META[result] ?? INTERVIEW_RESULT_META.PENDING;
}

export interface InterviewSlotStatusMeta {
  readonly status: InterviewSlotStatus;
  readonly label: string;
  readonly icon: IconName;
  readonly toneClass: string;
}

export const INTERVIEW_SLOT_STATUS_META: Readonly<
  Record<InterviewSlotStatus, InterviewSlotStatusMeta>
> = {
  OPEN: {
    status: 'OPEN',
    label: 'Đang mở',
    icon: 'clock',
    toneClass: 'rj-badge-info',
  },
  PICKED: {
    status: 'PICKED',
    label: 'Đã chọn',
    icon: 'check-circle',
    toneClass: 'rj-badge-success',
  },
  CANCELLED: {
    status: 'CANCELLED',
    label: 'Đã hủy',
    icon: 'x',
    toneClass: 'rj-badge-neutral',
  },
  EXPIRED: {
    status: 'EXPIRED',
    label: 'Hết hạn',
    icon: 'clock',
    toneClass: 'rj-badge-neutral',
  },
};

export function getInterviewSlotStatusMeta(status: InterviewSlotStatus): InterviewSlotStatusMeta {
  return INTERVIEW_SLOT_STATUS_META[status] ?? INTERVIEW_SLOT_STATUS_META.OPEN;
}

export interface InterviewScheduleStatusMeta {
  readonly status: InterviewScheduleStatus;
  readonly label: string;
  readonly icon: IconName;
  readonly toneClass: string;
}

export const INTERVIEW_SCHEDULE_STATUS_META: Readonly<
  Record<InterviewScheduleStatus, InterviewScheduleStatusMeta>
> = {
  SCHEDULED: {
    status: 'SCHEDULED',
    label: 'Đã lên lịch',
    icon: 'calendar',
    toneClass: 'rj-badge-success',
  },
  DONE: {
    status: 'DONE',
    label: 'Đã hoàn thành',
    icon: 'badge-check',
    toneClass: 'rj-badge-brand',
  },
  CANCELLED: {
    status: 'CANCELLED',
    label: 'Đã hủy',
    icon: 'x',
    toneClass: 'rj-badge-error',
  },
  NO_SHOW: {
    status: 'NO_SHOW',
    label: 'Quá giờ',
    icon: 'alert-circle',
    toneClass: 'rj-badge-error',
  },
};

export function getInterviewScheduleStatusMeta(
  status: InterviewScheduleStatus,
): InterviewScheduleStatusMeta {
  return INTERVIEW_SCHEDULE_STATUS_META[status] ?? INTERVIEW_SCHEDULE_STATUS_META.SCHEDULED;
}

export function isWithdrawableStatus(status: ApplicationStatus): boolean {
  return status === 'SUBMITTED' || status === 'SCREENING' || status === 'INTERVIEW';
}

export function isOpenApplicationStatus(status: ApplicationStatus): boolean {
  return status !== 'HIRED' && status !== 'REJECTED' && status !== 'WITHDRAWN';
}

export function isAbortError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'name' in err && err.name === 'AbortError';
}

export function isRecruitmentConflictError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 409;
}

export function formatApplicationDateTime(iso: string | null | undefined): string {
  if (!iso) {
    return 'Chưa cập nhật';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(date);
  } catch {
    return date.toLocaleString('vi-VN');
  }
}

export function formatApplicationDate(iso: string | null | undefined): string {
  if (!iso) {
    return 'Chưa cập nhật';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(date);
  } catch {
    return date.toLocaleDateString('vi-VN');
  }
}

export function formatApplicationTime(iso: string | null | undefined): string {
  if (!iso) {
    return '';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(date);
  } catch {
    return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  }
}

export function mapRecruitmentError(
  err: unknown,
  context: RecruitmentErrorContext = 'list',
): string {
  if (err instanceof ApiError) {
    const code = err.code?.toUpperCase() ?? '';

    if (code === 'CONTACT_LOCKED') {
      return 'Liên hệ ứng viên đang bị khóa. Cần ứng viên ứng tuyển JD của doanh nghiệp hoặc được cán bộ duyệt mở liên hệ.';
    }

    if (code === 'OFFER_NOT_ELIGIBLE') {
      return 'Hồ sơ hiện chưa đủ điều kiện gửi Offer. Vui lòng tải lại dữ liệu mới nhất để kiểm tra.';
    }

    if (code === 'OFFER_ALREADY_EXISTS') {
      return 'Hồ sơ này đã được gửi Offer trước đó. Vui lòng tải lại dữ liệu mới nhất để xem chi tiết.';
    }

    if (code === 'OFFER_EXPIRED') {
      return 'Offer đã quá hạn phản hồi nên không thể thực hiện thao tác này.';
    }

    if (code === 'OFFER_ALREADY_RESPONDED') {
      return 'Offer này đã được phản hồi trước đó. Vui lòng tải lại dữ liệu mới nhất để kiểm tra.';
    }

    if (code === 'ONBOARD_NOT_ELIGIBLE') {
      return 'Chỉ có thể xác nhận đi làm sau khi ứng viên đã nhận Offer. Vui lòng tải lại dữ liệu mới nhất để kiểm tra.';
    }

    if (code === 'OFFER_NOT_FOUND') {
      return 'Không tìm thấy Offer tương ứng cho hồ sơ này.';
    }

    if (code === 'INVALID_APPLICATION_STATUS') {
      return 'Trạng thái hồ sơ hiện tại không cho phép thực hiện thao tác Offer này. Vui lòng tải lại dữ liệu mới nhất.';
    }

    if (code === 'SLOT_NOT_AVAILABLE') {
      return 'Khung giờ phỏng vấn này đã được chọn hoặc không còn khả dụng. Vui lòng tải lại dữ liệu mới nhất để kiểm tra.';
    }

    if (code === 'SLOT_EXPIRED') {
      return 'Khung giờ phỏng vấn này đã quá thời gian bắt đầu. Vui lòng tải lại dữ liệu mới nhất để chọn khung giờ khác.';
    }

    if (code === 'SLOT_NOT_FOUND') {
      return 'Không tìm thấy khung giờ phỏng vấn yêu cầu.';
    }

    if (code === 'SCHEDULE_ALREADY_EXISTS') {
      return 'Vòng phỏng vấn này đã có lịch hẹn được chốt trước đó. Vui lòng tải lại dữ liệu mới nhất để kiểm tra.';
    }

    if (code === 'ROUND_ALREADY_EVALUATED') {
      return 'Vòng phỏng vấn này đã có kết quả đánh giá nên không thể đề xuất hoặc đổi lịch.';
    }

    if (code === 'ROUND_NOT_FOUND') {
      return 'Không tìm thấy vòng phỏng vấn yêu cầu.';
    }

    if (code === 'APPLICATION_TERMINAL') {
      return 'Hồ sơ ứng tuyển đã ở trạng thái kết thúc, không thể thao tác lịch phỏng vấn.';
    }

    // Check optimistic-locking CONFLICT before context-specific 409 fallbacks
    if (code === 'CONFLICT') {
      if (
        context === 'round' ||
        context === 'transition' ||
        context === 'offer' ||
        context === 'interview' ||
        context === 'contact'
      ) {
        return 'Dữ liệu hồ sơ vừa được cập nhật ở phiên khác. Vui lòng tải lại dữ liệu mới nhất trước khi tiếp tục.';
      }
      return 'Trạng thái hồ sơ vừa được cập nhật. Vui lòng tải lại trang và thử lại.';
    }

    if (code === 'INVALID_TRANSITION') {
      return 'Không thể chuyển sang trạng thái đã chọn từ trạng thái hiện tại của hồ sơ. Vui lòng tải lại dữ liệu mới nhất để kiểm tra trạng thái mới.';
    }

    if (
      code === 'DUPLICATE_APPLICATION' ||
      code === 'ALREADY_APPLIED' ||
      (err.status === 409 && context === 'apply')
    ) {
      return 'Bạn đã có một hồ sơ đang xử lý cho vị trí này. Bạn chỉ có thể nộp lại sau khi rút hồ sơ trước đó.';
    }

    if (
      code === 'CANNOT_WITHDRAW' ||
      (code === 'INVALID_APPLICATION_STATE' && context === 'withdraw') ||
      (err.status === 409 && context === 'withdraw')
    ) {
      return 'Không thể rút hồ sơ ở giai đoạn đề nghị nhận việc trở đi hoặc khi hồ sơ đã kết thúc.';
    }

    if (code === 'INVALID_APPLICATION_STATE' && context === 'transition') {
      return 'Trạng thái hồ sơ hiện tại không cho phép chuyển trạng thái. Vui lòng tải lại dữ liệu mới nhất để kiểm tra.';
    }

    if (code === 'INVALID_APPLICATION_STATE' || (err.status === 409 && context === 'round')) {
      return 'Trạng thái hồ sơ hiện tại không cho phép thêm hoặc chỉnh sửa vòng phỏng vấn. Vui lòng tải lại dữ liệu mới nhất để kiểm tra.';
    }

    if (err.status === 409) {
      if (context === 'transition' || context === 'offer' || context === 'interview') {
        return 'Dữ liệu hồ sơ vừa được cập nhật ở phiên khác. Vui lòng tải lại dữ liệu mới nhất trước khi tiếp tục.';
      }
      return 'Trạng thái hồ sơ vừa được cập nhật. Vui lòng tải lại trang và thử lại.';
    }

    if (code === 'EXTERNAL_UNAVAILABLE' || (err.status === 503 && context === 'interview')) {
      return 'Hệ thống tạo phòng họp trực tuyến hiện chưa sẵn sàng. Vui lòng thử lại sau.';
    }

    if (code === 'CV_SERVICE_UNAVAILABLE' || err.status === 503) {
      return 'Hệ thống quản lý CV hiện chưa sẵn sàng. Vui lòng thử lại sau.';
    }

    if (code === 'JOB_NOT_ELIGIBLE') {
      return 'Vị trí tuyển dụng này đã hết hạn hoặc ngừng nhận hồ sơ.';
    }

    if (err.status === 404) {
      if (context === 'apply') {
        return 'Không tìm thấy vị trí tuyển dụng hoặc CV đã chọn.';
      }
      if (context === 'download') {
        return 'Không tìm thấy tệp CV đã nộp cho hồ sơ này.';
      }
      if (context === 'round') {
        return 'Không tìm thấy hồ sơ hoặc vòng phỏng vấn yêu cầu.';
      }
      if (context === 'jobs') {
        return 'Không tìm thấy danh sách vị trí tuyển dụng của doanh nghiệp.';
      }
      if (context === 'offer') {
        return 'Không tìm thấy Offer hoặc hồ sơ ứng tuyển yêu cầu.';
      }
      if (context === 'interview') {
        return 'Không tìm thấy vòng phỏng vấn hoặc khung giờ yêu cầu.';
      }
      return 'Không tìm thấy hồ sơ ứng tuyển yêu cầu.';
    }

    if (err.status === 403) {
      return 'Bạn không có quyền thực hiện thao tác này.';
    }

    if (err.status === 400 || code === 'VALIDATION_ERROR') {
      return 'Thông tin gửi lên chưa hợp lệ. Vui lòng kiểm tra lại và thử lại.';
    }

    if (context === 'download') {
      return 'Không thể tải tệp CV đã nộp. Vui lòng thử lại sau.';
    }
  }

  if (context === 'download') {
    return 'Không thể tải tệp CV đã nộp lúc này. Vui lòng kiểm tra kết nối và thử lại.';
  }

  return 'Không thể kết nối đến máy chủ lúc này. Vui lòng kiểm tra mạng và thử lại.';
}

export async function applyToJob(
  jobId: number,
  payload: ApplyJobRequest,
  signal?: AbortSignal,
): Promise<ApplicationDetailResponse> {
  return httpClient.request<ApplicationDetailResponse>(`/api/v1/jobs/${jobId}/apply`, {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function listMyApplications(
  params: ListMyApplicationsParams = {},
  signal?: AbortSignal,
): Promise<PageResponse<ApplicationSummaryResponse>> {
  const query = new URLSearchParams();
  const safePage = params.page && params.page >= 1 ? params.page : 1;
  const safeSize = params.size && params.size >= 1 ? Math.min(params.size, 100) : 10;

  query.set('page', String(safePage));
  query.set('size', String(safeSize));
  if (params.status) {
    query.set('status', params.status);
  }

  return httpClient.request<PageResponse<ApplicationSummaryResponse>>(
    `/api/v1/me/applications?${query.toString()}`,
    {
      method: 'GET',
      signal,
    },
  );
}

export async function getMyApplicationDetail(
  applicationId: number,
  signal?: AbortSignal,
): Promise<ApplicationDetailResponse> {
  return httpClient.request<ApplicationDetailResponse>(`/api/v1/me/applications/${applicationId}`, {
    method: 'GET',
    signal,
  });
}

export async function withdrawApplication(
  applicationId: number,
  payload: WithdrawApplicationRequest,
  signal?: AbortSignal,
): Promise<ApplicationDetailResponse> {
  return httpClient.request<ApplicationDetailResponse>(
    `/api/v1/me/applications/${applicationId}/withdraw`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    },
  );
}

export async function downloadMyApplicationCvSnapshot(
  applicationId: number,
  signal?: AbortSignal,
): Promise<BlobResponse> {
  return httpClient.requestBlob(`/api/v1/me/applications/${applicationId}/cv-snapshot`, {
    method: 'GET',
    signal,
  });
}

export async function fetchCandidateCvs(signal?: AbortSignal): Promise<CandidateCvListResult> {
  try {
    // CvController exposes candidate CVs at /api/v1/cvs returning CvResponse (name, targetPosition).
    type RawCandidateCvItem = {
      readonly id: number;
      readonly title?: string | null;
      readonly name?: string | null;
      readonly fileName?: string | null;
      readonly targetPosition?: string | null;
      readonly updatedAt?: string | null;
      readonly createdAt?: string | null;
      readonly isDefault?: boolean;
    };
    const response = await httpClient.request<
      readonly RawCandidateCvItem[] | { readonly items?: readonly RawCandidateCvItem[] }
    >('/api/v1/cvs', {
      method: 'GET',
      signal,
    });

    const rawItems: readonly RawCandidateCvItem[] = Array.isArray(response)
      ? response
      : response &&
          typeof response === 'object' &&
          'items' in response &&
          Array.isArray(response.items)
        ? response.items
        : [];

    const items: readonly CandidateCvItem[] = rawItems.map((item) => {
      const fileName = item.fileName ?? item.targetPosition;
      const updatedAt = item.updatedAt ?? item.createdAt;
      return {
        id: item.id,
        title: item.title ?? item.name ?? 'CV không tiêu đề',
        ...(fileName !== undefined ? { fileName } : {}),
        ...(updatedAt !== undefined ? { updatedAt } : {}),
        ...(item.isDefault !== undefined ? { isDefault: item.isDefault } : {}),
      };
    });

    return {
      availability: 'ready',
      items,
    };
  } catch (err: unknown) {
    if (isAbortError(err)) {
      throw err;
    }

    if (err instanceof ApiError) {
      if (err.status === 401) {
        throw err;
      }

      if (
        err.status === 403 ||
        err.status === 404 ||
        err.status === 501 ||
        err.status === 502 ||
        err.status === 503 ||
        err.status === 504 ||
        err.code === 'CV_SERVICE_UNAVAILABLE'
      ) {
        return {
          availability: 'unavailable',
          items: [],
          reason: 'Tính năng chọn và tải lên CV đang được hoàn thiện. Bạn vui lòng thử lại sau.',
        };
      }
    }

    return {
      availability: 'unavailable',
      items: [],
      reason: 'Không thể kết nối tới dịch vụ quản lý CV lúc này. Vui lòng thử lại sau.',
    };
  }
}

export async function listHrJobs(
  params: ListHrJobsParams = {},
  signal?: AbortSignal,
): Promise<PageResponse<HrJobSummaryResponse>> {
  const query = new URLSearchParams();
  const safePage = params.page && params.page >= 1 ? Math.floor(params.page) : 1;
  const safeSize = params.size && params.size >= 1 ? Math.min(Math.floor(params.size), 100) : 20;

  query.set('page', String(safePage));
  query.set('size', String(safeSize));

  return httpClient.request<PageResponse<HrJobSummaryResponse>>(
    `/api/v1/hr/jobs?${query.toString()}`,
    {
      method: 'GET',
      signal,
    },
  );
}

export async function listHrJobApplications(
  jobId: number,
  params: ListHrJobApplicationsParams = {},
  signal?: AbortSignal,
): Promise<PageResponse<HrApplicationSummaryResponse>> {
  const query = new URLSearchParams();
  const safePage = params.page && params.page >= 1 ? Math.floor(params.page) : 1;
  const safeSize = params.size && params.size >= 1 ? Math.min(Math.floor(params.size), 100) : 20;

  query.set('page', String(safePage));
  query.set('size', String(safeSize));
  if (params.status) {
    query.set('status', params.status);
  }

  return httpClient.request<PageResponse<HrApplicationSummaryResponse>>(
    `/api/v1/hr/jobs/${jobId}/applications?${query.toString()}`,
    {
      method: 'GET',
      signal,
    },
  );
}

export async function getApplicationProcessDetail(
  applicationId: number,
  signal?: AbortSignal,
): Promise<ApplicationProcessDetailResponse> {
  return httpClient.request<ApplicationProcessDetailResponse>(
    `/api/v1/applications/${applicationId}`,
    {
      method: 'GET',
      signal,
    },
  );
}

export async function downloadApplicationProcessCvSnapshot(
  applicationId: number,
  signal?: AbortSignal,
): Promise<BlobResponse> {
  return httpClient.requestBlob(`/api/v1/applications/${applicationId}/cv-snapshot`, {
    method: 'GET',
    signal,
  });
}

export async function transitionApplicationStatus(
  applicationId: number,
  payload: TransitionApplicationRequest,
  signal?: AbortSignal,
): Promise<ApplicationProcessDetailResponse> {
  return httpClient.request<ApplicationProcessDetailResponse>(
    `/api/v1/applications/${applicationId}/transition`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    },
  );
}

export async function addInterviewRound(
  applicationId: number,
  payload: CreateInterviewRoundRequest,
  signal?: AbortSignal,
): Promise<InterviewRoundResponse> {
  return httpClient.request<InterviewRoundResponse>(
    `/api/v1/applications/${applicationId}/rounds`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    },
  );
}

export async function updateInterviewRound(
  applicationId: number,
  roundId: number,
  payload: UpdateInterviewRoundRequest,
  signal?: AbortSignal,
): Promise<InterviewRoundResponse> {
  return httpClient.request<InterviewRoundResponse>(
    `/api/v1/applications/${applicationId}/rounds/${roundId}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
      signal,
    },
  );
}

export async function sendOffer(
  applicationId: number,
  payload: CreateOfferRequest,
  signal?: AbortSignal,
): Promise<OfferResponse> {
  return httpClient.request<OfferResponse>(`/api/v1/applications/${applicationId}/offer`, {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function confirmOfferOnboard(
  applicationId: number,
  signal?: AbortSignal,
): Promise<OfferResponse> {
  return httpClient.request<OfferResponse>(
    `/api/v1/applications/${applicationId}/offer/confirm-onboard`,
    {
      method: 'POST',
      signal,
    },
  );
}

export async function getMyOffers(signal?: AbortSignal): Promise<readonly OfferResponse[]> {
  return httpClient.request<readonly OfferResponse[]>('/api/v1/me/offers', {
    method: 'GET',
    signal,
  });
}

export async function getMyOfferDetail(
  offerId: number,
  signal?: AbortSignal,
): Promise<OfferResponse> {
  return httpClient.request<OfferResponse>(`/api/v1/me/offers/${offerId}`, {
    method: 'GET',
    signal,
  });
}

export async function acceptMyOffer(offerId: number, signal?: AbortSignal): Promise<OfferResponse> {
  return httpClient.request<OfferResponse>(`/api/v1/me/offers/${offerId}/accept`, {
    method: 'POST',
    signal,
  });
}

export async function declineMyOffer(
  offerId: number,
  payload: DeclineOfferRequest,
  signal?: AbortSignal,
): Promise<OfferResponse> {
  return httpClient.request<OfferResponse>(`/api/v1/me/offers/${offerId}/decline`, {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function getMyEmploymentRecords(
  signal?: AbortSignal,
): Promise<readonly EmploymentRecordResponse[]> {
  return httpClient.request<readonly EmploymentRecordResponse[]>('/api/v1/me/employment-records', {
    method: 'GET',
    signal,
  });
}

export async function proposeInterviewSlots(
  roundId: number,
  payload: ProposeInterviewSlotsPayload,
  signal?: AbortSignal,
): Promise<readonly InterviewSlotResponse[]> {
  return httpClient.request<readonly InterviewSlotResponse[]>(`/api/v1/rounds/${roundId}/slots`, {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function rescheduleInterviewRound(
  roundId: number,
  payload: ProposeInterviewSlotsPayload,
  signal?: AbortSignal,
): Promise<readonly InterviewSlotResponse[]> {
  return httpClient.request<readonly InterviewSlotResponse[]>(
    `/api/v1/rounds/${roundId}/reschedule`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    },
  );
}

export async function getHrCompanyInterviews(
  fromIso?: string,
  toIso?: string,
  signal?: AbortSignal,
): Promise<readonly HrInterviewCalendarItemResponse[]> {
  const qs = new URLSearchParams();
  if (fromIso) {
    qs.set('from', fromIso);
  }
  if (toIso) {
    qs.set('to', toIso);
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return httpClient.request<readonly HrInterviewCalendarItemResponse[]>(
    `/api/v1/companies/me/interviews${suffix}`,
    {
      method: 'GET',
      signal,
    },
  );
}

export async function getMyInterviews(
  signal?: AbortSignal,
): Promise<readonly CandidateInterviewInvitationResponse[]> {
  return httpClient.request<readonly CandidateInterviewInvitationResponse[]>(
    '/api/v1/me/interviews',
    {
      method: 'GET',
      signal,
    },
  );
}

export async function pickInterviewSlot(
  roundId: number,
  payload: PickInterviewSlotPayload,
  signal?: AbortSignal,
): Promise<InterviewScheduleResponse> {
  return httpClient.request<InterviewScheduleResponse>(`/api/v1/me/interviews/${roundId}/pick`, {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function listStaffApplications(
  params: ListStaffApplicationsParams = {},
  signal?: AbortSignal,
): Promise<PageResponse<StaffApplicationSummaryResponse>> {
  const query = new URLSearchParams();
  const safePage = params.page && params.page >= 1 ? Math.floor(params.page) : 1;
  const safeSize = params.size && params.size >= 1 ? Math.min(Math.floor(params.size), 100) : 20;

  query.set('page', String(safePage));
  query.set('size', String(safeSize));

  if (
    typeof params.companyId === 'number' &&
    Number.isInteger(params.companyId) &&
    params.companyId > 0
  ) {
    query.set('companyId', String(params.companyId));
  }
  if (typeof params.jobId === 'number' && Number.isInteger(params.jobId) && params.jobId > 0) {
    query.set('jobId', String(params.jobId));
  }
  if (params.status) {
    query.set('status', params.status);
  }

  return httpClient.request<PageResponse<StaffApplicationSummaryResponse>>(
    `/api/v1/staff/applications?${query.toString()}`,
    {
      method: 'GET',
      signal,
    },
  );
}

const BOARD_SELECTOR_PAGE_SIZE = 100;

async function collectAllPages<T>(
  fetchPage: (page: number, size: number) => Promise<PageResponse<T>>,
  signal?: AbortSignal,
): Promise<readonly T[]> {
  const firstPage = await fetchPage(1, BOARD_SELECTOR_PAGE_SIZE);
  const items = [...firstPage.items];
  const totalPages = Math.max(firstPage.totalPages, 1);

  for (let page = 2; page <= totalPages; page += 1) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const nextPage = await fetchPage(page, BOARD_SELECTOR_PAGE_SIZE);
    items.push(...nextPage.items);
  }

  return items;
}

export async function getJobBoard(jobId: number, signal?: AbortSignal): Promise<JobBoardData> {
  return httpClient.request<JobBoardData>(`/api/v1/jobs/${jobId}/board`, {
    method: 'GET',
    signal,
  });
}

export async function getStaffCompanies(
  signal?: AbortSignal,
): Promise<readonly CompanySummaryOption[]> {
  return collectAllPages(
    (page, size) =>
      httpClient.request<PageResponse<CompanySummaryOption>>(
        `/api/v1/staff/companies?page=${page}&size=${size}`,
        {
          method: 'GET',
          signal,
        },
      ),
    signal,
  );
}

export async function getStaffCompanyJobs(
  companyId: number,
  signal?: AbortSignal,
): Promise<readonly HrJobSummaryResponse[]> {
  return collectAllPages(
    (page, size) =>
      httpClient.request<PageResponse<HrJobSummaryResponse>>(
        `/api/v1/staff/companies/${companyId}/jobs?page=${page}&size=${size}`,
        {
          method: 'GET',
          signal,
        },
      ),
    signal,
  );
}

export interface ContactRequestStatusMeta {
  readonly status: ContactRequestStatus;
  readonly label: string;
  readonly icon: IconName;
  readonly toneClass: string;
}

export const CONTACT_REQUEST_STATUS_META: Readonly<
  Record<ContactRequestStatus, ContactRequestStatusMeta>
> = {
  PENDING: {
    status: 'PENDING',
    label: 'Chờ duyệt',
    icon: 'clock',
    toneClass: 'rj-badge-warning',
  },
  APPROVED: {
    status: 'APPROVED',
    label: 'Đã duyệt',
    icon: 'check-circle',
    toneClass: 'rj-badge-success',
  },
  REJECTED: {
    status: 'REJECTED',
    label: 'Đã từ chối',
    icon: 'x',
    toneClass: 'rj-badge-error',
  },
};

export function getContactRequestStatusMeta(
  status: ContactRequestStatus,
): ContactRequestStatusMeta {
  return CONTACT_REQUEST_STATUS_META[status] ?? CONTACT_REQUEST_STATUS_META.PENDING;
}

export function getContactAccessViaLabel(via: ContactAccessVia): string {
  return via === 'APPLICATION' ? 'Ứng tuyển JD' : 'Cán bộ duyệt mở liên hệ';
}

export async function searchHrCandidates(
  params: ListHrCandidatesParams = {},
  signal?: AbortSignal,
): Promise<PageResponse<HrCandidateSummaryResponse>> {
  const query = new URLSearchParams();
  const safePage = params.page && params.page >= 1 ? Math.floor(params.page) : 1;
  const safeSize = params.size && params.size >= 1 ? Math.min(Math.floor(params.size), 100) : 20;
  query.set('page', String(safePage));
  query.set('size', String(safeSize));
  if (params.q && params.q.trim().length > 0) {
    query.set('q', params.q.trim());
  }
  return httpClient.request<PageResponse<HrCandidateSummaryResponse>>(
    `/api/v1/candidates?${query.toString()}`,
    { method: 'GET', signal },
  );
}

export async function getHrCandidateDetail(
  userId: number,
  signal?: AbortSignal,
): Promise<HrCandidateSummaryResponse> {
  return httpClient.request<HrCandidateSummaryResponse>(`/api/v1/candidates/${userId}`, {
    method: 'GET',
    signal,
  });
}

export async function createContactRequest(
  userId: number,
  payload: CreateContactRequestPayload,
  signal?: AbortSignal,
): Promise<ContactRequestResponse> {
  return httpClient.request<ContactRequestResponse>(
    `/api/v1/candidates/${userId}/contact-requests`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    },
  );
}

export async function revealCandidateContact(
  userId: number,
  signal?: AbortSignal,
): Promise<CandidateContactResponse> {
  return httpClient.request<CandidateContactResponse>(`/api/v1/candidates/${userId}/contact`, {
    method: 'GET',
    signal,
  });
}

export async function listStaffContactRequests(
  params: ListStaffContactRequestsParams = {},
  signal?: AbortSignal,
): Promise<PageResponse<ContactRequestResponse>> {
  const query = new URLSearchParams();
  const safePage = params.page && params.page >= 1 ? Math.floor(params.page) : 1;
  const safeSize = params.size && params.size >= 1 ? Math.min(Math.floor(params.size), 100) : 20;
  query.set('page', String(safePage));
  query.set('size', String(safeSize));
  if (params.status) {
    query.set('status', params.status);
  }
  return httpClient.request<PageResponse<ContactRequestResponse>>(
    `/api/v1/staff/contact-requests?${query.toString()}`,
    { method: 'GET', signal },
  );
}

export async function approveStaffContactRequest(
  id: number,
  signal?: AbortSignal,
): Promise<ContactRequestResponse> {
  return httpClient.request<ContactRequestResponse>(
    `/api/v1/staff/contact-requests/${id}/approve`,
    { method: 'POST', signal },
  );
}

export async function rejectStaffContactRequest(
  id: number,
  payload: RejectContactRequestPayload,
  signal?: AbortSignal,
): Promise<ContactRequestResponse> {
  return httpClient.request<ContactRequestResponse>(`/api/v1/staff/contact-requests/${id}/reject`, {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function listStaffContactAccessLogs(
  params: ListStaffContactAccessLogsParams = {},
  signal?: AbortSignal,
): Promise<PageResponse<StaffContactAccessLogResponse>> {
  const query = new URLSearchParams();
  const safePage = params.page && params.page >= 1 ? Math.floor(params.page) : 1;
  const safeSize = params.size && params.size >= 1 ? Math.min(Math.floor(params.size), 100) : 20;
  query.set('page', String(safePage));
  query.set('size', String(safeSize));
  if (
    typeof params.companyId === 'number' &&
    Number.isInteger(params.companyId) &&
    params.companyId > 0
  ) {
    query.set('companyId', String(params.companyId));
  }
  if (typeof params.userId === 'number' && Number.isInteger(params.userId) && params.userId > 0) {
    query.set('userId', String(params.userId));
  }
  if (params.from) {
    query.set('from', params.from);
  }
  if (params.to) {
    query.set('to', params.to);
  }
  return httpClient.request<PageResponse<StaffContactAccessLogResponse>>(
    `/api/v1/staff/contact-access-logs?${query.toString()}`,
    { method: 'GET', signal },
  );
}

export async function getMyContactAccessLogs(
  page = 1,
  size = 20,
  signal?: AbortSignal,
): Promise<PageResponse<CandidateContactAccessLogResponse>> {
  const safePage = page >= 1 ? Math.floor(page) : 1;
  const safeSize = size >= 1 ? Math.min(Math.floor(size), 100) : 20;
  return httpClient.request<PageResponse<CandidateContactAccessLogResponse>>(
    `/api/v1/me/contact-access-logs?page=${safePage}&size=${safeSize}`,
    { method: 'GET', signal },
  );
}

function buildRecruitmentReportQuery(params: RecruitmentReportFilterParams = {}): string {
  const query = new URLSearchParams();
  if (params.from) {
    query.set('from', params.from);
  }
  if (params.to) {
    query.set('to', params.to);
  }
  if (
    typeof params.companyId === 'number' &&
    Number.isInteger(params.companyId) &&
    params.companyId > 0
  ) {
    query.set('companyId', String(params.companyId));
  }
  if (typeof params.jobId === 'number' && Number.isInteger(params.jobId) && params.jobId > 0) {
    query.set('jobId', String(params.jobId));
  }
  if (params.courseName && params.courseName.trim()) {
    query.set('courseName', params.courseName.trim());
  }
  const serialized = query.toString();
  return serialized ? `?${serialized}` : '';
}

export async function getRecruitmentReport(
  params: RecruitmentReportFilterParams = {},
  signal?: AbortSignal,
): Promise<RecruitmentReportData> {
  return httpClient.request<RecruitmentReportData>(
    `/api/v1/reports/recruitment${buildRecruitmentReportQuery(params)}`,
    { method: 'GET', signal },
  );
}

export async function exportRecruitmentReport(
  params: RecruitmentReportFilterParams = {},
  signal?: AbortSignal,
): Promise<BlobResponse> {
  return httpClient.requestBlob(
    `/api/v1/reports/recruitment/export${buildRecruitmentReportQuery(params)}`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
      signal,
    },
  );
}

export type {
  BoardCardItem,
  BoardColumn,
  CompanySummaryOption,
  JobBoardData,
  RecruitmentReportData,
  RecruitmentReportFilterParams,
};

export const recruitmentApi = {
  applyToJob,
  listMyApplications,
  getMyApplicationDetail,
  withdrawApplication,
  downloadMyApplicationCvSnapshot,
  fetchCandidateCvs,
  listHrJobs,
  listHrJobApplications,
  getApplicationProcessDetail,
  downloadApplicationProcessCvSnapshot,
  transitionApplicationStatus,
  addInterviewRound,
  updateInterviewRound,
  proposeInterviewSlots,
  rescheduleInterviewRound,
  getHrCompanyInterviews,
  getMyInterviews,
  pickInterviewSlot,
  sendOffer,
  confirmOfferOnboard,
  getMyOffers,
  getMyOfferDetail,
  acceptMyOffer,
  declineMyOffer,
  getMyEmploymentRecords,
  listStaffApplications,
  getJobBoard,
  getStaffCompanies,
  getStaffCompanyJobs,
  searchHrCandidates,
  getHrCandidateDetail,
  createContactRequest,
  revealCandidateContact,
  listStaffContactRequests,
  approveStaffContactRequest,
  rejectStaffContactRequest,
  listStaffContactAccessLogs,
  getMyContactAccessLogs,
  getRecruitmentReport,
  exportRecruitmentReport,
  isRecruitmentConflictError,
  mapRecruitmentError,
};
