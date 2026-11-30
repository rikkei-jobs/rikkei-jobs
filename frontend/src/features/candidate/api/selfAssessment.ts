import { request } from '../../../shared/api/httpClient';

import type {
  SelfAssessmentTemplate,
  SubmitSelfAssessmentRequest,
  SubmitSelfAssessmentResponse,
} from '../types/selfAssessment';

export const fetchSelfAssessmentTemplate = (
  signal?: AbortSignal,
): Promise<SelfAssessmentTemplate> => {
  return request<SelfAssessmentTemplate>('/api/v1/me/self-assessment/template', {
    method: 'GET',
    signal,
  });
};

export const submitSelfAssessment = (
  data: SubmitSelfAssessmentRequest,
): Promise<SubmitSelfAssessmentResponse> => {
  return request<SubmitSelfAssessmentResponse>('/api/v1/me/self-assessments', {
    method: 'POST',
    body: JSON.stringify(data),
  });
};
