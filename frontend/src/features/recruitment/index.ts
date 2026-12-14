import { formatRoleList } from '../../shared/i18n/enumLabels';

export { ApplyDialog, type ApplyDialogProps } from './components/ApplyDialog';
export { WithdrawDialog, type WithdrawDialogProps } from './components/WithdrawDialog';
export {
  ApplicationStatusBadge,
  OfferStatusBadge,
  type ApplicationStatusBadgeProps,
  type OfferStatusBadgeProps,
} from './components/ApplicationStatusBadge';
export {
  ApplicationTimeline,
  type ApplicationTimelineProps,
} from './components/ApplicationTimeline';
export {
  InterviewRoundsSection,
  type InterviewRoundsSectionProps,
} from './components/InterviewRoundsSection';
export {
  AddInterviewRoundModal,
  type AddInterviewRoundModalProps,
} from './components/AddInterviewRoundModal';
export { UpdateRoundModal, type UpdateRoundModalProps } from './components/UpdateRoundModal';
export {
  StatusTransitionModal,
  type StatusTransitionModalProps,
} from './components/StatusTransitionModal';
export { HrOfferSection, type HrOfferSectionProps } from './components/HrOfferSection';
export { SendOfferModal, type SendOfferModalProps } from './components/SendOfferModal';
export { DeclineOfferModal, type DeclineOfferModalProps } from './components/DeclineOfferModal';
export { OfferCountdown, type OfferCountdownProps } from './components/OfferCountdown';
export { CandidateWorkExperienceSection } from './components/CandidateWorkExperienceSection';
export { TruncatedCellText, type TruncatedCellTextProps } from './components/TruncatedCellText';
export { MyApplicationsPage } from './pages/MyApplicationsPage';
export { CandidateOffersPage } from './pages/CandidateOffersPage';
export { HrRecruitmentPage } from './pages/HrRecruitmentPage';
export { StaffApplicationsPage } from './pages/StaffApplicationsPage';
export {
  ApplicationDetailPage,
  type ApplicationDetailPageProps,
} from './pages/ApplicationDetailPage';
export {
  APPLICATION_STATUS_META,
  APPLICATION_STATUS_ORDER,
  INTERVIEW_RESULT_META,
  INTERVIEW_RESULT_ORDER,
  OFFER_STATUS_META,
  acceptMyOffer,
  confirmOfferOnboard,
  declineMyOffer,
  formatApplicationDate,
  formatApplicationDateTime,
  getInterviewResultMeta,
  getMyEmploymentRecords,
  getMyOfferDetail,
  getMyOffers,
  getOfferStatusMeta,
  getStatusMeta,
  isRecruitmentConflictError,
  mapRecruitmentError,
  recruitmentApi,
  sendOffer,
} from './api/recruitmentApi';
export type {
  ApplicationDetailResponse,
  ApplicationProcessDetailResponse,
  ApplicationStatus,
  ApplicationStatusHistoryResponse,
  ApplicationSummaryResponse,
  ApplyJobRequest,
  CandidateCvItem,
  CandidateCvListResult,
  CreateInterviewRoundRequest,
  CreateOfferRequest,
  DeclineOfferRequest,
  EmploymentRecordResponse,
  HrApplicationSummaryResponse,
  HrJobSummaryResponse,
  InterviewResult,
  InterviewRoundResponse,
  JobApplyTarget,
  ListHrJobApplicationsParams,
  ListHrJobsParams,
  ListMyApplicationsParams,
  ListStaffApplicationsParams,
  OfferResponse,
  OfferStatus,
  PageResponse,
  StaffApplicationSummaryResponse,
  TransitionApplicationRequest,
  UpdateInterviewRoundRequest,
  WithdrawApplicationRequest,
} from './types';

/**
 * Module 6: Recruitment (Ứng tuyển & Tuyển dụng)
 * Quy trình nộp hồ sơ, theo dõi trạng thái xử lý và quản lý hồ sơ ứng tuyển.
 */
export interface ApplicationSummary {
  applicationId: string;
  candidateName: string;
  jobTitle: string;
  status: 'SUBMITTED' | 'SCREENING' | 'INTERVIEW_SCHEDULED' | 'OFFERED' | 'REJECTED';
}

export const recruitmentModuleConfig = {
  id: 'recruitment',
  code: 'MOD-06',
  name: 'Ứng tuyển & Tuyển dụng (Recruitment)',
  description:
    'Nộp hồ sơ ứng tuyển bằng CV chuẩn, theo dõi trạng thái xử lý và quản lý hồ sơ đã nộp.',
  roleTarget: formatRoleList(['CANDIDATE', 'HR', 'STAFF']),
  badge: 'Module 6',
};
