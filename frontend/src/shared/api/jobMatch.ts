import { request } from './httpClient';

export interface JobMatchSkillItem {
  readonly skill: string;
  readonly skillCode?: string;
  readonly required: boolean;
  readonly minScore: number;
  readonly candidateScore: number;
  readonly gap?: number;
}

export interface JobMatchResponse {
  readonly jobId?: number;
  readonly userId?: number;
  readonly score: number;
  readonly belowMinimum: boolean;
  readonly met: readonly JobMatchSkillItem[];
  readonly missing: readonly JobMatchSkillItem[];
  readonly computedAt?: string;
}

export async function getMyJobMatch(
  jobId: number,
  signal?: AbortSignal,
): Promise<JobMatchResponse> {
  return request<JobMatchResponse>(`/api/v1/jobs/${jobId}/match/me`, { signal });
}

export async function getCandidateJobMatch(
  jobId: number,
  userId: number,
  signal?: AbortSignal,
): Promise<JobMatchResponse> {
  return request<JobMatchResponse>(`/api/v1/jobs/${jobId}/match/${userId}`, { signal });
}

export const jobMatchApi = {
  getMyJobMatch,
  getCandidateJobMatch,
};
