import { request } from '../../../shared/api/httpClient';
import type {
  CreateEvaluationRequest,
  EvaluationContext,
  EvaluationResponse,
  MentorCandidateSummaryResponse,
  MentorEvaluationTask,
  MentorEvaluationTasksResponse,
  UpdateEvaluationRequest,
} from '../types';

export interface FetchCandidateSummaryParams {
  readonly context: EvaluationContext;
  readonly userId: number;
  readonly batchId?: string | null;
  readonly interviewRoundId?: number | null;
}

/**
 * Fetches evaluation tasks assigned to the current mentor.
 *
 * GET /api/v1/mentor/evaluation-tasks?context=INTERNSHIP|INTERVIEW&batchId=
 */
export const fetchMentorEvaluationTasks = async (
  context: EvaluationContext,
  batchId?: string,
  signal?: AbortSignal,
): Promise<MentorEvaluationTasksResponse> => {
  const params = new URLSearchParams({ context });

  if (batchId && batchId.trim().length > 0) {
    params.set('batchId', batchId.trim());
  }

  const raw = await request<Partial<MentorEvaluationTasksResponse>>(
    `/api/v1/mentor/evaluation-tasks?${params.toString()}`,
    {
      method: 'GET',
      signal,
    },
  );

  const items: readonly MentorEvaluationTask[] = Array.isArray(raw.items) ? raw.items : [];
  const total = typeof raw.total === 'number' ? raw.total : items.length;
  const remainingCount =
    typeof raw.remainingCount === 'number'
      ? raw.remainingCount
      : items.filter((item) => item.status !== 'SUBMITTED').length;

  return {
    context: raw.context ?? context,
    batchId: raw.batchId ?? (batchId || null),
    total,
    remainingCount,
    items,
  };
};

/**
 * Fetches verified/self skill summaries and batch internship tasks for an assigned candidate.
 *
 * GET /api/v1/mentor/evaluation-tasks/candidate-summary
 */
export const fetchMentorCandidateSummary = (
  { context, userId, batchId, interviewRoundId }: FetchCandidateSummaryParams,
  signal?: AbortSignal,
): Promise<MentorCandidateSummaryResponse> => {
  const params = new URLSearchParams({
    context,
    userId: String(userId),
  });

  if (context === 'INTERNSHIP' && batchId) {
    params.set('batchId', batchId);
  }
  if (context === 'INTERVIEW' && interviewRoundId !== null && interviewRoundId !== undefined) {
    params.set('interviewRoundId', String(interviewRoundId));
  }

  return request<MentorCandidateSummaryResponse>(
    `/api/v1/mentor/evaluation-tasks/candidate-summary?${params.toString()}`,
    {
      method: 'GET',
      signal,
    },
  );
};

export const createEvaluation = (payload: CreateEvaluationRequest): Promise<EvaluationResponse> =>
  request<EvaluationResponse>('/api/v1/evaluations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const fetchEvaluation = (
  evaluationId: number,
  signal?: AbortSignal,
): Promise<EvaluationResponse> =>
  request<EvaluationResponse>(`/api/v1/evaluations/${evaluationId}`, {
    method: 'GET',
    signal,
  });

export const updateEvaluation = (
  evaluationId: number,
  payload: UpdateEvaluationRequest,
): Promise<EvaluationResponse | void> =>
  request<EvaluationResponse | void>(`/api/v1/evaluations/${evaluationId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

export const submitEvaluation = (evaluationId: number): Promise<EvaluationResponse | void> =>
  request<EvaluationResponse | void>(`/api/v1/evaluations/${evaluationId}/submit`, {
    method: 'POST',
  });
