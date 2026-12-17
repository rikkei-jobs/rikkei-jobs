import { request } from '../../../shared/api/httpClient';

export type EvaluationLinkStatus = 'DRAFT' | 'SUBMITTED';

export interface MentorLinkUser {
  readonly id: number;
  readonly email: string;
  readonly fullName: string;
  readonly role: string;
  readonly companyId: number | null;
  readonly lmsUserId?: string | null;
  readonly status: string;
  readonly mustChangePassword?: boolean;
}

export interface EvaluationLinkResolution {
  readonly accessToken: string;
  readonly user: MentorLinkUser;
  readonly evaluationId: number;
  readonly status: EvaluationLinkStatus;
  readonly readOnly: boolean;
}

export const resolveMentorEvaluationLink = (
  token: string,
  signal?: AbortSignal,
): Promise<EvaluationLinkResolution> =>
  request<EvaluationLinkResolution>(`/api/v1/evaluate/${encodeURIComponent(token)}`, {
    method: 'GET',
    skipAuth: true,
    signal,
  });
