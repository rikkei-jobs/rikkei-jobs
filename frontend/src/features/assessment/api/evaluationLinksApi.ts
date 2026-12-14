import { request } from '../../../shared/api/httpClient';

export interface EvaluationLinkResolution {
  accessToken: string;

  user: {
    id: number;
    email: string;
    fullName: string;
    role: string;
    companyId: number | null;
    status: string;
    mustChangePassword: boolean;
  };

  evaluationId: number;
  status: 'DRAFT' | 'SUBMITTED';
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
