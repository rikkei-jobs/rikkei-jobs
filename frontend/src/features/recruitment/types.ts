export type ApplicationStatus =
  'SUBMITTED' | 'SCREENING' | 'INTERVIEW' | 'OFFER' | 'HIRED' | 'REJECTED' | 'WITHDRAWN';

export type OfferStatus = 'SENT' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';

export type InterviewSlotStatus = 'OPEN' | 'PICKED' | 'CANCELLED';

export type InterviewScheduleStatus = 'SCHEDULED' | 'DONE' | 'CANCELLED';

export interface InterviewSlotResponse {
  readonly id: number;
  readonly roundId: number;
  readonly startAt: string;
  readonly endAt: string;
  readonly status: InterviewSlotStatus;
}

export interface InterviewScheduleResponse {
  readonly id: number;
  readonly roundId: number;
  readonly slotId: number;
  readonly meetUrl: string;
  readonly startAt: string;
  readonly endAt: string;
  readonly reminded24hAt: string | null;
  readonly reminded1hAt: string | null;
  readonly status: InterviewScheduleStatus;
  readonly createdAt: string;
}

export interface ApplicationSummaryResponse {
  readonly id: number;
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyName: string;
  readonly status: ApplicationStatus;
  readonly canWithdraw: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ApplicationStatusHistoryResponse {
  readonly id: number;
  readonly fromStatus: ApplicationStatus | null;
  readonly toStatus: ApplicationStatus;
  readonly actorId: number;
  readonly note: string | null;
  readonly createdAt: string;
}

export interface ApplicationDetailResponse {
  readonly id: number;
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyName: string;
  readonly cvId: number;
  readonly cvSnapshotUrl: string;
  readonly coverLetter: string | null;
  readonly status: ApplicationStatus;
  readonly canWithdraw: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly histories: readonly ApplicationStatusHistoryResponse[];
}

export interface PageResponse<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly size: number;
  readonly totalItems: number;
  readonly totalPages: number;
}

export interface ApplyJobRequest {
  readonly cvId: number;
  readonly coverLetter?: string | null;
}

export interface WithdrawApplicationRequest {
  readonly reason: string;
}

export interface CandidateCvItem {
  readonly id: number;
  readonly title: string;
  readonly fileName?: string | null;
  readonly updatedAt?: string | null;
  readonly isDefault?: boolean;
}

export type CandidateCvListResult =
  | {
      readonly availability: 'ready';
      readonly items: readonly CandidateCvItem[];
    }
  | {
      readonly availability: 'unavailable';
      readonly items: readonly [];
      readonly reason: string;
    };

export interface JobApplyTarget {
  readonly jobId: number;
  readonly title: string;
  readonly companyName: string;
}

export interface ListMyApplicationsParams {
  readonly status?: ApplicationStatus | '';
  readonly page?: number;
  readonly size?: number;
}

export interface RecruitmentReportTotals {
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly applyToInterviewRate: number;
  readonly interviewToOfferRate: number;
  readonly offerToHiredRate: number;
  readonly overallConversionRate: number;
}

export interface RecruitmentFunnelStep {
  readonly step: string;
  readonly label: string;
  readonly count: number;
  readonly rate: number;
}

export interface RecruitmentReportJobRow {
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyId: number | null;
  readonly companyName: string;
  readonly status: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly conversionRate: number;
}

export interface RecruitmentReportCompanyRow {
  readonly companyId: number;
  readonly companyName: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly conversionRate: number;
}

export interface RecruitmentReportDayRow {
  readonly day: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
}

export interface RecruitmentReportJobOption {
  readonly id: number;
  readonly title: string;
  readonly companyId: number | null;
  readonly companyName: string;
}

export interface RecruitmentReportCompanyOption {
  readonly id: number;
  readonly name: string;
}

export interface RecruitmentReportData {
  readonly from: string;
  readonly to: string;
  readonly totals: RecruitmentReportTotals;
  readonly funnel: readonly RecruitmentFunnelStep[];
  readonly byJob: readonly RecruitmentReportJobRow[];
  readonly byCompany: readonly RecruitmentReportCompanyRow[];
  readonly byDay: readonly RecruitmentReportDayRow[];
  readonly availableJobs: readonly RecruitmentReportJobOption[];
  readonly availableCompanies: readonly RecruitmentReportCompanyOption[];
  readonly availableCourses: readonly string[];
}

export interface RecruitmentReportFilterParams {
  readonly from?: string;
  readonly to?: string;
  readonly companyId?: number;
  readonly jobId?: number;
  readonly courseName?: string;
}

export type InterviewResult = 'PENDING' | 'PASS' | 'FAIL';

export interface InterviewRoundResponse {
  readonly id: number;
  readonly applicationId: number;
  readonly roundNo: number;
  readonly name: string;
  readonly interviewerEmail: string;
  readonly scheduledAt: string | null;
  readonly result: InterviewResult;
  readonly score: number | null;
  readonly note: string | null;
  readonly slots?: readonly InterviewSlotResponse[];
  readonly activeSchedule?: InterviewScheduleResponse | null;
  readonly schedules?: readonly InterviewScheduleResponse[];
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CandidateInterviewInvitationResponse {
  readonly roundId: number;
  readonly applicationId: number;
  readonly roundNo: number;
  readonly roundName: string;
  readonly roundNote: string | null;
  readonly interviewerEmail: string;
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyId: number | null;
  readonly companyName: string;
  readonly applicationStatus: ApplicationStatus;
  readonly slots: readonly InterviewSlotResponse[];
  readonly activeSchedule: InterviewScheduleResponse | null;
  readonly scheduleHistory: readonly InterviewScheduleResponse[];
}

export interface HrInterviewCalendarItemResponse {
  readonly scheduleId: number;
  readonly roundId: number;
  readonly applicationId: number;
  readonly roundNo: number;
  readonly roundName: string;
  readonly interviewerEmail: string;
  readonly candidateUserId: number;
  readonly candidateName: string;
  readonly candidateEmail: string;
  readonly jobId: number;
  readonly jobTitle: string;
  readonly startAt: string;
  readonly endAt: string;
  readonly meetUrl: string;
  readonly status: InterviewScheduleStatus;
  readonly reminded24hAt: string | null;
  readonly reminded1hAt: string | null;
}

export interface OfferResponse {
  readonly id: number;
  readonly applicationId: number;
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyId: number | null;
  readonly companyName: string;
  readonly candidateUserId: number;
  readonly candidateName: string;
  readonly candidateEmail: string;
  readonly position: string;
  readonly salary: string;
  readonly startDate: string;
  readonly workLocation: string;
  readonly note: string | null;
  readonly responseDeadline: string;
  readonly status: OfferStatus;
  readonly respondedAt: string | null;
  readonly declineReason: string | null;
  readonly confirmedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateOfferRequest {
  readonly position: string;
  readonly salary: string;
  readonly startDate: string;
  readonly workLocation: string;
  readonly note?: string | null;
  readonly responseDeadline: string;
}

export interface DeclineOfferRequest {
  readonly reason: string;
}

export interface EmploymentRecordResponse {
  readonly id: number;
  readonly userId: number;
  readonly companyId: number;
  readonly companyName: string;
  readonly jobId: number;
  readonly applicationId: number | null;
  readonly position: string;
  readonly startDate: string;
  readonly confirmedAt: string | null;
  readonly createdAt: string;
}

export interface CreateInterviewRoundRequest {
  readonly name: string;
  readonly interviewerEmail: string;
  readonly scheduledAt?: string | null;
}

export interface UpdateInterviewRoundRequest {
  readonly result: InterviewResult;
  readonly score?: number | null;
  readonly note?: string | null;
  readonly version: number;
}

export interface TransitionApplicationRequest {
  readonly toStatus: ApplicationStatus;
  readonly note: string;
}

export interface ApplicationProcessDetailResponse {
  readonly id: number;
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyId: number | null;
  readonly companyName: string;
  readonly candidateUserId: number;
  readonly candidateName: string;
  readonly candidateEmail: string;
  readonly cvId: number;
  readonly cvSnapshotUrl: string;
  readonly coverLetter: string | null;
  readonly status: ApplicationStatus;
  readonly matchScore: number;
  readonly canWithdraw: boolean;
  readonly canSendOffer: boolean;
  readonly allowedTransitions: readonly ApplicationStatus[];
  readonly rounds: readonly InterviewRoundResponse[];
  readonly histories: readonly ApplicationStatusHistoryResponse[];
  readonly offer?: OfferResponse | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface HrJobSummaryResponse {
  readonly id: number;
  readonly title: string;
  readonly companyId: number | null;
  readonly companyName: string;
  readonly status: string;
  readonly expired: boolean;
  readonly deadline: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface HrApplicationSummaryResponse {
  readonly id: number;
  readonly candidateUserId: number;
  readonly cvSnapshotUrl: string;
  readonly coverLetter: string | null;
  readonly status: ApplicationStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface StaffApplicationSummaryResponse {
  readonly id: number;
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyId: number | null;
  readonly companyName: string;
  readonly candidateUserId: number;
  readonly candidateName: string;
  readonly candidateEmail: string;
  readonly status: ApplicationStatus;
  readonly roundCount: number;
  readonly matchScore: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ListHrJobsParams {
  readonly page?: number;
  readonly size?: number;
}

export interface RecruitmentReportTotals {
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly applyToInterviewRate: number;
  readonly interviewToOfferRate: number;
  readonly offerToHiredRate: number;
  readonly overallConversionRate: number;
}

export interface RecruitmentFunnelStep {
  readonly step: string;
  readonly label: string;
  readonly count: number;
  readonly rate: number;
}

export interface RecruitmentReportJobRow {
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyId: number | null;
  readonly companyName: string;
  readonly status: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly conversionRate: number;
}

export interface RecruitmentReportCompanyRow {
  readonly companyId: number;
  readonly companyName: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly conversionRate: number;
}

export interface RecruitmentReportDayRow {
  readonly day: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
}

export interface RecruitmentReportJobOption {
  readonly id: number;
  readonly title: string;
  readonly companyId: number | null;
  readonly companyName: string;
}

export interface RecruitmentReportCompanyOption {
  readonly id: number;
  readonly name: string;
}

export interface RecruitmentReportData {
  readonly from: string;
  readonly to: string;
  readonly totals: RecruitmentReportTotals;
  readonly funnel: readonly RecruitmentFunnelStep[];
  readonly byJob: readonly RecruitmentReportJobRow[];
  readonly byCompany: readonly RecruitmentReportCompanyRow[];
  readonly byDay: readonly RecruitmentReportDayRow[];
  readonly availableJobs: readonly RecruitmentReportJobOption[];
  readonly availableCompanies: readonly RecruitmentReportCompanyOption[];
  readonly availableCourses: readonly string[];
}

export interface RecruitmentReportFilterParams {
  readonly from?: string;
  readonly to?: string;
  readonly companyId?: number;
  readonly jobId?: number;
  readonly courseName?: string;
}

export interface ListHrJobApplicationsParams {
  readonly status?: ApplicationStatus | '';
  readonly page?: number;
  readonly size?: number;
}

export interface RecruitmentReportTotals {
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly applyToInterviewRate: number;
  readonly interviewToOfferRate: number;
  readonly offerToHiredRate: number;
  readonly overallConversionRate: number;
}

export interface RecruitmentFunnelStep {
  readonly step: string;
  readonly label: string;
  readonly count: number;
  readonly rate: number;
}

export interface RecruitmentReportJobRow {
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyId: number | null;
  readonly companyName: string;
  readonly status: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly conversionRate: number;
}

export interface RecruitmentReportCompanyRow {
  readonly companyId: number;
  readonly companyName: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly conversionRate: number;
}

export interface RecruitmentReportDayRow {
  readonly day: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
}

export interface RecruitmentReportJobOption {
  readonly id: number;
  readonly title: string;
  readonly companyId: number | null;
  readonly companyName: string;
}

export interface RecruitmentReportCompanyOption {
  readonly id: number;
  readonly name: string;
}

export interface RecruitmentReportData {
  readonly from: string;
  readonly to: string;
  readonly totals: RecruitmentReportTotals;
  readonly funnel: readonly RecruitmentFunnelStep[];
  readonly byJob: readonly RecruitmentReportJobRow[];
  readonly byCompany: readonly RecruitmentReportCompanyRow[];
  readonly byDay: readonly RecruitmentReportDayRow[];
  readonly availableJobs: readonly RecruitmentReportJobOption[];
  readonly availableCompanies: readonly RecruitmentReportCompanyOption[];
  readonly availableCourses: readonly string[];
}

export interface RecruitmentReportFilterParams {
  readonly from?: string;
  readonly to?: string;
  readonly companyId?: number;
  readonly jobId?: number;
  readonly courseName?: string;
}

export interface ListStaffApplicationsParams {
  readonly companyId?: number;
  readonly jobId?: number;
  readonly status?: ApplicationStatus | '';
  readonly page?: number;
  readonly size?: number;
}

export interface RecruitmentReportTotals {
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly applyToInterviewRate: number;
  readonly interviewToOfferRate: number;
  readonly offerToHiredRate: number;
  readonly overallConversionRate: number;
}

export interface RecruitmentFunnelStep {
  readonly step: string;
  readonly label: string;
  readonly count: number;
  readonly rate: number;
}

export interface RecruitmentReportJobRow {
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyId: number | null;
  readonly companyName: string;
  readonly status: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly conversionRate: number;
}

export interface RecruitmentReportCompanyRow {
  readonly companyId: number;
  readonly companyName: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly conversionRate: number;
}

export interface RecruitmentReportDayRow {
  readonly day: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
}

export interface RecruitmentReportJobOption {
  readonly id: number;
  readonly title: string;
  readonly companyId: number | null;
  readonly companyName: string;
}

export interface RecruitmentReportCompanyOption {
  readonly id: number;
  readonly name: string;
}

export interface RecruitmentReportData {
  readonly from: string;
  readonly to: string;
  readonly totals: RecruitmentReportTotals;
  readonly funnel: readonly RecruitmentFunnelStep[];
  readonly byJob: readonly RecruitmentReportJobRow[];
  readonly byCompany: readonly RecruitmentReportCompanyRow[];
  readonly byDay: readonly RecruitmentReportDayRow[];
  readonly availableJobs: readonly RecruitmentReportJobOption[];
  readonly availableCompanies: readonly RecruitmentReportCompanyOption[];
  readonly availableCourses: readonly string[];
}

export interface RecruitmentReportFilterParams {
  readonly from?: string;
  readonly to?: string;
  readonly companyId?: number;
  readonly jobId?: number;
  readonly courseName?: string;
}

export interface InterviewSlotInputPayload {
  readonly startAt: string;
  readonly endAt: string;
}

export interface ProposeInterviewSlotsPayload {
  readonly slots: readonly InterviewSlotInputPayload[];
}

export interface PickInterviewSlotPayload {
  readonly slotId: number;
}

export interface BoardCardItem {
  readonly applicationId: number;
  readonly candidateUserId: number;
  readonly candidateName: string;
  readonly candidateEmail: string;
  readonly matchScore: number;
  readonly appliedAt: string;
  readonly nextInterviewAt: string | null;
}

export interface BoardColumn {
  readonly status: ApplicationStatus;
  readonly count: number;
  readonly items: readonly BoardCardItem[];
}

export interface JobBoardData {
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyId: number;
  readonly companyName: string;
  readonly readOnly: boolean;
  readonly columns: readonly BoardColumn[];
}

export interface CompanySummaryOption {
  readonly id: number;
  readonly name: string;
  readonly taxCode: string;
  readonly status: string;
}

export type ContactRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type ContactAccessVia = 'APPLICATION' | 'APPROVED_REQUEST';

export interface CreateContactRequestPayload {
  readonly jobId: number;
  readonly reason: string;
}

export interface RejectContactRequestPayload {
  readonly reason: string;
}

export interface ContactRequestResponse {
  readonly id: number;
  readonly companyId: number;
  readonly companyName: string;
  readonly userId: number;
  readonly candidateName: string;
  readonly jobId: number;
  readonly jobTitle: string;
  readonly requestedBy: number;
  readonly requestedByName: string;
  readonly reason: string;
  readonly status: ContactRequestStatus;
  readonly rejectReason: string | null;
  readonly reviewedBy: number | null;
  readonly reviewedByName: string | null;
  readonly reviewedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CandidateSkillItem {
  readonly skillCode: string;
  readonly score: number | null;
}

export interface HrCandidateSummaryResponse {
  readonly userId: number;
  readonly fullName: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly headline: string | null;
  readonly summary: string | null;
  readonly program: string | null;
  readonly classCode: string | null;
  readonly courseName: string | null;
  readonly avatarUrl: string | null;
  readonly visibleToRecruiters: boolean;
  readonly canSeeContact: boolean;
  readonly accessVia: ContactAccessVia | null;
  readonly latestContactRequest: ContactRequestResponse | null;
  readonly verifiedSkills: readonly CandidateSkillItem[];
}

export interface CandidateContactResponse {
  readonly userId: number;
  readonly fullName: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly via: ContactAccessVia;
  readonly accessedAt: string;
}

export interface StaffContactAccessLogResponse {
  readonly id: number;
  readonly companyId: number;
  readonly companyName: string;
  readonly hrId: number;
  readonly hrName: string;
  readonly userId: number;
  readonly candidateName: string;
  readonly via: ContactAccessVia;
  readonly createdAt: string;
}

export interface CandidateContactAccessLogResponse {
  readonly id: number;
  readonly companyId: number;
  readonly companyName: string;
  readonly companyCity: string | null;
  readonly via: ContactAccessVia;
  readonly createdAt: string;
}

export interface ListHrCandidatesParams {
  readonly q?: string;
  readonly page?: number;
  readonly size?: number;
}

export interface RecruitmentReportTotals {
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly applyToInterviewRate: number;
  readonly interviewToOfferRate: number;
  readonly offerToHiredRate: number;
  readonly overallConversionRate: number;
}

export interface RecruitmentFunnelStep {
  readonly step: string;
  readonly label: string;
  readonly count: number;
  readonly rate: number;
}

export interface RecruitmentReportJobRow {
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyId: number | null;
  readonly companyName: string;
  readonly status: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly conversionRate: number;
}

export interface RecruitmentReportCompanyRow {
  readonly companyId: number;
  readonly companyName: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly conversionRate: number;
}

export interface RecruitmentReportDayRow {
  readonly day: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
}

export interface RecruitmentReportJobOption {
  readonly id: number;
  readonly title: string;
  readonly companyId: number | null;
  readonly companyName: string;
}

export interface RecruitmentReportCompanyOption {
  readonly id: number;
  readonly name: string;
}

export interface RecruitmentReportData {
  readonly from: string;
  readonly to: string;
  readonly totals: RecruitmentReportTotals;
  readonly funnel: readonly RecruitmentFunnelStep[];
  readonly byJob: readonly RecruitmentReportJobRow[];
  readonly byCompany: readonly RecruitmentReportCompanyRow[];
  readonly byDay: readonly RecruitmentReportDayRow[];
  readonly availableJobs: readonly RecruitmentReportJobOption[];
  readonly availableCompanies: readonly RecruitmentReportCompanyOption[];
  readonly availableCourses: readonly string[];
}

export interface RecruitmentReportFilterParams {
  readonly from?: string;
  readonly to?: string;
  readonly companyId?: number;
  readonly jobId?: number;
  readonly courseName?: string;
}

export interface ListStaffContactRequestsParams {
  readonly status?: ContactRequestStatus | '';
  readonly page?: number;
  readonly size?: number;
}

export interface RecruitmentReportTotals {
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly applyToInterviewRate: number;
  readonly interviewToOfferRate: number;
  readonly offerToHiredRate: number;
  readonly overallConversionRate: number;
}

export interface RecruitmentFunnelStep {
  readonly step: string;
  readonly label: string;
  readonly count: number;
  readonly rate: number;
}

export interface RecruitmentReportJobRow {
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyId: number | null;
  readonly companyName: string;
  readonly status: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly conversionRate: number;
}

export interface RecruitmentReportCompanyRow {
  readonly companyId: number;
  readonly companyName: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly conversionRate: number;
}

export interface RecruitmentReportDayRow {
  readonly day: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
}

export interface RecruitmentReportJobOption {
  readonly id: number;
  readonly title: string;
  readonly companyId: number | null;
  readonly companyName: string;
}

export interface RecruitmentReportCompanyOption {
  readonly id: number;
  readonly name: string;
}

export interface RecruitmentReportData {
  readonly from: string;
  readonly to: string;
  readonly totals: RecruitmentReportTotals;
  readonly funnel: readonly RecruitmentFunnelStep[];
  readonly byJob: readonly RecruitmentReportJobRow[];
  readonly byCompany: readonly RecruitmentReportCompanyRow[];
  readonly byDay: readonly RecruitmentReportDayRow[];
  readonly availableJobs: readonly RecruitmentReportJobOption[];
  readonly availableCompanies: readonly RecruitmentReportCompanyOption[];
  readonly availableCourses: readonly string[];
}

export interface RecruitmentReportFilterParams {
  readonly from?: string;
  readonly to?: string;
  readonly companyId?: number;
  readonly jobId?: number;
  readonly courseName?: string;
}

export interface ListStaffContactAccessLogsParams {
  readonly companyId?: number;
  readonly userId?: number;
  readonly from?: string;
  readonly to?: string;
  readonly page?: number;
  readonly size?: number;
}

export interface RecruitmentReportTotals {
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly applyToInterviewRate: number;
  readonly interviewToOfferRate: number;
  readonly offerToHiredRate: number;
  readonly overallConversionRate: number;
}

export interface RecruitmentFunnelStep {
  readonly step: string;
  readonly label: string;
  readonly count: number;
  readonly rate: number;
}

export interface RecruitmentReportJobRow {
  readonly jobId: number;
  readonly jobTitle: string;
  readonly companyId: number | null;
  readonly companyName: string;
  readonly status: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly conversionRate: number;
}

export interface RecruitmentReportCompanyRow {
  readonly companyId: number;
  readonly companyName: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
  readonly viewToApplyRate: number;
  readonly conversionRate: number;
}

export interface RecruitmentReportDayRow {
  readonly day: string;
  readonly views: number;
  readonly applied: number;
  readonly interview: number;
  readonly offer: number;
  readonly hired: number;
}

export interface RecruitmentReportJobOption {
  readonly id: number;
  readonly title: string;
  readonly companyId: number | null;
  readonly companyName: string;
}

export interface RecruitmentReportCompanyOption {
  readonly id: number;
  readonly name: string;
}

export interface RecruitmentReportData {
  readonly from: string;
  readonly to: string;
  readonly totals: RecruitmentReportTotals;
  readonly funnel: readonly RecruitmentFunnelStep[];
  readonly byJob: readonly RecruitmentReportJobRow[];
  readonly byCompany: readonly RecruitmentReportCompanyRow[];
  readonly byDay: readonly RecruitmentReportDayRow[];
  readonly availableJobs: readonly RecruitmentReportJobOption[];
  readonly availableCompanies: readonly RecruitmentReportCompanyOption[];
  readonly availableCourses: readonly string[];
}

export interface RecruitmentReportFilterParams {
  readonly from?: string;
  readonly to?: string;
  readonly companyId?: number;
  readonly jobId?: number;
  readonly courseName?: string;
}
