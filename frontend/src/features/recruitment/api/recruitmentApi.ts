import { request } from '../../../shared/api/httpClient';
import type {
  ApplicationProcessDetail,
  ApplicationStatus,
  CreateInterviewRoundPayload,
  CreateOfferPayload,
  DeclineOfferPayload,
  EmploymentRecord,
  InterviewRound,
  OfferInfo,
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
