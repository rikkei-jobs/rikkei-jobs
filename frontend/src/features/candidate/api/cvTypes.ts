/** HS-04 CV builder contracts mirroring the backend records. */
import type { InternshipMentorComment, InternshipTask, WeeklyAcceptedTask } from '../../internship';

export type CvSectionName =
  'SUMMARY' | 'SKILLS' | 'EDUCATION' | 'PROJECTS' | 'CERTIFICATES' | 'INTERNSHIP';

export interface CvSectionSelection {
  readonly section: CvSectionName;
  readonly itemIds: readonly number[];
  readonly sortOrder: number;
  readonly included: boolean;
}

export interface CvSectionState extends CvSectionSelection {
  readonly label: string;
}

export interface Cv {
  readonly id: number;
  readonly name: string;
  readonly targetPosition: string | null;
  readonly template: string;
  readonly publicToken: string;
  readonly publicPath: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly sections: readonly CvSectionState[];
}

export interface CreateCvPayload {
  readonly name: string;
  readonly targetPosition: string | null;
}

export type UpdateCvPayload = CreateCvPayload;

export interface UpdateCvSectionsPayload {
  readonly sections: readonly CvSectionSelection[];
}

export interface CvContentItem {
  readonly id: number | null;
  readonly title: string | null;
  readonly subtitle: string | null;
  readonly period: string | null;
  readonly description: string | null;
  readonly techStack: string | null;
  readonly level: string | null;
  readonly score: number | null;
  readonly verified: boolean;
  readonly details: readonly string[];
}

export interface CvContentSection {
  readonly type: CvSectionName;
  readonly label: string;
  readonly items: readonly CvContentItem[];
}

export interface CvContent {
  readonly cvId: number;
  readonly name: string;
  readonly targetPosition: string | null;
  readonly template: string;
  readonly publicPath: string;
  readonly fullName: string | null;
  readonly email: string | null;
  readonly phone: string | null;
  readonly address: string | null;
  readonly headline: string | null;
  readonly summary: string | null;
  readonly sections: readonly CvContentSection[];
}

export interface PublicVerifiedSkill {
  readonly code: string;
  readonly name: string;
  readonly score: number;
  readonly level: string;
}

export interface PublicInternship {
  readonly id?: number;
  readonly batchId?: string;
  readonly batchName: string;
  readonly topicName: string | null;
  readonly groupName: string | null;
  readonly period: string | null;
  readonly mentorDisplay?: string | null;
  readonly finalScore?: number | null;
  readonly averageAcceptedScore?: number | null;
  readonly acceptedTaskCount?: number;
  readonly inProgress?: boolean;
  readonly weeklyAcceptedTasks?: readonly WeeklyAcceptedTask[];
  readonly tasks?: readonly InternshipTask[];
  readonly mentorComments?: readonly InternshipMentorComment[];
}

export interface PublicProfile {
  readonly publicVisible: boolean;
  readonly fullName: string | null;
  readonly headline: string | null;
  readonly summary: string | null;
  readonly verifiedSkills: readonly PublicVerifiedSkill[];
  readonly internships: readonly PublicInternship[];
}

/** AI-02 draft contracts mirroring the backend records. */

export type AiDraftSectionName = 'SUMMARY' | 'PROJECT';

export type AiDraftStatusName = 'DRAFT' | 'ACCEPTED' | 'DISCARDED';

export interface AiDraftWarning {
  readonly kind: 'UNSUPPORTED_CLAIM' | 'NUMERIC_CLAIM' | string;
  readonly value: string;
}

export interface AiDraft {
  readonly id: number;
  readonly cvId: number;
  readonly section: AiDraftSectionName;
  readonly projectId: number | null;
  readonly targetJobId: number | null;
  readonly output: string;
  readonly warnings: readonly AiDraftWarning[];
  readonly status: AiDraftStatusName;
  readonly createdAt: string;
  readonly currentText: string | null;
}

export interface AiDraftHistory {
  readonly items: readonly AiDraft[];
  readonly page: number;
  readonly size: number;
  readonly totalItems: number;
  readonly totalPages: number;
}

export interface CreateAiDraftPayload {
  readonly section: AiDraftSectionName;
  readonly projectId?: number | null;
  readonly jobId?: number | null;
}
