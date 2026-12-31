import { matchPath } from 'react-router-dom';
import type { UserRole } from '../types';

export interface ProtectedRoutePolicy {
  readonly id: string;
  readonly path: string;
  readonly allowedRoles: readonly UserRole[];
}

export const PROTECTED_ROUTE_POLICIES = {
  candidateHome: {
    id: 'candidateHome',
    path: '/candidate',
    allowedRoles: ['CANDIDATE'],
  },
  candidateSkills: {
    id: 'candidateSkills',
    path: '/candidate/skills',
    allowedRoles: ['CANDIDATE'],
  },
  candidateProfile: {
    id: 'candidateProfile',
    path: '/candidate/profile',
    allowedRoles: ['CANDIDATE'],
  },
  candidatePortfolio: {
    id: 'candidatePortfolio',
    path: '/candidate/portfolio',
    allowedRoles: ['CANDIDATE'],
  },
  candidateJobs: {
    id: 'candidateJobs',
    path: '/candidate/jobs',
    allowedRoles: ['CANDIDATE'],
  },
  candidateJobDetail: {
    id: 'candidateJobDetail',
    path: '/candidate/jobs/:jobId',
    allowedRoles: ['CANDIDATE'],
  },
  candidateGapAnalysis: {
    id: 'candidateGapAnalysis',
    path: '/candidate/gap-analysis',
    allowedRoles: ['CANDIDATE'],
  },
  candidateLearning: {
    id: 'candidateLearning',
    path: '/candidate/learning',
    allowedRoles: ['CANDIDATE'],
  },
  candidateEvaluations: {
    id: 'candidateEvaluations',
    path: '/candidate/evaluations',
    allowedRoles: ['CANDIDATE'],
  },
  candidateInternships: {
    id: 'candidateInternships',
    path: '/candidate/internships',
    allowedRoles: ['CANDIDATE'],
  },
  candidateApplications: {
    id: 'candidateApplications',
    path: '/candidate/applications',
    allowedRoles: ['CANDIDATE'],
  },
  candidateInterviews: {
    id: 'candidateInterviews',
    path: '/candidate/interviews',
    allowedRoles: ['CANDIDATE'],
  },
  candidateOffers: {
    id: 'candidateOffers',
    path: '/candidate/offers',
    allowedRoles: ['CANDIDATE'],
  },
  candidateContactLogs: {
    id: 'candidateContactLogs',
    path: '/candidate/contact-logs',
    allowedRoles: ['CANDIDATE'],
  },
  candidateCvs: {
    id: 'candidateCvs',
    path: '/candidate/cvs',
    allowedRoles: ['CANDIDATE'],
  },
  candidateInterviewPractice: {
    id: 'candidateInterviewPractice',
    path: '/candidate/interview-practice',
    allowedRoles: ['CANDIDATE'],
  },
  candidateInterviewPracticeDetail: {
    id: 'candidateInterviewPracticeDetail',
    path: '/candidate/interview-practice/:practiceId',
    allowedRoles: ['CANDIDATE'],
  },
  candidateAi: {
    id: 'candidateAi',
    path: '/candidate/ai',
    allowedRoles: ['CANDIDATE'],
  },
  candidateApplicationDetail: {
    id: 'candidateApplicationDetail',
    path: '/candidate/applications/:id',
    allowedRoles: ['CANDIDATE'],
  },
  candidateInvitations: {
    id: 'candidateInvitations',
    path: '/candidate/invitations',
    allowedRoles: ['CANDIDATE'],
  },
  hrHome: {
    id: 'hrHome',
    path: '/hr',
    allowedRoles: ['HR'],
  },
  hrCompany: {
    id: 'hrCompany',
    path: '/hr/company',
    allowedRoles: ['HR'],
  },
  hrJobs: {
    id: 'hrJobs',
    path: '/hr/jobs',
    allowedRoles: ['HR'],
  },
  hrJobCreate: {
    id: 'hrJobCreate',
    path: '/hr/jobs/new',
    allowedRoles: ['HR'],
  },
  hrJobEdit: {
    id: 'hrJobEdit',
    path: '/hr/jobs/:jobId/edit',
    allowedRoles: ['HR'],
  },
  hrRecruitment: {
    id: 'hrRecruitment',
    path: '/hr/recruitment',
    allowedRoles: ['HR'],
  },
  hrInterviews: {
    id: 'hrInterviews',
    path: '/hr/interviews',
    allowedRoles: ['HR'],
  },
  hrBoard: {
    id: 'hrBoard',
    path: '/hr/board',
    allowedRoles: ['HR'],
  },
  hrJobApplications: {
    id: 'hrJobApplications',
    path: '/hr/jobs/:jobId/applications',
    allowedRoles: ['HR'],
  },
  hrJobCandidates: {
    id: 'hrJobCandidates',
    path: '/hr/jobs/:jobId/candidates',
    allowedRoles: ['HR'],
  },
  hrApplicationDetail: {
    id: 'hrApplicationDetail',
    path: '/hr/applications/:id',
    allowedRoles: ['HR'],
  },
  hrInterns: {
    id: 'hrInterns',
    path: '/hr/interns',
    allowedRoles: ['HR'],
  },
  hrInternDetail: {
    id: 'hrInternDetail',
    path: '/hr/interns/:userId',
    allowedRoles: ['HR'],
  },
  hrCandidates: {
    id: 'hrCandidates',
    path: '/hr/candidates',
    allowedRoles: ['HR'],
  },
  hrReports: {
    id: 'hrReports',
    path: '/hr/reports',
    allowedRoles: ['HR'],
  },
  mentorHome: {
    id: 'mentorHome',
    path: '/mentor',
    allowedRoles: ['MENTOR'],
  },
  mentorEvaluations: {
    id: 'mentorEvaluations',
    path: '/mentor/evaluations',
    allowedRoles: ['MENTOR'],
  },
  mentorEvaluationNew: {
    id: 'mentorEvaluationNew',
    path: '/mentor/evaluations/new',
    allowedRoles: ['MENTOR'],
  },
  mentorEvaluationDetail: {
    id: 'mentorEvaluationDetail',
    path: '/mentor/evaluations/:id',
    allowedRoles: ['MENTOR'],
  },
  staffHome: {
    id: 'staffHome',
    path: '/staff',
    allowedRoles: ['STAFF'],
  },
  staffApplications: {
    id: 'staffApplications',
    path: '/staff/applications',
    allowedRoles: ['STAFF'],
  },
  staffBoard: {
    id: 'staffBoard',
    path: '/staff/board',
    allowedRoles: ['STAFF'],
  },
  staffApplicationDetail: {
    id: 'staffApplicationDetail',
    path: '/staff/applications/:id',
    allowedRoles: ['STAFF'],
  },
  staffDataSync: {
    id: 'staffDataSync',
    path: '/staff/data-sync',
    allowedRoles: ['STAFF'],
  },
  staffProfileReviews: {
    id: 'staffProfileReviews',
    path: '/staff/profile-reviews',
    allowedRoles: ['STAFF'],
  },
  staffJobReview: {
    id: 'staffJobReview',
    path: '/staff/jobs',
    allowedRoles: ['STAFF'],
  },
  staffCompanies: {
    id: 'staffCompanies',
    path: '/staff/companies',
    allowedRoles: ['STAFF'],
  },
  staffCompanyDetail: {
    id: 'staffCompanyDetail',
    path: '/staff/companies/:companyId',
    allowedRoles: ['STAFF'],
  },
  staffInternshipPlacements: {
    id: 'staffInternshipPlacements',
    path: '/staff/internship-placements',
    allowedRoles: ['STAFF'],
  },
  staffContactRequests: {
    id: 'staffContactRequests',
    path: '/staff/contact-requests',
    allowedRoles: ['STAFF'],
  },
  staffContactLogs: {
    id: 'staffContactLogs',
    path: '/staff/contact-logs',
    allowedRoles: ['STAFF'],
  },
  staffReports: {
    id: 'staffReports',
    path: '/staff/reports',
    allowedRoles: ['STAFF'],
  },
  staffUpskilling: {
    id: 'staffUpskilling',
    path: '/staff/upskilling',
    allowedRoles: ['STAFF'],
  },
  adminHome: {
    id: 'adminHome',
    path: '/admin',
    allowedRoles: ['ADMIN'],
  },
  adminAiConfig: { id: 'adminAiConfig', path: '/admin/ai-config', allowedRoles: ['ADMIN'] },
  adminAiLogs: { id: 'adminAiLogs', path: '/admin/ai-logs', allowedRoles: ['ADMIN'] },
  adminGovernance: {
    id: 'adminGovernance',
    path: '/admin/governance',
    allowedRoles: ['ADMIN'],
  },
  forbidden: {
    id: 'forbidden',
    path: '/403',
    allowedRoles: ['CANDIDATE', 'HR', 'MENTOR', 'STAFF', 'ADMIN'],
  },
} as const satisfies Record<string, ProtectedRoutePolicy>;

export const getAllowedRolesForPathname = (pathname: string): readonly UserRole[] | null => {
  for (const policy of Object.values(PROTECTED_ROUTE_POLICIES)) {
    if (matchPath({ path: policy.path, end: true }, pathname)) {
      return policy.allowedRoles;
    }
  }
  return null;
};

export const isPathAllowedForRole = (pathname: string, userRole?: string | null): boolean => {
  if (typeof userRole !== 'string' || userRole.length === 0) {
    return false;
  }
  const allowedRoles = getAllowedRolesForPathname(pathname);
  return allowedRoles !== null && (allowedRoles as readonly string[]).includes(userRole);
};
