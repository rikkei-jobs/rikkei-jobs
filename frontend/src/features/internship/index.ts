import { formatRoleList } from '../../shared/i18n/enumLabels';

/**
 * Module 3: Internship (Thực tập IOC & Quản lý dự án PM)
 * Ghép ứng viên vào đợt thực tập IOC, theo dõi hạng mục nghiệm thu và kết quả.
 */
export interface InternshipBatchSummary {
  batchId: string;
  batchName: string;
  memberCount: number;
}

export const internshipModuleConfig = {
  id: 'internship',
  code: 'MOD-03',
  name: 'Thực tập IOC (Internship)',
  description:
    'Kết nối nhu cầu thực tập theo vị trí, ghép sinh viên vào đợt thực tập IOC và ghi nhận hạng mục nghiệm thu dự án.',
  roleTarget: formatRoleList(['CANDIDATE', 'HR', 'MENTOR', 'STAFF']),
  badge: 'Module 3',
};

export type {
  InternshipTask,
  WeeklyAcceptedTask,
  InternshipMentorComment,
  CandidateInternship,
  InternshipDetail,
  CandidateInternshipsData,
} from './types';

export {
  fetchMyInternships,
  fetchCandidateInternships,
  fetchCandidateInternshipDetail,
} from './api/candidateInternships';

export {
  CandidateInternships,
  type CandidateInternshipsProps,
} from './components/CandidateInternships';
export { InternshipCard, type InternshipCardProps } from './components/InternshipCard';
export {
  InternshipDetailPanel,
  InternshipDetailContent,
  type InternshipDetailPanelProps,
  type InternshipDetailContentProps,
  type InternshipDetailContentData,
} from './components/InternshipDetailPanel';
export { WeeklyTasksChart, type WeeklyTasksChartProps } from './components/WeeklyTasksChart';
export { CandidateInternshipsPage } from './pages/CandidateInternshipsPage';
export { CompanyInternsPage } from './pages/CompanyInternsPage';
export { CompanyInternDetailPage } from './pages/CompanyInternDetailPage';
export { StaffInternshipPlacementsPage } from './pages/StaffInternshipPlacementsPage';
export {
  fetchInternshipDemands,
  createInternshipPlacement,
  cancelInternshipPlacement,
  fetchCompanyInterns,
  fetchCompanyInternDetail,
  type ActivePlacementSummary,
  type InternshipDemand,
  type InternshipPlacement,
  type CompanyIntern,
  type CompanyInternBatchDetail,
  type CompanyInternDetail,
  type CreateInternshipPlacementRequest,
} from './api/internshipPlacementApi';
