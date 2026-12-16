export type ProfileVisibility = 'PRIVATE' | 'PENDING' | 'PUBLIC' | 'REJECTED';
export type ProfileReviewAction = 'SUBMIT' | 'APPROVE' | 'REJECT' | 'WITHDRAW';

export interface ProfileReviewPage {
  readonly items: readonly ProfileReviewEntry[];
  readonly page: number;
  readonly size: number;
  readonly totalItems: number;
  readonly totalPages: number;
}

export interface ProfileVisibilityState {
  readonly visibility: ProfileVisibility;
  readonly publicProfile: boolean;
  readonly visibleToRecruiters: boolean;
  readonly lastRejectionReason: string | null;
  readonly consentAt: string | null;
  readonly consentWithdrawnAt: string | null;
}

export interface ProfileReviewEntry {
  readonly id: number;
  readonly action: ProfileReviewAction;
  readonly reason: string | null;
  readonly actorId: number;
  readonly createdAt: string;
}
