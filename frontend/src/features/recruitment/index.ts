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
export {
  RequestContactModal,
  type RequestContactModalProps,
} from './components/RequestContactModal';
export { OfferCountdown, type OfferCountdownProps } from './components/OfferCountdown';
export { CandidateWorkExperienceSection } from './components/CandidateWorkExperienceSection';
export { TruncatedCellText, type TruncatedCellTextProps } from './components/TruncatedCellText';
export { MyApplicationsPage } from './pages/MyApplicationsPage';
export { CandidateInterviewsPage } from './pages/CandidateInterviewsPage';
export { CandidateOffersPage } from './pages/CandidateOffersPage';
export { CandidateContactLogsPage } from './pages/CandidateContactLogsPage';
export { HrCandidatesPage } from './pages/HrCandidatesPage';
export { HrRecruitmentPage } from './pages/HrRecruitmentPage';
export { HrInterviewCalendarPage } from './pages/HrInterviewCalendarPage';
export { RecruitmentBoardPage } from './pages/RecruitmentBoardPage';
export { StaffApplicationsPage } from './pages/StaffApplicationsPage';
export { StaffContactRequestsPage } from './pages/StaffContactRequestsPage';
export { StaffContactLogsPage } from './pages/StaffContactLogsPage';
export { RecruitmentReportPage } from './pages/RecruitmentReportPage';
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
  CONTACT_REQUEST_STATUS_META,
  acceptMyOffer,
  approveStaffContactRequest,
  confirmOfferOnboard,
  createContactRequest,
  declineMyOffer,
  exportRecruitmentReport,
  formatApplicationDate,
  formatApplicationDateTime,
  formatApplicationTime,
  getContactAccessViaLabel,
  getContactRequestStatusMeta,
  getHrCandidateDetail,
  getHrCompanyInterviews,
  getInterviewResultMeta,
  getInterviewScheduleStatusMeta,
  getInterviewSlotStatusMeta,
  getJobBoard,
  getMyContactAccessLogs,
  getMyEmploymentRecords,
  getMyInterviews,
  getMyOfferDetail,
  getMyOffers,
  getOfferStatusMeta,
  getRecruitmentReport,
  getStaffCompanies,
  getStaffCompanyJobs,
  getStatusMeta,
  isRecruitmentConflictError,
  listStaffContactAccessLogs,
  listStaffContactRequests,
  mapRecruitmentError,
  pickInterviewSlot,
  proposeInterviewSlots,
  recruitmentApi,
  rejectStaffContactRequest,
  rescheduleInterviewRound,
  revealCandidateContact,
  searchHrCandidates,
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
  CandidateContactAccessLogResponse,
  CandidateContactResponse,
  CandidateCvItem,
  CandidateCvListResult,
  CandidateInterviewInvitationResponse,
  CandidateSkillItem,
  CompanySummaryOption,
  ContactAccessVia,
  ContactRequestResponse,
  ContactRequestStatus,
  CreateContactRequestPayload,
  CreateInterviewRoundRequest,
  CreateOfferRequest,
  DeclineOfferRequest,
  EmploymentRecordResponse,
  HrApplicationSummaryResponse,
  HrCandidateSummaryResponse,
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
  ListHrCandidatesParams,
  ListHrJobApplicationsParams,
  ListHrJobsParams,
  ListMyApplicationsParams,
  ListStaffApplicationsParams,
  ListStaffContactAccessLogsParams,
  ListStaffContactRequestsParams,
  OfferResponse,
  OfferStatus,
  PageResponse,
  PickInterviewSlotPayload,
  ProposeInterviewSlotsPayload,
  RecruitmentFunnelStep,
  RecruitmentReportCompanyOption,
  RecruitmentReportCompanyRow,
  RecruitmentReportData,
  RecruitmentReportDayRow,
  RecruitmentReportFilterParams,
  RecruitmentReportJobOption,
  RecruitmentReportJobRow,
  RecruitmentReportTotals,
  RejectContactRequestPayload,
  StaffApplicationSummaryResponse,
  StaffContactAccessLogResponse,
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
