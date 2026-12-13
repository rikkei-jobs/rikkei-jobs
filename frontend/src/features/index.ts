import { candidateModuleConfig } from './candidate';
import { companyModuleConfig } from './company';
import { internshipModuleConfig } from './internship';
import { assessmentModuleConfig } from './assessment';
import { learningModuleConfig } from './learning';
import { recruitmentModuleConfig } from './recruitment';
import { aiModuleConfig } from './ai';

export {
  fetchInternshipDemands,
  createInternshipPlacement,
  fetchCompanyInterns,
  type InternshipDemand,
  type InternshipPlacement,
  type CompanyIntern,
  type CreateInternshipPlacementRequest,
} from './internship/api/internshipPlacementApi';

export {
  StaffInternshipPlacementsPage,
} from './internship/pages/StaffInternshipPlacementsPage';

export {
  CompanyInternsPage,
} from './internship/pages/CompanyInternsPage';

export const BUSINESS_MODULES = [
  candidateModuleConfig,
  companyModuleConfig,
  internshipModuleConfig,
  assessmentModuleConfig,
  learningModuleConfig,
  recruitmentModuleConfig,
  aiModuleConfig,
];

