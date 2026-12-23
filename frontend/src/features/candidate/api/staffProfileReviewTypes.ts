import type { SkillProfileItem } from './skillProfile';

export type StaffProfileEditField = 'HEADLINE' | 'SUMMARY' | 'SELF_SKILL';

export interface StaffQueueItem {
  readonly userId: number;
  readonly fullName: string | null;
  readonly classCode: string | null;
  readonly courseName: string | null;
  readonly submittedAt: string | null;
  readonly rejectedTimes: number;
}

export interface StaffProfilePage {
  readonly items: readonly StaffQueueItem[];
  readonly page: number;
  readonly size: number;
  readonly totalItems: number;
  readonly totalPages: number;
}

export interface StaffEducation {
  readonly id: number;
  readonly school: string;
  readonly major: string | null;
  readonly fromDate: string | null;
  readonly toDate: string | null;
  readonly gpa: number | null;
  readonly note: string | null;
}

export interface StaffCertificate {
  readonly id: number;
  readonly name: string;
  readonly issuer: string | null;
  readonly issuedAt: string | null;
  readonly expiresAt: string | null;
  readonly fileUrl: string | null;
  readonly fileType: string | null;
}

export interface StaffProfileEdit {
  readonly id: number;
  readonly field: StaffProfileEditField;
  readonly oldValue: string | null;
  readonly newValue: string | null;
  readonly reason: string;
  readonly staffId: number;
  readonly staffName?: string | null;
  readonly createdAt: string;
}

/** Recruiter-identical preview (HS-06). Contact fields are absent by contract. */
export interface StaffProfilePreview {
  readonly userId: number;
  readonly fullName: string | null;
  readonly dob: string | null;
  readonly gender: string | null;
  readonly headline: string | null;
  readonly summary: string | null;
  readonly program: string | null;
  readonly classCode: string | null;
  readonly courseName: string | null;
  readonly avatarUrl: string | null;
  readonly visibility: string;
  readonly visibleToRecruiters: boolean;
  readonly submittedAt: string | null;
  readonly rejectedTimes: number;
  readonly skills: readonly SkillProfileItem[];
  readonly educations: readonly StaffEducation[];
  readonly certificates: readonly StaffCertificate[];
  readonly edits: readonly StaffProfileEdit[];
}

export interface StaffSelfDeclaredPayload {
  readonly field: StaffProfileEditField;
  readonly value: string;
  readonly reason: string;
  readonly skillId?: number;
}
