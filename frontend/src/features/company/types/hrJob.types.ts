/* cspell:words PARTTIME */
export type HrJobStatus = 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'CLOSED';

export type HrJobEffectiveStatus = HrJobStatus | 'EXPIRED';

export type HrJobStatusFilter = 'ALL' | HrJobEffectiveStatus;

export type JobLevel = 'INTERN' | 'FRESHER' | 'JUNIOR' | 'MIDDLE' | 'SENIOR';

export type JobType = 'FULLTIME' | 'PARTTIME' | 'INTERNSHIP';

export type HrJobResponseType = JobType | 'RECRUITMENT';

export type WorkMode = 'ONSITE' | 'HYBRID' | 'REMOTE';

export interface SkillCatalogItem {
  readonly id: number;
  readonly code: string;
  readonly name: string;
  readonly group: string;
}

export interface HrJobSkillDto {
  readonly id: number;
  readonly skillId: number | null;
  readonly skillCode: string;
  readonly skillName: string;
  readonly required: boolean;
  readonly mandatory?: boolean;
  readonly minScore: number;
  readonly requiredLevel?: number;
}

export interface HrJobSkillInput {
  readonly skillId: number;
  readonly required: boolean;
  readonly minScore: number;
}

export interface HrJobSummary {
  readonly id: number;
  readonly title: string;
  readonly companyId: number;
  readonly companyName: string;
  readonly position: string | null;
  readonly level: JobLevel | null;
  readonly type: HrJobResponseType;
  readonly preferredBatch: string | null;
  readonly durationWeeks: number | null;
  readonly quantity: number;
  readonly city: string | null;
  readonly address: string | null;
  readonly location: string | null;
  readonly workMode: WorkMode | null;
  readonly salaryMin: number | null;
  readonly salaryMax: number | null;
  readonly salaryRange: string | null;
  readonly deadline: string;
  readonly status: HrJobStatus;
  readonly effectiveStatus?: HrJobEffectiveStatus;
  readonly expired?: boolean;
  readonly rejectionReason: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly skills?: readonly HrJobSkillDto[];
}

export interface HrJobDetail extends HrJobSummary {
  readonly description: string | null;
  readonly requirements: string | null;
  readonly benefits: string | null;
  readonly createdBy?: number | null;
}

export interface HrJobPageResponse {
  readonly items: readonly HrJobSummary[];
  readonly page: number;
  readonly size: number;
  readonly totalItems: number;
  readonly totalPages: number;
}

export interface JobApplicationStatusCounts {
  readonly submitted: number;
  readonly screening: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly rejected: number;
}

export interface HrJobApplicationSummary extends HrJobSummary {
  readonly statusCounts: JobApplicationStatusCounts;
  readonly totalApplications: number;
  readonly shortlistCount: number;
}

export interface HrJobSummaryPageResponse {
  readonly items: readonly HrJobApplicationSummary[];
  readonly page: number;
  readonly size: number;
  readonly totalItems: number;
  readonly totalPages: number;
}

export interface SaveHrJobRequest {
  readonly title: string;
  readonly position: string;
  readonly level: JobLevel;
  readonly type: JobType;
  readonly preferredBatch: string | null;
  readonly durationWeeks: number | null;
  readonly quantity: number;
  readonly city: string;
  readonly address: string | null;
  readonly workMode: WorkMode;
  readonly salaryMin: number | null;
  readonly salaryMax: number | null;
  readonly salaryRange: string | null;
  readonly deadline: string;
  readonly description: string;
  readonly requirements: string | null;
  readonly benefits: string | null;
  readonly skills?: readonly HrJobSkillInput[];
}

export interface SelectOptionItem<T extends string> {
  readonly value: T;
  readonly label: string;
}

export const JOB_LEVEL_OPTIONS: readonly SelectOptionItem<JobLevel>[] = [
  { value: 'INTERN', label: 'Thực tập sinh (Intern)' },
  { value: 'FRESHER', label: 'Fresher' },
  { value: 'JUNIOR', label: 'Junior' },
  { value: 'MIDDLE', label: 'Middle' },
  { value: 'SENIOR', label: 'Senior' },
] as const;

export const JOB_TYPE_OPTIONS: readonly SelectOptionItem<JobType>[] = [
  { value: 'FULLTIME', label: 'Toàn thời gian' },
  { value: 'PARTTIME', label: 'Bán thời gian' },
  { value: 'INTERNSHIP', label: 'Thực tập (Internship)' },
] as const;

export const WORK_MODE_OPTIONS: readonly SelectOptionItem<WorkMode>[] = [
  { value: 'ONSITE', label: 'Tại văn phòng (Onsite)' },
  { value: 'HYBRID', label: 'Kết hợp (Hybrid)' },
  { value: 'REMOTE', label: 'Từ xa (Remote)' },
] as const;

export const HR_JOB_STATUS_TABS: readonly SelectOptionItem<HrJobStatusFilter>[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'DRAFT', label: 'Nháp' },
  { value: 'PENDING', label: 'Chờ duyệt' },
  { value: 'APPROVED', label: 'Đã duyệt' },
  { value: 'REJECTED', label: 'Bị trả lại' },
  { value: 'CLOSED', label: 'Đã đóng' },
  { value: 'EXPIRED', label: 'Hết hạn' },
] as const;

const JOB_LEVEL_LABELS: Record<JobLevel, string> = {
  INTERN: 'Intern',
  FRESHER: 'Fresher',
  JUNIOR: 'Junior',
  MIDDLE: 'Middle',
  SENIOR: 'Senior',
};

const JOB_TYPE_LABELS: Record<HrJobResponseType, string> = {
  FULLTIME: 'Toàn thời gian',
  PARTTIME: 'Bán thời gian',
  INTERNSHIP: 'Thực tập',
  RECRUITMENT: 'Tuyển dụng',
};

const WORK_MODE_LABELS: Record<WorkMode, string> = {
  ONSITE: 'Onsite',
  HYBRID: 'Hybrid',
  REMOTE: 'Remote',
};

export function getEffectiveJobStatus(
  job: Pick<HrJobSummary, 'status' | 'effectiveStatus' | 'expired' | 'deadline'>,
): HrJobEffectiveStatus {
  if (job.effectiveStatus) {
    return job.effectiveStatus;
  }
  if (job.status === 'APPROVED') {
    if (job.expired) {
      return 'EXPIRED';
    }
    const deadlineMs = Date.parse(job.deadline);
    if (!Number.isNaN(deadlineMs) && deadlineMs <= Date.now()) {
      return 'EXPIRED';
    }
  }
  return job.status;
}

export function formatJobLevelLabel(level: JobLevel | null | undefined): string {
  if (!level) {
    return 'Chưa xác định';
  }
  return JOB_LEVEL_LABELS[level] ?? level;
}

export function formatJobTypeLabel(type: HrJobResponseType | null | undefined): string {
  if (!type) {
    return 'Chưa xác định';
  }
  return JOB_TYPE_LABELS[type] ?? type;
}

export function formatWorkModeLabel(workMode: WorkMode | null | undefined): string {
  if (!workMode) {
    return 'Chưa xác định';
  }
  return WORK_MODE_LABELS[workMode] ?? workMode;
}
