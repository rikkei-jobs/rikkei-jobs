import { request } from '../../../shared/api/httpClient';
import type { SkillComparisonItem } from '../types/skillComparison';

export const fetchSkillComparison = (
  signal?: AbortSignal,
): Promise<SkillComparisonItem[]> => {
  return request<SkillComparisonItem[]>('/api/v1/me/skill-comparison', {
    method: 'GET',
    signal,
  });
};