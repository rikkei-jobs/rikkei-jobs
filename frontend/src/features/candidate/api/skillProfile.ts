import { request } from '../../../shared/api/httpClient';

export type SkillLevel = 'BASIC' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';
export type EvidenceSource = 'LMS' | 'EXAM' | 'INTERNSHIP' | 'MENTOR' | 'SELF';

export interface SkillRef {
  readonly id: number;
  readonly code: string;
  readonly name: string;
  readonly group: string;
}

export interface SkillEvidence {
  /** NT-12: evidence id used by the "Báo dữ liệu sai" action (absent in older fixtures). */
  readonly id?: number;
  readonly source: EvidenceSource;
  readonly title: string;
  readonly score: number;
  readonly recordedAt: string;
  readonly verified: boolean;
}

export interface SkillSourceContribution {
  readonly source: Exclude<EvidenceSource, 'SELF'>;
  readonly score: number;
  readonly weight: number;
  readonly contribution: number;
}

export interface SkillProfileItem {
  readonly skill: SkillRef;
  readonly verifiedScore: number | null;
  readonly selfScore: number | null;
  readonly level: SkillLevel | null;
  readonly evidences: readonly SkillEvidence[];
  readonly sourceContributions?: readonly SkillSourceContribution[];
  readonly manuallyAdjusted?: boolean;
}

export interface OverallCompetency {
  readonly score: number | null;
  readonly level: SkillLevel | null;
}

export interface BadgeRule {
  readonly type?: string | null;
  readonly skillCode?: string | null;
  readonly minScore?: number | null;
  readonly minSources?: number | null;
  readonly sourceCodePrefix?: string | null;
}

export interface CandidateBadge {
  readonly id: number;
  readonly code: string;
  readonly name: string;
  readonly icon: string | null;
  readonly grantedAt: string;
  readonly revokedAt: string | null;
  readonly active: boolean;
  readonly rule: BadgeRule | null;
}

export const fetchMySkills = (signal?: AbortSignal): Promise<SkillProfileItem[]> =>
  request<SkillProfileItem[]>('/api/v1/profiles/me/skills', {
    method: 'GET',
    signal,
  });

export const fetchUserSkills = (
  userId: number,
  signal?: AbortSignal,
): Promise<SkillProfileItem[]> =>
  request<SkillProfileItem[]>(`/api/v1/profiles/${userId}/skills`, {
    method: 'GET',
    signal,
  });

export const recomputeMySkills = (signal?: AbortSignal): Promise<SkillProfileItem[]> =>
  request<SkillProfileItem[]>('/api/v1/profiles/me/skills/recompute', {
    method: 'POST',
    signal,
  });

export const fetchMyCompetency = (signal?: AbortSignal): Promise<OverallCompetency> =>
  request<OverallCompetency>('/api/v1/profiles/me/competency', {
    method: 'GET',
    signal,
  });

export const fetchUserCompetency = (
  userId: number,
  signal?: AbortSignal,
): Promise<OverallCompetency> =>
  request<OverallCompetency>(`/api/v1/profiles/${userId}/competency`, {
    method: 'GET',
    signal,
  });

export const fetchUserBadges = (userId: number, signal?: AbortSignal): Promise<CandidateBadge[]> =>
  request<CandidateBadge[]>(`/api/v1/profiles/${userId}/badges`, {
    method: 'GET',
    signal,
  });
