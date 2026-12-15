import { formatRoleList } from '../../shared/i18n/enumLabels';

export { ApplyDialog, type ApplyDialogProps } from './components/ApplyDialog';
export { WithdrawDialog, type WithdrawDialogProps } from './components/WithdrawDialog';
export {
  ApplicationStatusBadge,
  InterviewScheduleStatusBadge,
  InterviewSlotStatusBadge,
  OfferStatusBadge,
  type ApplicationStatusBadgeProps,
  type InterviewScheduleStatusBadgeProps,
  type InterviewSlotStatusBadgeProps,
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
  ProposeSlotsModal,
  type ProposeSlotsCloseOptions,
  type ProposeSlotsModalProps,
} from './components/ProposeSlotsModal';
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
export { CandidateInterviewsPage } from './pages/CandidateInterviewsPage';
export { CandidateOffersPage } from './pages/CandidateOffersPage';
export { HrRecruitmentPage } from './pages/HrRecruitmentPage';
export { HrInterviewCalendarPage } from './pages/HrInterviewCalendarPage';
export { RecruitmentBoardPage } from './pages/RecruitmentBoardPage';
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
  INTERVIEW_SCHEDULE_STATUS_META,
  INTERVIEW_SLOT_STATUS_META,
  OFFER_STATUS_META,
  acceptMyOffer,
  confirmOfferOnboard,
  declineMyOffer,
  formatApplicationDate,
  formatApplicationDateTime,
  formatApplicationTime,
  getHrCompanyInterviews,
  getInterviewResultMeta,
  getInterviewScheduleStatusMeta,
  getInterviewSlotStatusMeta,
  getJobBoard,
  getMyEmploymentRecords,
  getMyInterviews,
  getMyOfferDetail,
  getMyOffers,
  getOfferStatusMeta,
  getStaffCompanies,
  getStaffCompanyJobs,
  getStatusMeta,
  isRecruitmentConflictError,
  mapRecruitmentError,
  pickInterviewSlot,
  proposeInterviewSlots,
  recruitmentApi,
  rescheduleInterviewRound,
  sendOffer,
} from './api/recruitmentApi';
export type {
  ApplicationDetailResponse,
  ApplicationProcessDetailResponse,
  ApplicationStatus,
  ApplicationStatusHistoryResponse,
  ApplicationSummaryResponse,
  ApplyJobRequest,
  BoardCardItem,
  BoardColumn,
  CandidateCvItem,
  CandidateCvListResult,
  CandidateInterviewInvitationResponse,
  CompanySummaryOption,
  CreateInterviewRoundRequest,
  CreateOfferRequest,
  DeclineOfferRequest,
  EmploymentRecordResponse,
  HrApplicationSummaryResponse,
  HrInterviewCalendarItemResponse,
  HrJobSummaryResponse,
  InterviewResult,
  InterviewRoundResponse,
  InterviewScheduleResponse,
  InterviewScheduleStatus,
  InterviewSlotInputPayload,
  InterviewSlotResponse,
  InterviewSlotStatus,
  JobApplyTarget,
  JobBoardData,
  ListHrJobApplicationsParams,
  ListHrJobsParams,
  ListMyApplicationsParams,
  ListStaffApplicationsParams,
  OfferResponse,
  OfferStatus,
  PageResponse,
  PickInterviewSlotPayload,
  ProposeInterviewSlotsPayload,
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
