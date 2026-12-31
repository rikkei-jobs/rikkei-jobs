import React, { Suspense, useEffect, useRef } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';

import { AuthProvider } from './features/identity/context/AuthContext';
import { useAuth } from './features/identity/context/useAuth';
import { getAuthToken, setAuthSessionHandlers } from './shared/api/httpClient';
import { RequireAuth } from './features/identity/guards/RequireAuth';
import { RequireChangePasswordAccess } from './features/identity/guards/RequireChangePasswordAccess';
import { RequireRole } from './features/identity/guards/RequireRole';
import { SharedAppLayout } from './features/identity/components/SharedAppLayout';
import {
  RoleShellContext,
  getRoleShellVisuals,
} from './features/identity/context/RoleShellContext';
import { PROTECTED_ROUTE_POLICIES } from './features/identity/config/routePolicies';
import { isExcludedPostLoginPath } from './features/identity/utils/roleUtils';
import { LoginPage } from './features/identity/pages/LoginPage';
import { ForbiddenPage } from './features/identity/pages/ForbiddenPage';
import { UnsavedChangesProvider } from './shared/context/UnsavedChangesContext';
import { cancelRouteTransition } from './shared/utils/motion';
import {
  lazyRoute,
  preloadRouteForPath,
  registerPrefixRoutePreloader,
  registerRoutePreloader,
} from './shared/utils/routeLazy';

const PublicHomePage = lazyRoute(() => import('./features/publicJobs/pages/PublicHomePage'));
const PublicJobsPage = lazyRoute(() => import('./features/publicJobs/pages/PublicJobsPage'));
const PublicJobDetailPage = lazyRoute(
  () => import('./features/publicJobs/pages/PublicJobDetailPage'),
);

const SsoCallbackPage = lazyRoute(() => import('./features/identity/pages/SsoCallbackPage'));
const ChangePasswordPage = lazyRoute(() => import('./features/identity/pages/ChangePasswordPage'));
const ForgotPasswordPage = lazyRoute(() => import('./features/identity/pages/ForgotPasswordPage'));
const ResetPasswordPage = lazyRoute(() => import('./features/identity/pages/ResetPasswordPage'));
const CandidateHomePage = lazyRoute(
  () => import('./features/identity/pages/role-homes/CandidateHomePage'),
);
const CandidateSkillsPage = lazyRoute(
  () => import('./features/identity/pages/role-homes/CandidateSkillsPage'),
);
const CandidateProfilePage = lazyRoute(
  () => import('./features/candidate/pages/CandidateProfilePage'),
);
const PortfolioPage = lazyRoute(() => import('./features/candidate/pages/PortfolioPage'));
const CandidateJobsPage = lazyRoute(
  () => import('./features/identity/pages/role-homes/CandidateJobsPage'),
);
const CandidateGapAnalysisPage = lazyRoute(
  () => import('./features/identity/pages/role-homes/CandidateGapAnalysisPage'),
);
const CandidateJobDetailPage = lazyRoute(
  () => import('./features/identity/pages/role-homes/CandidateJobDetailPage'),
);
const CandidateLearningPage = lazyRoute(
  () => import('./features/learning/pages/CandidateLearningPage'),
);
const CandidateEvaluationsPage = lazyRoute(
  () => import('./features/candidate/pages/CandidateEvaluationsPage'),
);
const CandidateInternshipsPage = lazyRoute(
  () => import('./features/internship/pages/CandidateInternshipsPage'),
);
const StaffInternshipPlacementsPage = lazyRoute(async () => {
  const m = await import('./features/internship');
  return { default: m.StaffInternshipPlacementsPage };
});
const CompanyInternsPage = lazyRoute(async () => {
  const m = await import('./features/internship');
  return { default: m.CompanyInternsPage };
});
const CompanyInternDetailPage = lazyRoute(async () => {
  const m = await import('./features/internship');
  return { default: m.CompanyInternDetailPage };
});
const MyApplicationsPage = lazyRoute(
  () => import('./features/recruitment/pages/MyApplicationsPage'),
);
const CandidateInterviewsPage = lazyRoute(
  () => import('./features/recruitment/pages/CandidateInterviewsPage'),
);
const CandidateOffersPage = lazyRoute(
  () => import('./features/recruitment/pages/CandidateOffersPage'),
);
const CandidateInvitationsPage = lazyRoute(
  () => import('./features/recruitment/pages/CandidateInvitationsPage'),
);
const CandidateContactLogsPage = lazyRoute(
  () => import('./features/recruitment/pages/CandidateContactLogsPage'),
);
const MyCvsPage = lazyRoute(async () => {
  const m = await import('./features/candidate/pages/MyCvsPage');
  return { default: m.MyCvsPage };
});
const InterviewPracticePage = lazyRoute(async () => {
  const m = await import('./features/ai');
  return { default: m.InterviewPracticePage };
});
const InterviewPracticeSessionPage = lazyRoute(async () => {
  const m = await import('./features/ai');
  return { default: m.InterviewPracticeSessionPage };
});
const AiCareerAssistantPage = lazyRoute(async () => {
  const m = await import('./features/ai');
  return { default: m.AiCareerAssistantPage };
});
const PublicProfilePage = lazyRoute(async () => {
  const m = await import('./features/identity/pages/PublicProfilePage');
  return { default: m.PublicProfilePage };
});
const HrHomePage = lazyRoute(() => import('./features/identity/pages/role-homes/HrHomePage'));
const CompanyProfilePage = lazyRoute(async () => {
  const m = await import('./features/company/pages/CompanyProfilePage');
  return { default: m.CompanyProfilePage };
});
const HrJobsPage = lazyRoute(() => import('./features/company/pages/HrJobsPage'));
const HrJobWizardPage = lazyRoute(() => import('./features/company/pages/HrJobWizardPage'));
const HrJobCandidateSearchPage = lazyRoute(
  () => import('./features/company/pages/HrJobCandidateSearchPage'),
);
const HrRecruitmentPage = lazyRoute(() => import('./features/recruitment/pages/HrRecruitmentPage'));
const RecruitmentBoardPage = lazyRoute(
  () => import('./features/recruitment/pages/RecruitmentBoardPage'),
);
const HrInterviewCalendarPage = lazyRoute(
  () => import('./features/recruitment/pages/HrInterviewCalendarPage'),
);
const HrCandidatesPage = lazyRoute(() => import('./features/recruitment/pages/HrCandidatesPage'));
const RecruitmentReportPage = lazyRoute(
  () => import('./features/recruitment/pages/RecruitmentReportPage'),
);
const StaffApplicationsPage = lazyRoute(
  () => import('./features/recruitment/pages/StaffApplicationsPage'),
);
const StaffContactRequestsPage = lazyRoute(
  () => import('./features/recruitment/pages/StaffContactRequestsPage'),
);
const StaffContactLogsPage = lazyRoute(
  () => import('./features/recruitment/pages/StaffContactLogsPage'),
);
const StaffUpskillingPage = lazyRoute(
  () => import('./features/learning/pages/StaffUpskillingPage'),
);
const StaffDataSyncPage = lazyRoute(() => import('./features/candidate/pages/StaffDataSyncPage'));
const StaffProfileReviewPage = lazyRoute(
  () => import('./features/candidate/pages/StaffProfileReviewPage'),
);
const StaffJobReviewPage = lazyRoute(
  () => import('./features/company/pages/StaffJobReviewPage'),
);
const StaffCompaniesPage = lazyRoute(() => import('./features/company/pages/StaffCompaniesPage'));
const StaffCompanyDetailPage = lazyRoute(
  () => import('./features/company/pages/StaffCompanyDetailPage'),
);
const ApplicationDetailPage = lazyRoute(
  () => import('./features/recruitment/pages/ApplicationDetailPage'),
);
const MentorHomePage = lazyRoute(
  () => import('./features/identity/pages/role-homes/MentorHomePage'),
);
const MentorEvaluationsPage = lazyRoute(
  () => import('./features/assessment/pages/MentorEvaluationsPage'),
);
const MentorEvaluationFormPage = lazyRoute(
  () => import('./features/assessment/pages/MentorEvaluationFormPage'),
);
const StaffHomePage = lazyRoute(() => import('./features/identity/pages/role-homes/StaffHomePage'));
const AdminHomePage = lazyRoute(() => import('./features/identity/pages/role-homes/AdminHomePage'));
const AdminGovernancePage = lazyRoute(
  () => import('./features/identity/pages/AdminGovernancePage'),
);
const AiConfigPage = lazyRoute(async () => {
  const m = await import('./features/ai');
  return { default: m.AiConfigPage };
});
const AiLogsPage = lazyRoute(async () => {
  const m = await import('./features/ai');
  return { default: m.AiLogsPage };
});
const MentorEvaluationLinkPage = lazyRoute(async () => {
  const m = await import('./features/assessment');
  return { default: m.MentorEvaluationLinkPage };
});

registerRoutePreloader('/sso-callback', SsoCallbackPage.preload, SsoCallbackPage.isLoaded);
registerPrefixRoutePreloader(
  '/evaluate/',
  MentorEvaluationLinkPage.preload,
  MentorEvaluationLinkPage.isLoaded,
);
registerRoutePreloader('/change-password', ChangePasswordPage.preload, ChangePasswordPage.isLoaded);
registerRoutePreloader('/forgot-password', ForgotPasswordPage.preload, ForgotPasswordPage.isLoaded);
registerRoutePreloader('/reset-password', ResetPasswordPage.preload, ResetPasswordPage.isLoaded);
registerPrefixRoutePreloader(
  '/reset-password/',
  ResetPasswordPage.preload,
  ResetPasswordPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.candidateHome.path,
  CandidateHomePage.preload,
  CandidateHomePage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.candidateSkills.path,
  CandidateSkillsPage.preload,
  CandidateSkillsPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.candidateProfile.path,
  CandidateProfilePage.preload,
  CandidateProfilePage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.candidatePortfolio.path,
  PortfolioPage.preload,
  PortfolioPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.candidateJobs.path,
  CandidateJobsPage.preload,
  CandidateJobsPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.candidateGapAnalysis.path,
  CandidateGapAnalysisPage.preload,
  CandidateGapAnalysisPage.isLoaded,
);
registerPrefixRoutePreloader(
  '/candidate/jobs/',
  CandidateJobDetailPage.preload,
  CandidateJobDetailPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.candidateLearning.path,
  CandidateLearningPage.preload,
  CandidateLearningPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.candidateEvaluations.path,
  CandidateEvaluationsPage.preload,
  CandidateEvaluationsPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.candidateInternships.path,
  CandidateInternshipsPage.preload,
  CandidateInternshipsPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.candidateApplications.path,
  MyApplicationsPage.preload,
  MyApplicationsPage.isLoaded,
);
registerPrefixRoutePreloader(
  '/candidate/applications/',
  MyApplicationsPage.preload,
  MyApplicationsPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.candidateOffers.path,
  CandidateOffersPage.preload,
  CandidateOffersPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.candidateContactLogs.path,
  CandidateContactLogsPage.preload,
  CandidateContactLogsPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.candidateInterviews.path,
  CandidateInterviewsPage.preload,
  CandidateInterviewsPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.candidateCvs.path,
  MyCvsPage.preload,
  MyCvsPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.candidateInvitations.path,
  CandidateInvitationsPage.preload,
  CandidateInvitationsPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.candidateInterviewPractice.path,
  InterviewPracticePage.preload,
  InterviewPracticePage.isLoaded,
);
registerPrefixRoutePreloader(
  '/candidate/interview-practice/',
  InterviewPracticeSessionPage.preload,
  InterviewPracticeSessionPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.candidateAi.path,
  AiCareerAssistantPage.preload,
  AiCareerAssistantPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.hrHome.path,
  HrHomePage.preload,
  HrHomePage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.hrCompany.path,
  CompanyProfilePage.preload,
  CompanyProfilePage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.hrJobs.path,
  HrJobsPage.preload,
  HrJobsPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.hrJobCreate.path,
  HrJobWizardPage.preload,
  HrJobWizardPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.hrRecruitment.path,
  HrRecruitmentPage.preload,
  HrRecruitmentPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.hrInterviews.path,
  HrInterviewCalendarPage.preload,
  HrInterviewCalendarPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.hrBoard.path,
  RecruitmentBoardPage.preload,
  RecruitmentBoardPage.isLoaded,
);
registerPrefixRoutePreloader(
  '/hr/jobs/',
  HrRecruitmentPage.preload,
  HrRecruitmentPage.isLoaded,
  (pathname) => /^\/hr\/jobs\/[^/]+\/applications$/.test(pathname),
);
registerPrefixRoutePreloader(
  '/hr/jobs/',
  HrJobCandidateSearchPage.preload,
  HrJobCandidateSearchPage.isLoaded,
  (pathname) => /^\/hr\/jobs\/[^/]+\/candidates$/.test(pathname),
);
registerPrefixRoutePreloader(
  '/hr/jobs/',
  HrJobWizardPage.preload,
  HrJobWizardPage.isLoaded,
  (pathname) => /^\/hr\/jobs\/[^/]+\/edit$/.test(pathname),
);
registerPrefixRoutePreloader(
  '/hr/applications/',
  ApplicationDetailPage.preload,
  ApplicationDetailPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.hrInterns.path,
  CompanyInternsPage.preload,
  CompanyInternsPage.isLoaded,
);
registerPrefixRoutePreloader(
  '/hr/interns/',
  CompanyInternDetailPage.preload,
  CompanyInternDetailPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.hrCandidates.path,
  HrCandidatesPage.preload,
  HrCandidatesPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.hrReports.path,
  RecruitmentReportPage.preload,
  RecruitmentReportPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.mentorHome.path,
  MentorHomePage.preload,
  MentorHomePage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.mentorEvaluations.path,
  MentorEvaluationsPage.preload,
  MentorEvaluationsPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.mentorEvaluationNew.path,
  MentorEvaluationFormPage.preload,
  MentorEvaluationFormPage.isLoaded,
);
registerPrefixRoutePreloader(
  '/mentor/evaluations/',
  MentorEvaluationFormPage.preload,
  MentorEvaluationFormPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.staffHome.path,
  StaffHomePage.preload,
  StaffHomePage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.staffApplications.path,
  StaffApplicationsPage.preload,
  StaffApplicationsPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.staffBoard.path,
  RecruitmentBoardPage.preload,
  RecruitmentBoardPage.isLoaded,
);
registerPrefixRoutePreloader(
  '/staff/applications/',
  ApplicationDetailPage.preload,
  ApplicationDetailPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.staffDataSync.path,
  StaffDataSyncPage.preload,
  StaffDataSyncPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.staffProfileReviews.path,
  StaffProfileReviewPage.preload,
  StaffProfileReviewPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.staffJobReview.path,
  StaffJobReviewPage.preload,
  StaffJobReviewPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.staffCompanies.path,
  StaffCompaniesPage.preload,
  StaffCompaniesPage.isLoaded,
);
registerPrefixRoutePreloader(
  '/staff/companies/',
  StaffCompanyDetailPage.preload,
  StaffCompanyDetailPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.staffInternshipPlacements.path,
  StaffInternshipPlacementsPage.preload,
  StaffInternshipPlacementsPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.staffContactRequests.path,
  StaffContactRequestsPage.preload,
  StaffContactRequestsPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.staffContactLogs.path,
  StaffContactLogsPage.preload,
  StaffContactLogsPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.staffReports.path,
  RecruitmentReportPage.preload,
  RecruitmentReportPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.staffUpskilling.path,
  StaffUpskillingPage.preload,
  StaffUpskillingPage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.adminHome.path,
  AdminHomePage.preload,
  AdminHomePage.isLoaded,
);
registerRoutePreloader(
  PROTECTED_ROUTE_POLICIES.adminGovernance.path,
  AdminGovernancePage.preload,
  AdminGovernancePage.isLoaded,
);
registerRoutePreloader('/', PublicHomePage.preload, PublicHomePage.isLoaded);
registerRoutePreloader('/jobs', PublicJobsPage.preload, PublicJobsPage.isLoaded);
registerPrefixRoutePreloader('/jobs/', PublicJobDetailPage.preload, PublicJobDetailPage.isLoaded);
registerRoutePreloader('/admin/ai-config', AiConfigPage.preload, AiConfigPage.isLoaded);
registerRoutePreloader('/admin/ai-logs', AiLogsPage.preload, AiLogsPage.isLoaded);

export const APP_NAME = 'Rikkei Jobs - Nền tảng kết nối việc làm theo năng lực đã xác thực';
export const APP_SUBTITLE =
  'Kết nối học viên Rikkei Education với doanh nghiệp qua năng lực đã được xác thực.';

const RouteFallback: React.FC = () => (
  <div className="rj-route-fallback" role="status" aria-busy="true">
    <span className="rj-sr-only">Đang tải trang...</span>
  </div>
);

const ShellRouteFallback: React.FC = () => (
  <div className="rj-route-fallback rj-route-fallback--shell" role="status" aria-busy="true">
    <span className="rj-sr-only">Đang tải trang...</span>
  </div>
);

const PersistentAppShell: React.FC = () => {
  const { user } = useAuth();
  const { badgeClass, icon, density } = getRoleShellVisuals(user?.role);

  return (
    <RequireAuth>
      <RoleShellContext.Provider value={true}>
        <SharedAppLayout roleBadgeClass={badgeClass} roleIcon={icon} density={density}>
          <Suspense fallback={<ShellRouteFallback />}>
            <Outlet />
          </Suspense>
        </SharedAppLayout>
      </RoleShellContext.Provider>
    </RequireAuth>
  );
};

const CandidateApplicationDetailRedirect: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const target = id
    ? `/candidate/applications?id=${encodeURIComponent(id)}`
    : '/candidate/applications';
  return <Navigate to={target} replace />;
};

export const AppRoutes: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const locationRef = useRef(location);
  const mustChangeSeqRef = useRef(0);
  const { isAuthenticated, isExplicitLogout, clearExplicitLogout, logout } = useAuth();

  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  useEffect(() => {
    // Reset explicit logout once the router commits to a public landing route so later unauthenticated visits record state.from.
    if (
      !isAuthenticated &&
      isExplicitLogout &&
      (location.pathname === '/login' || location.pathname === '/')
    ) {
      clearExplicitLogout();
    }
  }, [isAuthenticated, isExplicitLogout, location.pathname, clearExplicitLogout]);

  useEffect(() => {
    const unregister = setAuthSessionHandlers({
      onUnauthorized: () => {
        cancelRouteTransition();
        mustChangeSeqRef.current += 1;
        const currentLocation = locationRef.current;
        const shouldPreserveFrom = !isExcludedPostLoginPath(currentLocation.pathname);
        logout({ preserveRedirect: true });
        navigate('/login', {
          replace: true,
          state: shouldPreserveFrom ? { from: currentLocation } : null,
        });
      },
      onMustChangePassword: () => {
        cancelRouteTransition();
        const seq = ++mustChangeSeqRef.current;
        const hadToken = getAuthToken() !== null;
        const maybe = preloadRouteForPath('/change-password');
        if (maybe) {
          void maybe.finally(() => {
            if (seq === mustChangeSeqRef.current && (!hadToken || getAuthToken() !== null)) {
              navigate('/change-password', { replace: true });
            }
          });
        } else {
          navigate('/change-password', { replace: true });
        }
      },
    });
    return () => {
      mustChangeSeqRef.current += 1;
      unregister();
    };
  }, [logout, navigate]);

  return (
    <UnsavedChangesProvider>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Public job discovery */}
          <Route path="/" element={<PublicHomePage />} />
          <Route path="/jobs" element={<PublicJobsPage />} />
          <Route path="/jobs/:jobId" element={<PublicJobDetailPage />} />

          {/* Public identity routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/sso-callback" element={<SsoCallbackPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* HS-04 public profile reached by scanning the QR on an exported CV */}
          <Route path="/p/:publicToken" element={<PublicProfilePage />} />

          {/* TT-04 public mentor evaluation link handoff */}
          <Route path="/evaluate/:token" element={<MentorEvaluationLinkPage />} />

          {/* Change password route (forced first-login & voluntary enterprise accounts) */}
          <Route
            path="/change-password"
            element={
              <RequireChangePasswordAccess>
                <ChangePasswordPage />
              </RequireChangePasswordAccess>
            }
          />

          {/* Protected role routes sharing one persistent shell (<header> & <aside> never unmount) */}
          <Route element={<PersistentAppShell />}>
            {/* Dedicated candidate skill profile and jobs routes */}
            <Route
              path={PROTECTED_ROUTE_POLICIES.candidateSkills.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.candidateSkills.allowedRoles}>
                  <CandidateSkillsPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.candidateProfile.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.candidateProfile.allowedRoles}>
                  <CandidateProfilePage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.candidatePortfolio.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.candidatePortfolio.allowedRoles}
                >
                  <PortfolioPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.candidateJobs.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.candidateJobs.allowedRoles}>
                  <CandidateJobsPage />
                </RequireRole>
              }
            />

            {/* DT-01 gap analysis and JD detail routes */}
            <Route
              path={PROTECTED_ROUTE_POLICIES.candidateGapAnalysis.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.candidateGapAnalysis.allowedRoles}
                >
                  <CandidateGapAnalysisPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.candidateJobDetail.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.candidateJobDetail.allowedRoles}
                >
                  <CandidateJobDetailPage />
                </RequireRole>
              }
            />

            <Route
              path={PROTECTED_ROUTE_POLICIES.candidateLearning.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.candidateLearning.allowedRoles}>
                  <CandidateLearningPage />
                </RequireRole>
              }
            />

            <Route
              path={PROTECTED_ROUTE_POLICIES.candidateEvaluations.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.candidateEvaluations.allowedRoles}
                >
                  <CandidateEvaluationsPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.candidateInternships.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.candidateInternships.allowedRoles}
                >
                  <CandidateInternshipsPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.hrInternDetail.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.hrInternDetail.allowedRoles}>
                  <CompanyInternDetailPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.candidateApplications.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.candidateApplications.allowedRoles}
                >
                  <MyApplicationsPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.candidateInterviews.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.candidateInterviews.allowedRoles}
                >
                  <CandidateInterviewsPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.candidateOffers.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.candidateOffers.allowedRoles}>
                  <CandidateOffersPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.candidateContactLogs.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.candidateContactLogs.allowedRoles}
                >
                  <CandidateContactLogsPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.candidateCvs.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.candidateCvs.allowedRoles}>
                  <MyCvsPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.candidateInterviewPractice.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.candidateInterviewPractice.allowedRoles}
                >
                  <InterviewPracticePage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.candidateInterviewPracticeDetail.path}
              element={
                <RequireRole
                  allowedRoles={
                    PROTECTED_ROUTE_POLICIES.candidateInterviewPracticeDetail.allowedRoles
                  }
                >
                  <InterviewPracticeSessionPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.candidateAi.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.candidateAi.allowedRoles}>
                  <AiCareerAssistantPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.candidateApplicationDetail.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.candidateApplicationDetail.allowedRoles}
                >
                  <CandidateApplicationDetailRedirect />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.candidateInvitations.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.candidateInvitations.allowedRoles}
                >
                  <CandidateInvitationsPage />
                </RequireRole>
              }
            />

            {/* Protected role homes */}
            <Route
              path={PROTECTED_ROUTE_POLICIES.candidateHome.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.candidateHome.allowedRoles}>
                  <CandidateHomePage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.hrHome.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.hrHome.allowedRoles}>
                  <HrHomePage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.hrCompany.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.hrCompany.allowedRoles}>
                  <CompanyProfilePage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.hrJobs.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.hrJobs.allowedRoles}>
                  <HrJobsPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.hrJobCreate.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.hrJobCreate.allowedRoles}>
                  <HrJobWizardPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.hrJobEdit.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.hrJobEdit.allowedRoles}>
                  <HrJobWizardPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.hrRecruitment.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.hrRecruitment.allowedRoles}>
                  <HrRecruitmentPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.hrInterviews.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.hrInterviews.allowedRoles}>
                  <HrInterviewCalendarPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.hrBoard.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.hrBoard.allowedRoles}>
                  <RecruitmentBoardPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.hrJobApplications.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.hrJobApplications.allowedRoles}>
                  <HrRecruitmentPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.hrJobCandidates.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.hrJobCandidates.allowedRoles}>
                  <HrJobCandidateSearchPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.hrApplicationDetail.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.hrApplicationDetail.allowedRoles}
                >
                  <ApplicationDetailPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.hrInterns.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.hrInterns.allowedRoles}>
                  <CompanyInternsPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.hrCandidates.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.hrCandidates.allowedRoles}>
                  <HrCandidatesPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.hrReports.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.hrReports.allowedRoles}>
                  <RecruitmentReportPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.mentorHome.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.mentorHome.allowedRoles}>
                  <MentorHomePage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.mentorEvaluations.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.mentorEvaluations.allowedRoles}>
                  <MentorEvaluationsPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.mentorEvaluationNew.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.mentorEvaluationNew.allowedRoles}
                >
                  <MentorEvaluationFormPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.mentorEvaluationDetail.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.mentorEvaluationDetail.allowedRoles}
                >
                  <MentorEvaluationFormPage />
                </RequireRole>
              }
            />

            <Route
              path={PROTECTED_ROUTE_POLICIES.staffHome.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.staffHome.allowedRoles}>
                  <StaffHomePage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.staffApplications.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.staffApplications.allowedRoles}>
                  <StaffApplicationsPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.staffBoard.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.staffBoard.allowedRoles}>
                  <RecruitmentBoardPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.staffApplicationDetail.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.staffApplicationDetail.allowedRoles}
                >
                  <ApplicationDetailPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.staffDataSync.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.staffDataSync.allowedRoles}>
                  <StaffDataSyncPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.staffProfileReviews.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.staffProfileReviews.allowedRoles}
                >
                  <StaffProfileReviewPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.staffJobReview.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.staffJobReview.allowedRoles}>
                  <StaffJobReviewPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.staffCompanies.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.staffCompanies.allowedRoles}>
                  <StaffCompaniesPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.staffCompanyDetail.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.staffCompanyDetail.allowedRoles}
                >
                  <StaffCompanyDetailPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.staffInternshipPlacements.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.staffInternshipPlacements.allowedRoles}
                >
                  <StaffInternshipPlacementsPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.staffContactRequests.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.staffContactRequests.allowedRoles}
                >
                  <StaffContactRequestsPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.staffContactLogs.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.staffContactLogs.allowedRoles}>
                  <StaffContactLogsPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.staffReports.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.staffReports.allowedRoles}>
                  <RecruitmentReportPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.staffUpskilling.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.staffUpskilling.allowedRoles}>
                  <StaffUpskillingPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.adminHome.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.adminHome.allowedRoles}>
                  <AdminHomePage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.adminGovernance.path}
              element={
                <RequireRole
                  allowedRoles={PROTECTED_ROUTE_POLICIES.adminGovernance.allowedRoles}
                >
                  <AdminGovernancePage />
                </RequireRole>
              }
            />

            <Route
              path={PROTECTED_ROUTE_POLICIES.adminAiConfig.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.adminAiConfig.allowedRoles}>
                  <AiConfigPage />
                </RequireRole>
              }
            />
            <Route
              path={PROTECTED_ROUTE_POLICIES.adminAiLogs.path}
              element={
                <RequireRole allowedRoles={PROTECTED_ROUTE_POLICIES.adminAiLogs.allowedRoles}>
                  <AiLogsPage />
                </RequireRole>
              }
            />

            {/* Explicit 403 forbidden route */}
            <Route path={PROTECTED_ROUTE_POLICIES.forbidden.path} element={<ForbiddenPage />} />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Suspense>
    </UnsavedChangesProvider>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
