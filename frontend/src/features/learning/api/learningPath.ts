import { request } from '../../../shared/api/httpClient';
import type { LearningPath } from '../types';

export const fetchLearningPath = (signal?: AbortSignal): Promise<LearningPath> =>
  request<LearningPath>('/api/v1/me/learning-path', { method: 'GET', signal });

export const generateLearningPath = (): Promise<LearningPath> =>
  request<LearningPath>('/api/v1/me/learning-path', { method: 'POST' });
