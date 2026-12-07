import { request } from '../../../shared/api/httpClient';
import type {
  ApplicationProcessDetail,
  ApplicationStatus,
  BoardCardItem,
  CandidateInterviewInvitation,
  CompanyJobOption,
  CompanySummaryOption,
  CreateInterviewRoundPayload,
  CreateOfferPayload,
  DeclineOfferPayload,
  EmploymentRecord,
  HrInterviewCalendarItem,
  InterviewRound,
  InterviewSchedule,
  InterviewSlot,
  JobBoardData,
  OfferInfo,
  PickInterviewSlotPayload,
  ProposeInterviewSlotsPayload,
  RecruitmentPageResponse,
  StaffApplicationSummary,
  TransitionApplicationPayload,
  UpdateInterviewRoundPayload,
} from '../types';

export interface ApplicationsFilterParams {
  readonly companyId?: number;
  readonly jobId?: number;
  readonly status?: ApplicationStatus | '';
  readonly page?: number;
  readonly size?: number;
}

function buildQuery(params: ApplicationsFilterParams): string {
  const qs = new URLSearchParams();
  if (params.companyId !== undefined) {
    qs.set('companyId', String(params.companyId));
  }
  if (params.jobId !== undefined) {
    qs.set('jobId', String(params.jobId));
  }
  if (params.status) {
    qs.set('status', params.status);
  }
  if (params.page !== undefined) {
    qs.set('page', String(params.page));
  }
  if (params.size !== undefined) {
    qs.set('size', String(params.size));
  }
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export async function getHrApplications(
  params: ApplicationsFilterParams = {},
): Promise<RecruitmentPageResponse<StaffApplicationSummary>> {
  return request<RecruitmentPageResponse<StaffApplicationSummary>>(
    `/api/v1/hr/applications${buildQuery(params)}`,
  );
}

export async function getStaffApplications(
  params: ApplicationsFilterParams = {},
): Promise<RecruitmentPageResponse<StaffApplicationSummary>> {
  return request<RecruitmentPageResponse<StaffApplicationSummary>>(
    `/api/v1/staff/applications${buildQuery(params)}`,
  );
}

export async function getMyApplications(
  page = 0,
  size = 20,
): Promise<RecruitmentPageResponse<StaffApplicationSummary>> {
  return request<RecruitmentPageResponse<StaffApplicationSummary>>(
    `/api/v1/me/applications?page=${page}&size=${size}`,
  );
}

export async function getApplicationDetail(
  applicationId: number,
): Promise<ApplicationProcessDetail> {
  return request<ApplicationProcessDetail>(`/api/v1/applications/${applicationId}`);
}

export async function transitionApplicationStatus(
  applicationId: number,
  payload: TransitionApplicationPayload,
): Promise<ApplicationProcessDetail> {
  return request<ApplicationProcessDetail>(`/api/v1/applications/${applicationId}/transition`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function addInterviewRound(
  applicationId: number,
  payload: CreateInterviewRoundPayload,
): Promise<InterviewRound> {
  return request<InterviewRound>(`/api/v1/applications/${applicationId}/rounds`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateInterviewRound(
  applicationId: number,
  roundId: number,
  payload: UpdateInterviewRoundPayload,
): Promise<InterviewRound> {
  return request<InterviewRound>(`/api/v1/applications/${applicationId}/rounds/${roundId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function sendOffer(
  applicationId: number,
  payload: CreateOfferPayload,
): Promise<OfferInfo> {
  return request<OfferInfo>(`/api/v1/applications/${applicationId}/offer`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function confirmOfferOnboard(applicationId: number): Promise<OfferInfo> {
  return request<OfferInfo>(`/api/v1/applications/${applicationId}/offer/confirm-onboard`, {
    method: 'POST',
  });
}

export async function getMyOffers(signal?: AbortSignal): Promise<readonly OfferInfo[]> {
  return request<readonly OfferInfo[]>('/api/v1/me/offers', { signal });
}

export async function getMyOfferDetail(offerId: number): Promise<OfferInfo> {
  return request<OfferInfo>(`/api/v1/me/offers/${offerId}`);
}

export async function acceptMyOffer(offerId: number): Promise<OfferInfo> {
  return request<OfferInfo>(`/api/v1/me/offers/${offerId}/accept`, {
    method: 'POST',
  });
}

export async function declineMyOffer(
  offerId: number,
  payload: DeclineOfferPayload,
): Promise<OfferInfo> {
  return request<OfferInfo>(`/api/v1/me/offers/${offerId}/decline`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function getMyEmploymentRecords(
  signal?: AbortSignal,
): Promise<readonly EmploymentRecord[]> {
  return request<readonly EmploymentRecord[]>('/api/v1/me/employment-records', { signal });
}

export async function proposeInterviewSlots(
  roundId: number,
  payload: ProposeInterviewSlotsPayload,
): Promise<readonly InterviewSlot[]> {
  return request<readonly InterviewSlot[]>(`/api/v1/rounds/${roundId}/slots`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function rescheduleInterviewRound(
  roundId: number,
  payload: ProposeInterviewSlotsPayload,
): Promise<readonly InterviewSlot[]> {
  return request<readonly InterviewSlot[]>(`/api/v1/rounds/${roundId}/reschedule`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function getHrCompanyInterviews(
  fromIso: string,
  toIso: string,
  signal?: AbortSignal,
): Promise<readonly HrInterviewCalendarItem[]> {
  const qs = new URLSearchParams({
    from: fromIso,
    to: toIso,
  });
  return request<readonly HrInterviewCalendarItem[]>(
    `/api/v1/companies/me/interviews?${qs.toString()}`,
    { signal },
  );
}

export async function getMyInterviews(
  signal?: AbortSignal,
): Promise<readonly CandidateInterviewInvitation[]> {
  return request<readonly CandidateInterviewInvitation[]>('/api/v1/me/interviews', { signal });
}

export async function pickInterviewSlot(
  roundId: number,
  payload: PickInterviewSlotPayload,
): Promise<InterviewSchedule> {
  return request<InterviewSchedule>(`/api/v1/me/interviews/${roundId}/pick`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function getJobBoard(jobId: number, signal?: AbortSignal): Promise<JobBoardData> {
  return request<JobBoardData>(`/api/v1/jobs/${jobId}/board`, { signal });
}

export async function getMyCompanyJobs(signal?: AbortSignal): Promise<readonly CompanyJobOption[]> {
  return request<readonly CompanyJobOption[]>('/api/v1/companies/me/jobs', { signal });
}

export async function getStaffCompanies(
  signal?: AbortSignal,
): Promise<readonly CompanySummaryOption[]> {
  return request<readonly CompanySummaryOption[]>('/api/v1/staff/companies', { signal });
}

export async function getStaffCompanyJobs(
  companyId: number,
  signal?: AbortSignal,
): Promise<readonly CompanyJobOption[]> {
  return request<readonly CompanyJobOption[]>(`/api/v1/staff/companies/${companyId}/jobs`, {
    signal,
  });
}

export type { BoardCardItem };
