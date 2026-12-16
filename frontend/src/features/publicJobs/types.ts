export interface PublicJobSkillItem {
  readonly skillCode: string;
  readonly skillName: string;
  readonly requiredLevel: number;
  readonly mandatory: boolean;
}

export interface PublicJobSummary {
  readonly id: number;
  readonly title: string;
  readonly companyId: number | null;
  readonly companyName: string;
  readonly companyLogoUrl: string | null;
  readonly location: string | null;
  readonly salaryRange: string | null;
  readonly deadline: string;
  readonly createdAt: string;
  readonly requiredSkills: PublicJobSkillItem[];
}

export interface PublicJobSearchResponse {
  readonly items: PublicJobSummary[];
  readonly page: number;
  readonly size: number;
  readonly totalItems: number;
  readonly totalPages: number;
}

export interface PublicJobLocationFacet {
  readonly location: string;
  readonly jobCount: number;
}

export interface PublicJobSkillFacet {
  readonly skillCode: string;
  readonly skillName: string;
  readonly skillGroup: string;
  readonly jobCount: number;
}

export interface PublicJobFacetsResponse {
  readonly totalOpenJobs: number;
  readonly closingSoonCount: number;
  readonly locations: PublicJobLocationFacet[];
  readonly skills: PublicJobSkillFacet[];
}

export interface PublicJobCompanyInfo {
  readonly id: number;
  readonly name: string;
  readonly logoUrl: string | null;
  readonly industry: string | null;
  readonly size: string | null;
  readonly city: string | null;
  readonly address: string | null;
  readonly website: string | null;
  readonly description: string | null;
}

export interface PublicJobDetailResponse extends PublicJobSummary {
  readonly description: string | null;
  readonly company: PublicJobCompanyInfo | null;
  readonly relatedJobs: PublicJobSummary[];
}

export type PublicJobSortOption = 'newest' | 'deadline_asc';

export interface PublicJobSearchParams {
  readonly q?: string;
  readonly location?: string;
  readonly skillCode?: readonly string[];
  readonly sort?: PublicJobSortOption;
  readonly page?: number;
  readonly size?: number;
}
