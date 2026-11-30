import { request } from '../../../shared/api/httpClient';
import type { EvaluationContext, EvaluationCriterion, EvaluationTemplate } from '../types';

export type EvaluationTemplateCriterion = EvaluationCriterion;

export type EvaluationTemplateItem = EvaluationTemplate;

/**
 * Fetches active evaluation templates for the authenticated mentor.
 * Endpoint: GET /api/v1/evaluation-templates
 */
export function fetchEvaluationTemplates(signal?: AbortSignal): Promise<EvaluationTemplateItem[]>;
export function fetchEvaluationTemplates(
  context: EvaluationContext,
  signal?: AbortSignal,
): Promise<EvaluationTemplateItem[]>;
export function fetchEvaluationTemplates(
  contextOrSignal?: EvaluationContext | AbortSignal,
  maybeSignal?: AbortSignal,
): Promise<EvaluationTemplateItem[]> {
  const context = typeof contextOrSignal === 'string' ? contextOrSignal : undefined;
  const signal = typeof contextOrSignal === 'string' ? maybeSignal : contextOrSignal;
  const endpoint = context
    ? `/api/v1/evaluation-templates?${new URLSearchParams({ context }).toString()}`
    : '/api/v1/evaluation-templates';

  return request<EvaluationTemplateItem[]>(endpoint, {
    method: 'GET',
    signal,
  });
}
