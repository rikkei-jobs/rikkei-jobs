import { request } from '../../../shared/api/httpClient';
import type {
  CompanyProfile,
  CreateHrAccountPayload,
  CreateHrAccountResult,
  HrAccountDetail,
  LockHrAccountPayload,
  StaffCompaniesQuery,
  StaffCompanyDetail,
  StaffCompanyListResponse,
} from '../types/company.types';

interface RawCompanyPage extends Partial<StaffCompanyListResponse> {
  readonly content?: readonly CompanyProfile[];
}

function normalizeCompanyPage(
  raw: RawCompanyPage,
  fallbackPage: number,
  fallbackSize: number,
): StaffCompanyListResponse {
  const items = Array.isArray(raw.items)
    ? raw.items
    : Array.isArray(raw.content)
      ? raw.content
      : [];
  const size = typeof raw.size === 'number' && raw.size > 0 ? raw.size : fallbackSize;
  const totalItems = typeof raw.totalItems === 'number' ? raw.totalItems : items.length;
  const totalPages =
    typeof raw.totalPages === 'number' ? raw.totalPages : Math.max(1, Math.ceil(totalItems / size));

  return {
    items,
    page: typeof raw.page === 'number' && raw.page > 0 ? raw.page : fallbackPage,
    size,
    totalItems,
    totalPages,
  };
}

export async function fetchStaffCompanies(
  query: StaffCompaniesQuery = {},
  signal?: AbortSignal,
): Promise<StaffCompanyListResponse> {
  const page = query.page ?? 1;
  const size = query.size ?? 20;
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('size', String(size));

  const trimmedQ = query.q?.trim();
  if (trimmedQ) {
    params.set('q', trimmedQ);
  }
  if (query.status) {
    params.set('status', query.status);
  }

  const raw = await request<RawCompanyPage>(`/api/v1/staff/companies?${params.toString()}`, {
    signal,
  });
  return normalizeCompanyPage(raw, page, size);
}

export async function fetchStaffCompanyDetail(
  companyId: number,
  signal?: AbortSignal,
): Promise<StaffCompanyDetail> {
  return request<StaffCompanyDetail>(`/api/v1/staff/companies/${companyId}`, { signal });
}

export async function createStaffHrAccount(
  companyId: number,
  payload: CreateHrAccountPayload,
  signal?: AbortSignal,
): Promise<CreateHrAccountResult> {
  return request<CreateHrAccountResult>(`/api/v1/staff/companies/${companyId}/hr-accounts`, {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function lockStaffHrAccount(
  userId: number,
  payload: LockHrAccountPayload,
  signal?: AbortSignal,
): Promise<HrAccountDetail> {
  return request<HrAccountDetail>(`/api/v1/staff/hr-accounts/${userId}/lock`, {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function unlockStaffHrAccount(
  userId: number,
  signal?: AbortSignal,
): Promise<HrAccountDetail> {
  return request<HrAccountDetail>(`/api/v1/staff/hr-accounts/${userId}/unlock`, {
    method: 'POST',
    signal,
  });
}
