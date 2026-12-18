import { getRoleLabel } from '../../shared/i18n/enumLabels';

/**
 * Module 2: Company (Doanh nghiệp & Tuyển dụng)
 * Quản lý thông tin doanh nghiệp, tài khoản HR, và đăng tin tuyển dụng (JD).
 */
export interface JobPostingSummary {
  id: string;
  title: string;
  companyName: string;
  status: 'DRAFT' | 'PENDING' | 'PUBLISHED' | 'CLOSED';
}

export const companyModuleConfig = {
  id: 'company',
  code: 'MOD-02',
  name: 'Doanh nghiệp & Tuyển dụng (Company)',
  description:
    'Quản lý hồ sơ công ty, phân quyền tài khoản HR, và đăng tuyển vị trí việc làm (JD) theo chuẩn năng lực.',
  roleTarget: `${getRoleLabel('HR')} (Doanh nghiệp tuyển dụng)`,
  badge: 'Module 2',
};

export {
  COMPANY_SIZE_OPTIONS,
  type CompanyEditableField,
  type CompanyFormValues,
  type CompanyProfile,
  type CompanySize,
  type CompanySizeOption,
  type CompanyStatus,
  type CompanyValidationErrors,
  type CreateHrAccountPayload,
  type CreateHrAccountResult,
  type HrAccountDetail,
  type HrAccountStatus,
  type LockHrAccountPayload,
  type StaffCompaniesQuery,
  type StaffCompanyDetail,
  type StaffCompanyListResponse,
  type UpdateCompanyRequest,
} from './types/company.types';

export { getMyCompany, updateMyCompany, uploadCompanyLogo } from './api/companyProfile';
export {
  createStaffHrAccount,
  fetchStaffCompanies,
  fetchStaffCompanyDetail,
  lockStaffHrAccount,
  unlockStaffHrAccount,
} from './api/staffCompaniesApi';

export {
  MAX_COMPANY_LOGO_BYTES,
  isRetryableLogoError,
  mapCompanyApiErrorMessage,
  toCompanyFormValues,
  toUpdateCompanyRequest,
  validateCompanyForm,
  validateLogoFile,
} from './utils/companyValidation';

export {
  useCompanyLogo,
  type LogoImageStatus,
  type UseCompanyLogoResult,
} from './hooks/useCompanyLogo';
export {
  useCompanyProfile,
  type CompanyLoadStatus,
  type UseCompanyProfileResult,
} from './hooks/useCompanyProfile';

export {
  CompanyCandidatePreview,
  type CompanyCandidatePreviewProps,
} from './components/CompanyCandidatePreview';
export { CompanyLogoPanel, type CompanyLogoPanelProps } from './components/CompanyLogoPanel';
export { CompanyProfileForm, type CompanyProfileFormProps } from './components/CompanyProfileForm';
export { CompanyStatusBadge, type CompanyStatusBadgeProps } from './components/CompanyStatusBadge';
export { CompanyProfilePage } from './pages/CompanyProfilePage';
export { StaffCompaniesPage } from './pages/StaffCompaniesPage';
export { StaffCompanyDetailPage } from './pages/StaffCompanyDetailPage';

export {
  HR_JOB_STATUS_TABS,
  JOB_LEVEL_OPTIONS,
  JOB_TYPE_OPTIONS,
  WORK_MODE_OPTIONS,
  formatJobLevelLabel,
  formatJobTypeLabel,
  formatWorkModeLabel,
  getEffectiveJobStatus,
  type HrJobDetail,
  type HrJobEffectiveStatus,
  type HrJobPageResponse,
  type HrJobResponseType,
  type HrJobSkillDto,
  type HrJobSkillInput,
  type HrJobStatus,
  type HrJobStatusFilter,
  type HrJobSummary,
  type JobLevel,
  type JobType,
  type SaveHrJobRequest,
  type SelectOptionItem,
  type SkillCatalogItem,
  type WorkMode,
} from './types/hrJob.types';

export {
  closeHrJob,
  createHrJob,
  fetchJobDetail,
  fetchMyCompanyJobs,
  fetchSkillCatalog,
  submitHrJob,
  updateHrJob,
  updateHrJobSkills,
  type FetchMyCompanyJobsParams,
} from './api/hrJobsApi';

export { JobStatusBadge, type JobStatusBadgeProps } from './components/JobStatusBadge';
export { HrJobsPage } from './pages/HrJobsPage';
export { HrJobWizardPage } from './pages/HrJobWizardPage';
