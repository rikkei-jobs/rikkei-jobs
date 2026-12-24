package com.rikkei.jobs.common.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;

@DisplayName("RoutePolicy & RoutePolicyRegistry Unit Tests")
class RoutePolicyRegistryTest {

    private final RoutePolicyRegistry registry = new RoutePolicyRegistry();

    @Test
    @DisplayName("Registry contains no duplicate (method, pattern) pairs")
    void noDuplicatePolicies() {
        Set<String> seen = new HashSet<>();
        for (RoutePolicy policy : registry.policies()) {
            String key =
                    (policy.method() == null ? "*" : policy.method().name())
                            + " "
                            + policy.pattern();
            assertTrue(seen.add(key), "Duplicate RoutePolicy: " + key);
        }
    }

    @Test
    @DisplayName("Literal /me routes precede parameterized sibling routes")
    void literalMeRoutesPrecedeParameterizedRoutes() {
        List<RoutePolicy> policies = registry.policies();

        int companiesMe = indexOf(policies, HttpMethod.GET, "/api/v1/companies/me");
        int companiesLogo = indexOf(policies, HttpMethod.POST, "/api/v1/companies/me/logo");
        int companiesById = indexOf(policies, HttpMethod.GET, "/api/v1/companies/{id}");
        assertTrue(companiesMe >= 0 && companiesLogo >= 0 && companiesById >= 0);
        assertTrue(companiesMe < companiesById);
        assertTrue(companiesLogo < companiesById);

        int mySkills = indexOf(policies, HttpMethod.GET, "/api/v1/profiles/me/skills");
        int recomputeSkills =
                indexOf(policies, HttpMethod.POST, "/api/v1/profiles/me/skills/recompute");
        int skillsOf = indexOf(policies, HttpMethod.GET, "/api/v1/profiles/{userId}/skills");
        int evalsOf = indexOf(policies, HttpMethod.GET, "/api/v1/profiles/{userId}/evaluations");
        assertTrue(mySkills >= 0 && recomputeSkills >= 0 && skillsOf >= 0 && evalsOf >= 0);
        assertTrue(mySkills < skillsOf);
        assertTrue(recomputeSkills < skillsOf);
        assertTrue(mySkills < evalsOf);

        int myInternships = indexOf(policies, HttpMethod.GET, "/api/v1/profiles/me/internships");
        int internshipsOf =
                indexOf(policies, HttpMethod.GET, "/api/v1/profiles/{userId}/internships");
        assertTrue(myInternships >= 0 && internshipsOf >= 0);
        assertTrue(myInternships < internshipsOf);
        assertEquals(
                "/api/v1/profiles/me/internships",
                registry.findMatchingPolicy(HttpMethod.GET, "/api/v1/profiles/me/internships")
                        .orElseThrow()
                        .pattern());
        assertEquals(
                "/api/v1/profiles/{userId}/internships",
                registry.findMatchingPolicy(HttpMethod.GET, "/api/v1/profiles/1/internships")
                        .orElseThrow()
                        .pattern());
    }

    @Test
    @DisplayName("Internship route policies match D5 authorization matrix")
    void internshipPoliciesMatchAuthorizationMatrix() {
        RoutePolicy myInternships =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/profiles/me/internships")
                        .orElseThrow();
        assertEquals(PolicyAccessType.ROLES, myInternships.accessType());
        assertEquals(Set.of("CANDIDATE"), myInternships.allowedRoles());
        assertTrue(myInternships.methodScoped());
        assertTrue(!myInternships.devOnly());

        RoutePolicy internshipsOf =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/profiles/{userId}/internships")
                        .orElseThrow();
        assertEquals(PolicyAccessType.ROLES, internshipsOf.accessType());
        assertEquals(Set.of("CANDIDATE", "HR"), internshipsOf.allowedRoles());
        assertTrue(internshipsOf.methodScoped());
        assertTrue(!internshipsOf.devOnly());

        int internshipsOfIdx =
                indexOf(
                        registry.policies(),
                        HttpMethod.GET,
                        "/api/v1/profiles/{userId}/internships");
        int internshipDetailIdx =
                indexOf(
                        registry.policies(),
                        HttpMethod.GET,
                        "/api/v1/profiles/{userId}/internships/{id}");
        assertTrue(internshipDetailIdx > internshipsOfIdx);

        RoutePolicy internshipDetail =
                registry.findExactPolicy(
                                HttpMethod.GET, "/api/v1/profiles/{userId}/internships/{id}")
                        .orElseThrow();
        assertEquals(PolicyAccessType.ROLES, internshipDetail.accessType());
        assertEquals(Set.of("CANDIDATE", "HR"), internshipDetail.allowedRoles());
        assertTrue(internshipDetail.methodScoped());
        assertTrue(!internshipDetail.devOnly());
        assertEquals(
                "/api/v1/profiles/{userId}/internships/{id}",
                registry.findMatchingPolicy(HttpMethod.GET, "/api/v1/profiles/1/internships/2")
                        .orElseThrow()
                        .pattern());
    }

    @Test
    @DisplayName("D6 role policies match Team Lead decisions")
    void d6PoliciesAreEnforced() {
        RoutePolicy mySkills =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/profiles/me/skills")
                        .orElseThrow();
        assertEquals(Set.of("CANDIDATE"), mySkills.allowedRoles());

        RoutePolicy skillsOf =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/profiles/{userId}/skills")
                        .orElseThrow();
        assertEquals(Set.of("CANDIDATE", "HR"), skillsOf.allowedRoles());

        RoutePolicy jobDetail =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/jobs/{jobId}").orElseThrow();
        assertEquals(PolicyAccessType.AUTHENTICATED_ANY, jobDetail.accessType());

        RoutePolicy targetPositions =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/target-positions").orElseThrow();
        assertEquals(PolicyAccessType.AUTHENTICATED_ANY, targetPositions.accessType());
    }

    @Test
    @DisplayName("UT-01 recruitment route policies enforce candidate and HR RBAC boundaries")
    void ut01RecruitmentPoliciesAreDeclared() {
        List<String> candidateRoutes =
                List.of(
                        "POST /api/v1/jobs/{id}/apply",
                        "GET /api/v1/me/applications",
                        "GET /api/v1/me/applications/{id}",
                        "POST /api/v1/me/applications/{id}/withdraw",
                        "GET /api/v1/me/applications/{id}/cv-snapshot");
        for (String route : candidateRoutes) {
            String[] parts = route.split(" ");
            RoutePolicy policy =
                    registry.findExactPolicy(HttpMethod.valueOf(parts[0]), parts[1]).orElseThrow();
            assertEquals(PolicyAccessType.ROLES, policy.accessType());
            assertEquals(Set.of("CANDIDATE"), policy.allowedRoles());
            assertTrue(policy.methodScoped());
        }

        List<String> hrRoutes =
                List.of(
                        "GET /api/v1/hr/jobs/{jobId}/applications",
                        "GET /api/v1/hr/jobs/{jobId}/applications/{applicationId}",
                        "GET /api/v1/hr/jobs/{jobId}/applications/{applicationId}/cv-snapshot");
        for (String route : hrRoutes) {
            String[] parts = route.split(" ");
            RoutePolicy policy =
                    registry.findExactPolicy(HttpMethod.valueOf(parts[0]), parts[1]).orElseThrow();
            assertEquals(PolicyAccessType.ROLES, policy.accessType());
            assertEquals(Set.of("HR"), policy.allowedRoles());
            assertTrue(policy.methodScoped());
        }

        assertEquals(
                "/api/v1/jobs/{id}/apply",
                registry.findMatchingPolicy(HttpMethod.POST, "/api/v1/jobs/1/apply")
                        .orElseThrow()
                        .pattern());
        assertEquals(
                "/api/v1/hr/jobs/{jobId}/applications/{applicationId}/cv-snapshot",
                registry.findMatchingPolicy(
                                HttpMethod.GET, "/api/v1/hr/jobs/2/applications/1/cv-snapshot")
                        .orElseThrow()
                        .pattern());
    }

    @Test
    @DisplayName("UT-02, Option 1A, and Option 2A route policies enforce strict ordering and RBAC")
    void ut02AndOptionPoliciesAreDeclared() {
        List<RoutePolicy> policies = registry.policies();

        int hrJobs = indexOf(policies, HttpMethod.GET, "/api/v1/hr/jobs");
        int hrJobApps = indexOf(policies, HttpMethod.GET, "/api/v1/hr/jobs/{jobId}/applications");
        assertTrue(hrJobs >= 0 && hrJobApps >= 0);
        assertTrue(
                hrJobs < hrJobApps,
                "Option 1A /api/v1/hr/jobs must appear before /api/v1/hr/jobs/{jobId}/applications");

        RoutePolicy hrJobsPolicy =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/hr/jobs").orElseThrow();
        assertEquals(PolicyAccessType.ROLES, hrJobsPolicy.accessType());
        assertEquals(Set.of("HR"), hrJobsPolicy.allowedRoles());

        RoutePolicy detailPolicy =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/applications/{id}").orElseThrow();
        assertEquals(Set.of("HR", "STAFF"), detailPolicy.allowedRoles());

        RoutePolicy snapshotPolicy =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/applications/{id}/cv-snapshot")
                        .orElseThrow();
        assertEquals(Set.of("HR", "STAFF"), snapshotPolicy.allowedRoles());

        for (String hrMutation :
                List.of(
                        "POST /api/v1/applications/{id}/transition",
                        "POST /api/v1/applications/{id}/rounds",
                        "PUT /api/v1/applications/{id}/rounds/{roundId}")) {
            String[] parts = hrMutation.split(" ");
            RoutePolicy p =
                    registry.findExactPolicy(HttpMethod.valueOf(parts[0]), parts[1]).orElseThrow();
            assertEquals(PolicyAccessType.ROLES, p.accessType());
            assertEquals(Set.of("HR"), p.allowedRoles());
            assertTrue(p.methodScoped());
        }

        RoutePolicy staffApps =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/staff/applications")
                        .orElseThrow();
        assertEquals(PolicyAccessType.ROLES, staffApps.accessType());
        assertEquals(Set.of("STAFF"), staffApps.allowedRoles());
    }

    @Test
    @DisplayName("AI-05 admin route policies enforce ADMIN RBAC boundaries")
    void aiAdminPoliciesAreDeclared() {
        List<String> adminRoutes =
                List.of(
                        "GET /api/v1/admin/ai-config",
                        "PUT /api/v1/admin/ai-config",
                        "GET /api/v1/admin/ai-logs",
                        "GET /api/v1/admin/ai-usage/summary");
        for (String route : adminRoutes) {
            String[] parts = route.split(" ");
            RoutePolicy policy =
                    registry.findExactPolicy(HttpMethod.valueOf(parts[0]), parts[1]).orElseThrow();
            assertEquals(PolicyAccessType.ROLES, policy.accessType());
            assertEquals(Set.of("ADMIN"), policy.allowedRoles());
            assertTrue(policy.methodScoped());
            assertTrue(!policy.devOnly());
        }
    }

    @Test
    @DisplayName("NT-05 STAFF data sync route policies enforce STAFF RBAC boundaries")
    void nt05StaffSyncPoliciesAreDeclared() {
        List<String> staffRoutes =
                List.of(
                        "POST /api/v1/staff/sync/{userId}",
                        "GET /api/v1/staff/sync-runs",
                        "PUT /api/v1/staff/external-records/{id}/override",
                        "GET /api/v1/staff/external-records",
                        "GET /api/v1/staff/sync/candidates");
        for (String route : staffRoutes) {
            String[] parts = route.split(" ");
            RoutePolicy policy =
                    registry.findExactPolicy(HttpMethod.valueOf(parts[0]), parts[1]).orElseThrow();
            assertEquals(PolicyAccessType.ROLES, policy.accessType());
            assertEquals(Set.of("STAFF"), policy.allowedRoles());
            assertTrue(policy.methodScoped());
            assertTrue(!policy.devOnly());
        }
    }

    @Test
    @DisplayName(
            "Round A2 public job routes are PUBLIC, methodScoped=false, devOnly=false, with /facets strictly BEFORE /{jobId}")
    void publicJobPoliciesDeclaredWithFacetsBeforeJobId() {
        List<RoutePolicy> policies = registry.policies();

        int jobsListIdx = indexOf(policies, HttpMethod.GET, "/api/v1/public/jobs");
        int facetsIdx = indexOf(policies, HttpMethod.GET, "/api/v1/public/jobs/facets");
        int jobDetailIdx = indexOf(policies, HttpMethod.GET, "/api/v1/public/jobs/{jobId}");

        assertTrue(jobsListIdx >= 0, "Missing GET /api/v1/public/jobs");
        assertTrue(facetsIdx >= 0, "Missing GET /api/v1/public/jobs/facets");
        assertTrue(jobDetailIdx >= 0, "Missing GET /api/v1/public/jobs/{jobId}");
        assertTrue(
                facetsIdx < jobDetailIdx,
                "/api/v1/public/jobs/facets MUST be declared strictly BEFORE /api/v1/public/jobs/{jobId}");

        for (String path :
                List.of(
                        "/api/v1/public/jobs",
                        "/api/v1/public/jobs/facets",
                        "/api/v1/public/jobs/{jobId}")) {
            RoutePolicy policy = registry.findExactPolicy(HttpMethod.GET, path).orElseThrow();
            assertEquals(PolicyAccessType.PUBLIC, policy.accessType());
            assertTrue(!policy.devOnly());
            assertTrue(!policy.methodScoped());
            assertTrue(!policy.infra());
        }

        assertEquals(
                "/api/v1/public/jobs/facets",
                registry.findMatchingPolicy(HttpMethod.GET, "/api/v1/public/jobs/facets")
                        .orElseThrow()
                        .pattern());
        assertEquals(
                "/api/v1/public/jobs/{jobId}",
                registry.findMatchingPolicy(HttpMethod.GET, "/api/v1/public/jobs/1")
                        .orElseThrow()
                        .pattern());

        RoutePolicy groupedDocsPolicy =
                registry.findMatchingPolicy(HttpMethod.GET, "/api/api-docs/public-jobs")
                        .orElseThrow();
        assertEquals(PolicyAccessType.PUBLIC, groupedDocsPolicy.accessType());
        assertTrue(groupedDocsPolicy.infra());

        RoutePolicy groupedYamlPolicy =
                registry.findMatchingPolicy(HttpMethod.GET, "/api/api-docs.yaml/public-jobs")
                        .orElseThrow();
        assertEquals(PolicyAccessType.PUBLIC, groupedYamlPolicy.accessType());
        assertTrue(groupedYamlPolicy.infra());
    }

    @Test
    @DisplayName(
            "HS-04 CV builder routes restrict to CANDIDATE and public profile QR route is PUBLIC")
    void hs04CvBuilderAndPublicProfilePoliciesAreDeclared() {
        List<String> candidateRoutes =
                List.of(
                        "GET /api/v1/cvs",
                        "POST /api/v1/cvs",
                        "GET /api/v1/cvs/{id}",
                        "PUT /api/v1/cvs/{id}",
                        "DELETE /api/v1/cvs/{id}",
                        "PUT /api/v1/cvs/{id}/sections",
                        "GET /api/v1/cvs/{id}/catalog",
                        "GET /api/v1/cvs/{id}/preview",
                        "GET /api/v1/cvs/{id}/pdf");
        for (String route : candidateRoutes) {
            String[] parts = route.split(" ");
            RoutePolicy policy =
                    registry.findExactPolicy(HttpMethod.valueOf(parts[0]), parts[1]).orElseThrow();
            assertEquals(PolicyAccessType.ROLES, policy.accessType());
            assertEquals(Set.of("CANDIDATE"), policy.allowedRoles());
            assertTrue(policy.methodScoped());
            assertTrue(!policy.devOnly());
        }

        RoutePolicy publicProfilePolicy =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/public/profiles/{publicToken}")
                        .orElseThrow();
        assertEquals(PolicyAccessType.PUBLIC, publicProfilePolicy.accessType());
        assertTrue(publicProfilePolicy.methodScoped());
        assertTrue(!publicProfilePolicy.devOnly());
        assertTrue(!publicProfilePolicy.infra());
    }

    @Test
    @DisplayName(
            "HS-05/HS-06 staff profile review routes restrict exclusively to STAFF and exclude DT-02 routes")
    void hs06StaffProfileReviewPoliciesAreDeclared() {
        List<String> staffRoutes =
                List.of(
                        "GET /api/v1/staff/profile-reviews",
                        "POST /api/v1/staff/profiles/{userId}/approve",
                        "POST /api/v1/staff/profiles/{userId}/reject",
                        "GET /api/v1/staff/profiles/{userId}/preview",
                        "PUT /api/v1/staff/profiles/{userId}/self-declared");
        for (String route : staffRoutes) {
            String[] parts = route.split(" ");
            RoutePolicy policy =
                    registry.findExactPolicy(HttpMethod.valueOf(parts[0]), parts[1]).orElseThrow();
            assertEquals(PolicyAccessType.ROLES, policy.accessType());
            assertEquals(Set.of("STAFF"), policy.allowedRoles());
            assertTrue(policy.methodScoped());
            assertTrue(!policy.devOnly());
        }

        // Verify DT-02 & DT-03 routes are declared exclusively for CANDIDATE.
        List<String> dt02AndDt03Routes =
                List.of(
                        "GET /api/v1/me/course-suggestions",
                        "GET /api/v1/me/enrollments",
                        "POST /api/v1/me/enrollments",
                        "POST /api/v1/me/enrollments/refresh",
                        "POST /api/v1/me/learning-path",
                        "GET /api/v1/me/learning-path");
        for (String route : dt02AndDt03Routes) {
            String[] parts = route.split(" ");
            RoutePolicy policy =
                    registry.findExactPolicy(HttpMethod.valueOf(parts[0]), parts[1]).orElseThrow();
            assertEquals(PolicyAccessType.ROLES, policy.accessType());
            assertEquals(Set.of("CANDIDATE"), policy.allowedRoles());
            assertTrue(policy.methodScoped());
            assertTrue(!policy.devOnly());
        }
    }

    @Test
    @DisplayName("AI-02 CV draft routes restrict exclusively to CANDIDATE")
    void ai02CvDraftPoliciesAreDeclared() {
        List<String> aiCvDraftRoutes =
                List.of(
                        "POST /api/v1/cvs/{id}/ai-write",
                        "GET /api/v1/cvs/{id}/ai-drafts",
                        "POST /api/v1/ai-drafts/{id}/accept",
                        "POST /api/v1/ai-drafts/{id}/discard");
        for (String route : aiCvDraftRoutes) {
            String[] parts = route.split(" ");
            RoutePolicy policy =
                    registry.findExactPolicy(HttpMethod.valueOf(parts[0]), parts[1]).orElseThrow();
            assertEquals(PolicyAccessType.ROLES, policy.accessType());
            assertEquals(Set.of("CANDIDATE"), policy.allowedRoles());
            assertTrue(policy.methodScoped());
            assertTrue(!policy.devOnly());
        }
    }

    @Test
    @DisplayName("AI-03 interview practice routes restrict exclusively to CANDIDATE")
    void ai03InterviewPracticePoliciesAreDeclared() {
        List<String> aiPracticeRoutes =
                List.of(
                        "POST /api/v1/me/interview-practices",
                        "GET /api/v1/me/interview-practices",
                        "GET /api/v1/me/interview-practices/{id}",
                        "POST /api/v1/me/interview-practices/{id}/questions/{qid}/answer",
                        "POST /api/v1/me/interview-practices/{id}/finish");
        for (String route : aiPracticeRoutes) {
            String[] parts = route.split(" ");
            RoutePolicy policy =
                    registry.findExactPolicy(HttpMethod.valueOf(parts[0]), parts[1]).orElseThrow();
            assertEquals(PolicyAccessType.ROLES, policy.accessType());
            assertEquals(Set.of("CANDIDATE"), policy.allowedRoles());
            assertTrue(policy.methodScoped());
            assertTrue(!policy.devOnly());
        }
    }

    @Test
    @DisplayName(
            "UT-04 Kanban board & staff company/job selector policies enforce literal ordering and RBAC")
    void ut04KanbanBoardPoliciesAreOrderedAndDeclared() {
        List<RoutePolicy> policies = registry.policies();

        int staffCompaniesGet = indexOf(policies, HttpMethod.GET, "/api/v1/staff/companies");
        int staffCompanyDetailGet =
                indexOf(policies, HttpMethod.GET, "/api/v1/staff/companies/{id}");
        int staffCompanyJobsGet =
                indexOf(policies, HttpMethod.GET, "/api/v1/staff/companies/{id}/jobs");
        int staffHrAccountsPost =
                indexOf(policies, HttpMethod.POST, "/api/v1/staff/companies/{id}/hr-accounts");
        int staffHrLockPost =
                indexOf(policies, HttpMethod.POST, "/api/v1/staff/hr-accounts/{id}/lock");
        int staffHrUnlockPost =
                indexOf(policies, HttpMethod.POST, "/api/v1/staff/hr-accounts/{id}/unlock");
        assertTrue(staffCompaniesGet >= 0);
        assertTrue(staffCompanyDetailGet >= 0);
        assertTrue(staffCompanyJobsGet >= 0);
        assertTrue(staffHrAccountsPost >= 0);
        assertTrue(staffHrLockPost >= 0);
        assertTrue(staffHrUnlockPost >= 0);
        assertTrue(
                staffCompaniesGet < staffCompanyDetailGet,
                "Literal GET /api/v1/staff/companies must precede /api/v1/staff/companies/{id}");
        assertTrue(
                staffCompaniesGet < staffCompanyJobsGet,
                "Literal GET /api/v1/staff/companies must precede /api/v1/staff/companies/{id}/jobs");
        assertTrue(
                staffCompaniesGet < staffHrAccountsPost,
                "Literal GET /api/v1/staff/companies must precede /api/v1/staff/companies/{id}/hr-accounts");

        for (RoutePolicy policy :
                List.of(
                        registry.findExactPolicy(HttpMethod.GET, "/api/v1/staff/companies/{id}")
                                .orElseThrow(),
                        registry.findExactPolicy(
                                        HttpMethod.POST, "/api/v1/staff/hr-accounts/{id}/lock")
                                .orElseThrow(),
                        registry.findExactPolicy(
                                        HttpMethod.POST, "/api/v1/staff/hr-accounts/{id}/unlock")
                                .orElseThrow())) {
            assertEquals(PolicyAccessType.ROLES, policy.accessType());
            assertEquals(Set.of("STAFF"), policy.allowedRoles());
            assertTrue(policy.methodScoped());
            assertTrue(!policy.devOnly());
        }

        RoutePolicy companiesPolicy =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/staff/companies").orElseThrow();
        assertEquals(PolicyAccessType.ROLES, companiesPolicy.accessType());
        assertEquals(Set.of("STAFF"), companiesPolicy.allowedRoles());
        assertTrue(companiesPolicy.methodScoped());

        RoutePolicy companyJobsPolicy =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/staff/companies/{id}/jobs")
                        .orElseThrow();
        assertEquals(PolicyAccessType.ROLES, companyJobsPolicy.accessType());
        assertEquals(Set.of("STAFF"), companyJobsPolicy.allowedRoles());
        assertTrue(companyJobsPolicy.methodScoped());

        RoutePolicy boardPolicy =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/jobs/{id}/board").orElseThrow();
        assertEquals(PolicyAccessType.ROLES, boardPolicy.accessType());
        assertEquals(Set.of("HR", "STAFF"), boardPolicy.allowedRoles());
        assertTrue(boardPolicy.methodScoped());
        assertEquals(
                "/api/v1/jobs/{id}/board",
                registry.findMatchingPolicy(HttpMethod.GET, "/api/v1/jobs/2/board")
                        .orElseThrow()
                        .pattern());
    }

    @Test
    @DisplayName("TT-02 internship placement and company interns policies enforce order and RBAC")
    void tt02InternshipPlacementPoliciesEnforceOrderAndRbac() {
        List<RoutePolicy> policies = registry.policies();

        int meInternsIdx = indexOf(policies, HttpMethod.GET, "/api/v1/companies/me/interns");
        int meInternDetailIdx =
                indexOf(policies, HttpMethod.GET, "/api/v1/companies/me/interns/{userId}");
        int companiesByIdIdx = indexOf(policies, HttpMethod.GET, "/api/v1/companies/{id}");
        assertTrue(meInternsIdx >= 0 && meInternDetailIdx >= 0 && companiesByIdIdx >= 0);
        assertTrue(
                meInternsIdx < meInternDetailIdx,
                "/api/v1/companies/me/interns MUST precede /api/v1/companies/me/interns/{userId}");
        assertTrue(
                meInternDetailIdx < companiesByIdIdx,
                "/api/v1/companies/me/interns/{userId} MUST precede /api/v1/companies/{id}");
        assertEquals(
                "/api/v1/companies/me/interns",
                registry.findMatchingPolicy(HttpMethod.GET, "/api/v1/companies/me/interns")
                        .orElseThrow()
                        .pattern());
        assertEquals(
                "/api/v1/companies/me/interns/{userId}",
                registry.findMatchingPolicy(HttpMethod.GET, "/api/v1/companies/me/interns/3")
                        .orElseThrow()
                        .pattern());

        RoutePolicy internsPolicy =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/companies/me/interns")
                        .orElseThrow();
        assertEquals(PolicyAccessType.ROLES, internsPolicy.accessType());
        assertEquals(Set.of("HR"), internsPolicy.allowedRoles());
        assertTrue(internsPolicy.methodScoped());

        RoutePolicy internDetailPolicy =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/companies/me/interns/{userId}")
                        .orElseThrow();
        assertEquals(PolicyAccessType.ROLES, internDetailPolicy.accessType());
        assertEquals(Set.of("HR"), internDetailPolicy.allowedRoles());
        assertTrue(internDetailPolicy.methodScoped());

        for (String staffRoute :
                List.of(
                        "GET /api/v1/staff/internship-demands",
                        "POST /api/v1/staff/internship-placements",
                        "POST /api/v1/staff/internship-placements/{id}/cancel")) {
            String[] parts = staffRoute.split(" ");
            RoutePolicy policy =
                    registry.findExactPolicy(HttpMethod.valueOf(parts[0]), parts[1]).orElseThrow();
            assertEquals(PolicyAccessType.ROLES, policy.accessType());
            assertEquals(Set.of("STAFF"), policy.allowedRoles());
            assertTrue(policy.methodScoped());
        }
    }

    @Test
    @DisplayName("TT-04 PM mentor evaluation link public routes preserve 405 semantics")
    void tt04EvaluationLinkPoliciesAreDeclared() {
        List<RoutePolicy> policies = registry.policies();
        int createIdx =
                indexOf(policies, HttpMethod.POST, "/api/v1/integrations/pm/evaluation-links");
        int resolveIdx = indexOf(policies, HttpMethod.GET, "/api/v1/evaluate/{token}");
        assertTrue(createIdx >= 0 && resolveIdx >= 0);

        RoutePolicy createPolicy =
                registry.findExactPolicy(
                                HttpMethod.POST, "/api/v1/integrations/pm/evaluation-links")
                        .orElseThrow();
        assertEquals(PolicyAccessType.PUBLIC, createPolicy.accessType());
        assertTrue(!createPolicy.methodScoped());
        assertTrue(!createPolicy.devOnly());
        assertTrue(!createPolicy.infra());

        RoutePolicy resolvePolicy =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/evaluate/{token}").orElseThrow();
        assertEquals(PolicyAccessType.PUBLIC, resolvePolicy.accessType());
        assertTrue(!resolvePolicy.methodScoped());
        assertTrue(!resolvePolicy.devOnly());
        assertTrue(!resolvePolicy.infra());
    }

    @Test
    @DisplayName(
            "DN-02 routes enforce AUTHENTICATED_ANY for skills and ROLE_HR before /companies/{id}")
    void dn02RoutesAreDeclaredInOrder() {
        List<RoutePolicy> policies = registry.policies();

        RoutePolicy skillsPolicy =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/skills").orElseThrow();
        assertEquals(PolicyAccessType.AUTHENTICATED_ANY, skillsPolicy.accessType());
        assertTrue(skillsPolicy.methodScoped());

        int companyJobsIdx = indexOf(policies, HttpMethod.GET, "/api/v1/companies/me/jobs");
        int companyByIdIdx = indexOf(policies, HttpMethod.GET, "/api/v1/companies/{id}");
        assertTrue(companyJobsIdx >= 0 && companyByIdIdx >= 0);
        assertTrue(companyJobsIdx < companyByIdIdx);
        assertEquals(
                "/api/v1/companies/me/jobs",
                registry.findMatchingPolicy(HttpMethod.GET, "/api/v1/companies/me/jobs")
                        .orElseThrow()
                        .pattern());

        for (RoutePolicy policy :
                List.of(
                        registry.findExactPolicy(HttpMethod.POST, "/api/v1/jobs").orElseThrow(),
                        registry.findExactPolicy(HttpMethod.PUT, "/api/v1/jobs/{jobId}")
                                .orElseThrow(),
                        registry.findExactPolicy(HttpMethod.PUT, "/api/v1/jobs/{jobId}/skills")
                                .orElseThrow(),
                        registry.findExactPolicy(HttpMethod.GET, "/api/v1/companies/me/jobs")
                                .orElseThrow(),
                        registry.findExactPolicy(HttpMethod.POST, "/api/v1/jobs/{jobId}/submit")
                                .orElseThrow(),
                        registry.findExactPolicy(HttpMethod.POST, "/api/v1/jobs/{jobId}/close")
                                .orElseThrow())) {
            assertEquals(PolicyAccessType.ROLES, policy.accessType());
            assertEquals(Set.of("HR"), policy.allowedRoles());
            assertTrue(policy.methodScoped());
            assertTrue(!policy.devOnly());
        }
    }

    @Test
    @DisplayName("DN-06 job match routes order literal /match/me strictly before /match/{userId}")
    void dn06JobMatchPoliciesOrderedAndDeclared() {
        List<RoutePolicy> policies = registry.policies();
        int matchMeIdx = indexOf(policies, HttpMethod.GET, "/api/v1/jobs/{id}/match/me");
        int matchUserIdx = indexOf(policies, HttpMethod.GET, "/api/v1/jobs/{id}/match/{userId}");
        assertTrue(matchMeIdx >= 0 && matchUserIdx >= 0);
        assertTrue(
                matchMeIdx < matchUserIdx,
                "/api/v1/jobs/{id}/match/me MUST precede /api/v1/jobs/{id}/match/{userId}");

        RoutePolicy matchMePolicy =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/jobs/{id}/match/me")
                        .orElseThrow();
        assertEquals(PolicyAccessType.ROLES, matchMePolicy.accessType());
        assertEquals(Set.of("CANDIDATE"), matchMePolicy.allowedRoles());
        assertTrue(matchMePolicy.methodScoped());
        assertTrue(!matchMePolicy.devOnly());
        assertEquals(
                "/api/v1/jobs/{id}/match/me",
                registry.findMatchingPolicy(HttpMethod.GET, "/api/v1/jobs/1/match/me")
                        .orElseThrow()
                        .pattern());

        RoutePolicy matchUserPolicy =
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/jobs/{id}/match/{userId}")
                        .orElseThrow();
        assertEquals(PolicyAccessType.ROLES, matchUserPolicy.accessType());
        assertEquals(Set.of("HR", "STAFF"), matchUserPolicy.allowedRoles());
        assertTrue(matchUserPolicy.methodScoped());
        assertTrue(!matchUserPolicy.devOnly());
        assertEquals(
                "/api/v1/jobs/{id}/match/{userId}",
                registry.findMatchingPolicy(HttpMethod.GET, "/api/v1/jobs/1/match/2")
                        .orElseThrow()
                        .pattern());
    }

    @Test
    @DisplayName(
            "DN-03 HR sourcing, shortlist, invitation, and candidate invitation policies enforce order and RBAC")
    void dn03SourcingAndInvitationPoliciesDeclaredInOrder() {
        List<RoutePolicy> policies = registry.policies();
        int jobsSummaryIdx = indexOf(policies, HttpMethod.GET, "/api/v1/companies/me/jobs/summary");
        int companyByIdIdx = indexOf(policies, HttpMethod.GET, "/api/v1/companies/{id}");
        assertTrue(jobsSummaryIdx >= 0 && companyByIdIdx >= 0);
        assertTrue(
                jobsSummaryIdx < companyByIdIdx,
                "/api/v1/companies/me/jobs/summary MUST precede /api/v1/companies/{id}");
        assertEquals(
                "/api/v1/companies/me/jobs/summary",
                registry.findMatchingPolicy(HttpMethod.GET, "/api/v1/companies/me/jobs/summary")
                        .orElseThrow()
                        .pattern());

        for (String hrRoute :
                List.of(
                        "GET /api/v1/companies/me/jobs/summary",
                        "GET /api/v1/jobs/{id}/candidates",
                        "GET /api/v1/jobs/{id}/shortlist",
                        "POST /api/v1/jobs/{id}/shortlist/{userId}",
                        "DELETE /api/v1/jobs/{id}/shortlist/{userId}",
                        "POST /api/v1/jobs/{id}/invite/{userId}")) {
            String[] parts = hrRoute.split(" ");
            RoutePolicy policy =
                    registry.findExactPolicy(HttpMethod.valueOf(parts[0]), parts[1]).orElseThrow();
            assertEquals(PolicyAccessType.ROLES, policy.accessType());
            assertEquals(Set.of("HR"), policy.allowedRoles());
            assertTrue(policy.methodScoped());
            assertTrue(!policy.devOnly());
        }

        for (String candRoute :
                List.of("GET /api/v1/me/invitations", "POST /api/v1/me/invitations/{id}/decline")) {
            String[] parts = candRoute.split(" ");
            RoutePolicy policy =
                    registry.findExactPolicy(HttpMethod.valueOf(parts[0]), parts[1]).orElseThrow();
            assertEquals(PolicyAccessType.ROLES, policy.accessType());
            assertEquals(Set.of("CANDIDATE"), policy.allowedRoles());
            assertTrue(policy.methodScoped());
            assertTrue(!policy.devOnly());
        }
    }

    @Test
    @DisplayName("UT-03 contact protection route policies enforce strict RBAC and ordering")
    void ut03ContactProtectionPoliciesAreDeclared() {
        List<RoutePolicy> policies = registry.policies();
        int candidatesList = indexOf(policies, HttpMethod.GET, "/api/v1/candidates");
        int candidateDetail = indexOf(policies, HttpMethod.GET, "/api/v1/candidates/{userId}");
        int myLogs = indexOf(policies, HttpMethod.GET, "/api/v1/me/contact-access-logs");
        assertTrue(candidatesList >= 0 && candidateDetail >= 0 && myLogs >= 0);
        assertTrue(candidatesList < candidateDetail);

        assertEquals(
                Set.of("CANDIDATE"),
                registry.findExactPolicy(HttpMethod.GET, "/api/v1/me/contact-access-logs")
                        .orElseThrow()
                        .allowedRoles());

        for (String hrRoute :
                List.of(
                        "GET /api/v1/candidates",
                        "GET /api/v1/candidates/{userId}",
                        "POST /api/v1/candidates/{userId}/contact-requests",
                        "GET /api/v1/candidates/{userId}/contact")) {
            String[] parts = hrRoute.split(" ");
            RoutePolicy policy =
                    registry.findExactPolicy(HttpMethod.valueOf(parts[0]), parts[1]).orElseThrow();
            assertEquals(PolicyAccessType.ROLES, policy.accessType());
            assertEquals(Set.of("HR"), policy.allowedRoles());
            assertTrue(policy.methodScoped());
        }

        for (String staffRoute :
                List.of(
                        "GET /api/v1/staff/contact-requests",
                        "POST /api/v1/staff/contact-requests/{id}/approve",
                        "POST /api/v1/staff/contact-requests/{id}/reject",
                        "GET /api/v1/staff/contact-access-logs")) {
            String[] parts = staffRoute.split(" ");
            RoutePolicy policy =
                    registry.findExactPolicy(HttpMethod.valueOf(parts[0]), parts[1]).orElseThrow();
            assertEquals(PolicyAccessType.ROLES, policy.accessType());
            assertEquals(Set.of("STAFF"), policy.allowedRoles());
            assertTrue(policy.methodScoped());
        }
    }

    @Test
    @DisplayName("UT-05 recruitment report route policies allow HR and STAFF")
    void ut05RecruitmentReportPoliciesEnforceHrAndStaffAccess() {
        int exportIdx =
                indexOf(registry.policies(), HttpMethod.GET, "/api/v1/reports/recruitment/export");
        int reportIdx = indexOf(registry.policies(), HttpMethod.GET, "/api/v1/reports/recruitment");
        assertTrue(exportIdx >= 0 && reportIdx >= 0);

        for (String route :
                List.of("/api/v1/reports/recruitment", "/api/v1/reports/recruitment/export")) {
            RoutePolicy policy = registry.findExactPolicy(HttpMethod.GET, route).orElseThrow();
            assertEquals(PolicyAccessType.ROLES, policy.accessType());
            assertEquals(Set.of("HR", "STAFF"), policy.allowedRoles());
            assertTrue(policy.methodScoped());
        }
    }

    @Test
    @DisplayName("AI-04 conversation routes enforce CANDIDATE access and SSE stream policy")
    void ai04ConversationRoutesEnforceCandidateAccess() {
        for (String spec :
                List.of(
                        "GET /api/v1/me/conversations",
                        "POST /api/v1/me/conversations",
                        "GET /api/v1/me/conversations/{id}/messages",
                        "POST /api/v1/me/conversations/{id}/messages",
                        "POST /api/v1/me/conversations/{id}/messages/stream")) {
            String[] parts = spec.split(" ");
            RoutePolicy policy =
                    registry.findExactPolicy(HttpMethod.valueOf(parts[0]), parts[1]).orElseThrow();
            assertEquals(PolicyAccessType.ROLES, policy.accessType());
            assertEquals(Set.of("CANDIDATE"), policy.allowedRoles());
            assertTrue(policy.methodScoped());
        }
    }

    @Test
    @DisplayName("RoutePolicy constructor rejects invalid role configurations")
    void rejectsInvalidRolePolicies() {
        assertThrows(
                IllegalArgumentException.class,
                () ->
                        new RoutePolicy(
                                HttpMethod.GET,
                                "/api/v1/bad",
                                PolicyAccessType.ROLES,
                                Set.of(),
                                false,
                                true,
                                false,
                                "missing roles"));
        assertThrows(
                IllegalArgumentException.class,
                () ->
                        new RoutePolicy(
                                HttpMethod.GET,
                                "/api/v1/bad",
                                PolicyAccessType.ROLES,
                                Set.of("SUPERUSER"),
                                false,
                                true,
                                false,
                                "unknown role"));
        assertThrows(
                IllegalArgumentException.class,
                () ->
                        new RoutePolicy(
                                HttpMethod.GET,
                                "/api/v1/bad",
                                PolicyAccessType.PUBLIC,
                                Set.of("ADMIN"),
                                false,
                                true,
                                false,
                                "public with roles"));
    }

    private static int indexOf(List<RoutePolicy> policies, HttpMethod method, String pattern) {
        for (int i = 0; i < policies.size(); i++) {
            RoutePolicy p = policies.get(i);
            if (method.equals(p.method()) && pattern.equals(p.pattern())) {
                return i;
            }
        }
        return -1;
    }
}
