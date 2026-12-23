import { request } from '../../../shared/api/httpClient';

export interface AdminSkill {
  readonly id: number;
  readonly code: string;
  readonly nameVi: string;
  readonly nameEn: string;
  readonly skillGroup: string | null;
  readonly scale: string | null;
  readonly description: string | null;
  readonly active: boolean;
}

export interface AdminSkillPayload {
  readonly code: string;
  readonly nameVi: string;
  readonly nameEn: string;
  readonly skillGroup?: string;
  readonly scale?: string;
  readonly description?: string;
  readonly active?: boolean;
}

export interface ScoreWeightItem {
  readonly source: string;
  readonly weight: number;
}

export interface AdminTemplateCriterion {
  readonly id?: number;
  readonly skillId: number;
  readonly description: string;
  readonly weight: number;
}

export interface AdminTemplate {
  readonly id: number;
  readonly name: string;
  readonly position: string;
  readonly context: string;
  readonly active: boolean;
  readonly criteria: AdminTemplateCriterion[];
}

export interface AdminTemplatePayload {
  readonly name: string;
  readonly position: string;
  readonly context: string;
  readonly active?: boolean;
  readonly criteria: AdminTemplateCriterion[];
}

export type AdminDataReportStatus = 'OPEN' | 'RESOLVED' | 'REJECTED';

export interface AdminDataReport {
  readonly id: number;
  readonly userId: number;
  readonly evidenceId: number;
  readonly content: string;
  readonly status: AdminDataReportStatus;
  readonly resolution: string | null;
  readonly resolvedBy: number | null;
  readonly resolvedAt: string | null;
  readonly createdAt: string;
}

export interface AdminDataReportPage {
  readonly items: AdminDataReport[];
  readonly page: number;
  readonly size: number;
  readonly totalItems: number;
  readonly totalPages: number;
}

export interface ChangeLogEntry {
  readonly id: number;
  readonly entity: string;
  readonly entityId: number;
  readonly field: string;
  readonly oldValue: string | null;
  readonly newValue: string | null;
  readonly reason: string;
  readonly adminId: number;
  readonly createdAt: string;
}

export interface ChangeLogPage {
  readonly items: ChangeLogEntry[];
  readonly page: number;
  readonly size: number;
  readonly totalItems: number;
  readonly totalPages: number;
}

const jsonInit = (method: string, payload?: unknown): RequestInit => ({
  method,
  body: payload === undefined ? undefined : JSON.stringify(payload),
});

export const listAdminSkills = (signal?: AbortSignal): Promise<AdminSkill[]> =>
  request<AdminSkill[]>('/api/v1/admin/skills', { method: 'GET', signal });

export const createAdminSkill = (
  payload: AdminSkillPayload,
  signal?: AbortSignal,
): Promise<AdminSkill> =>
  request<AdminSkill>('/api/v1/admin/skills', { ...jsonInit('POST', payload), signal });

export const updateAdminSkill = (
  id: number,
  payload: AdminSkillPayload,
  signal?: AbortSignal,
): Promise<AdminSkill> =>
  request<AdminSkill>(`/api/v1/admin/skills/${id}`, { ...jsonInit('PUT', payload), signal });

export const setAdminSkillActive = (
  id: number,
  active: boolean,
  signal?: AbortSignal,
): Promise<AdminSkill> =>
  request<AdminSkill>(`/api/v1/admin/skills/${id}/active`, {
    ...jsonInit('PATCH', { active }),
    signal,
  });

export const deleteAdminSkill = (id: number, signal?: AbortSignal): Promise<void> =>
  request<void>(`/api/v1/admin/skills/${id}`, { method: 'DELETE', signal });

export const listScoreWeights = (signal?: AbortSignal): Promise<ScoreWeightItem[]> =>
  request<ScoreWeightItem[]>('/api/v1/admin/score-weights', { method: 'GET', signal });

export const updateScoreWeights = (
  weights: ScoreWeightItem[],
  signal?: AbortSignal,
): Promise<ScoreWeightItem[]> =>
  request<ScoreWeightItem[]>('/api/v1/admin/score-weights', {
    ...jsonInit('PUT', { weights }),
    signal,
  });

export const listAdminTemplates = (signal?: AbortSignal): Promise<AdminTemplate[]> =>
  request<AdminTemplate[]>('/api/v1/admin/evaluation-templates', { method: 'GET', signal });

export const createAdminTemplate = (
  payload: AdminTemplatePayload,
  signal?: AbortSignal,
): Promise<AdminTemplate> =>
  request<AdminTemplate>('/api/v1/admin/evaluation-templates', {
    ...jsonInit('POST', payload),
    signal,
  });

export const updateAdminTemplate = (
  id: number,
  payload: AdminTemplatePayload,
  signal?: AbortSignal,
): Promise<AdminTemplate> =>
  request<AdminTemplate>(`/api/v1/admin/evaluation-templates/${id}`, {
    ...jsonInit('PUT', payload),
    signal,
  });

export const deleteAdminTemplate = (id: number, signal?: AbortSignal): Promise<void> =>
  request<void>(`/api/v1/admin/evaluation-templates/${id}`, { method: 'DELETE', signal });

export const listAdminDataReports = (
  filters: { status?: AdminDataReportStatus | ''; page?: number; size?: number },
  signal?: AbortSignal,
): Promise<AdminDataReportPage> => {
  const params = new URLSearchParams();
  if (filters.status) {
    params.set('status', filters.status);
  }
  params.set('page', String(filters.page ?? 1));
  params.set('size', String(filters.size ?? 20));
  return request<AdminDataReportPage>(`/api/v1/admin/data-reports?${params.toString()}`, {
    method: 'GET',
    signal,
  });
};

export const resolveAdminDataReport = (
  id: number,
  payload: { status: 'RESOLVED' | 'REJECTED'; resolution: string },
  signal?: AbortSignal,
): Promise<AdminDataReport> =>
  request<AdminDataReport>(`/api/v1/admin/data-reports/${id}`, {
    ...jsonInit('PUT', payload),
    signal,
  });

export const listChangeLogs = (
  filters: { entity?: string; from?: string; to?: string; page?: number; size?: number },
  signal?: AbortSignal,
): Promise<ChangeLogPage> => {
  const params = new URLSearchParams();
  if (filters.entity) {
    params.set('entity', filters.entity);
  }
  if (filters.from) {
    params.set('from', filters.from);
  }
  if (filters.to) {
    params.set('to', filters.to);
  }
  params.set('page', String(filters.page ?? 1));
  params.set('size', String(filters.size ?? 20));
  return request<ChangeLogPage>(`/api/v1/admin/change-logs?${params.toString()}`, {
    method: 'GET',
    signal,
  });
};
