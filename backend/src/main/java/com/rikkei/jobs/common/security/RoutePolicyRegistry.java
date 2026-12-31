package com.rikkei.jobs.common.security;

import java.util.List;
import java.util.Optional;
import org.springframework.http.HttpMethod;
import org.springframework.http.server.PathContainer;
import org.springframework.stereotype.Component;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;

/**
 * Single declarative source of truth for {@code route -> allowed roles} across the application.
 *
 * <p>Ordering invariant: specific literal routes (such as {@code /me}) MUST appear before
 * parameterized sibling routes (such as {@code /{id}} or {@code /{userId}}). {@link SecurityConfig}
 * consumes this registry in order and ends with {@code .anyRequest().denyAll()}.
 */
@Component
public class RoutePolicyRegistry {

    private static final List<RoutePolicy> POLICIES =
            List.of(
                    // 1. Public Auth & Health / Error Infra
                    RoutePolicy.publicRoute(
                            HttpMethod.POST,
                            "/api/v1/auth/sso",
                            false,
                            true,
                            false,
                            "Public LMS SSO ticket exchange"),
                    RoutePolicy.publicRoute(
                            HttpMethod.POST,
                            "/api/v1/auth/login",
                            false,
                            true,
                            false,
                            "Public email/password login"),
                    RoutePolicy.publicRoute(
                            HttpMethod.POST,
                            "/api/v1/auth/forgot-password",
                            false,
                            false,
                            false,
                            "Public forgot-password (methodScoped=false preserves 405 on GET)"),
                    RoutePolicy.publicRoute(
                            HttpMethod.POST,
                            "/api/v1/auth/reset-password",
                            false,
                            true,
                            false,
                            "Public password reset by token"),
                    RoutePolicy.publicRoute(
                            HttpMethod.GET,
                            "/api/v1/health",
                            false,
                            false,
                            false,
                            "Public health check (methodScoped=false preserves 405 on POST/PUT/DELETE)"),
                    RoutePolicy.publicRoute(
                            HttpMethod.GET,
                            "/actuator/health",
                            false,
                            true,
                            true,
                            "Public minimal Actuator health endpoint"),
                    RoutePolicy.publicWildcard("/error", false, "Spring Boot error dispatch"),
                    RoutePolicy.publicRoute(
                            HttpMethod.GET,
                            "/api/v1/public/profiles/{publicToken}",
                            false,
                            true,
                            false,
                            "HS-04 QR landing page: public, verified data only"),

                    // 1b. Public Job Search (literal /facets strictly BEFORE /{jobId})
                    RoutePolicy.publicRoute(
                            HttpMethod.GET,
                            "/api/v1/public/jobs",
                            false,
                            false,
                            false,
                            "Public paginated job search (methodScoped=false preserves 405)"),
                    RoutePolicy.publicRoute(
                            HttpMethod.GET,
                            "/api/v1/public/jobs/facets",
                            false,
                            false,
                            false,
                            "Public open-job location and skill facets (declared BEFORE /{jobId}; methodScoped=false preserves 405)"),
                    RoutePolicy.publicRoute(
                            HttpMethod.GET,
                            "/api/v1/public/jobs/{jobId}",
                            false,
                            false,
                            false,
                            "Public approved non-expired job detail (methodScoped=false preserves 405)"),

                    // 1c. PM Mentor Evaluation Links (TT-04; methodScoped=false preserves 405)
                    RoutePolicy.publicRoute(
                            HttpMethod.POST,
                            "/api/v1/integrations/pm/evaluation-links",
                            false,
                            false,
                            false,
                            "LMS-PM evaluation link creation; controller validates X-Service-Key (methodScoped=false preserves 405)"),
                    RoutePolicy.publicRoute(
                            HttpMethod.GET,
                            "/api/v1/evaluate/{token}",
                            false,
                            false,
                            false,
                            "Public one-time entry point for mentor evaluation link (methodScoped=false preserves 405)"),

                    // 2. OpenAPI & Swagger UI (dev serves docs; prod disables springdoc so paths
                    // fall through to DispatcherServlet -> 404 NOT_FOUND)
                    RoutePolicy.publicRoute(
                            HttpMethod.GET,
                            "/api/docs",
                            false,
                            true,
                            true,
                            "Swagger UI entry under /api prefix"),
                    RoutePolicy.publicWildcard(
                            "/api/swagger-ui/**",
                            false,
                            "Swagger UI static assets under /api prefix"),
                    RoutePolicy.publicRoute(
                            HttpMethod.GET,
                            "/api/api-docs",
                            false,
                            true,
                            true,
                            "OpenAPI JSON spec under /api prefix"),
                    RoutePolicy.publicRoute(
                            HttpMethod.GET,
                            "/api/api-docs.yaml",
                            false,
                            true,
                            true,
                            "OpenAPI YAML spec under /api prefix"),
                    RoutePolicy.publicWildcard(
                            "/api/api-docs.yaml/**",
                            false,
                            "OpenAPI grouped YAML specs under /api prefix"),
                    RoutePolicy.publicWildcard(
                            "/api/api-docs/**",
                            false,
                            "OpenAPI swagger-config and sub-resources under /api prefix"),
                    RoutePolicy.publicRoute(
                            HttpMethod.GET,
                            "/swagger-ui.html",
                            false,
                            true,
                            true,
                            "Legacy Swagger UI redirect on :8080"),
                    RoutePolicy.publicRoute(
                            HttpMethod.GET,
                            "/swagger-ui/index.html",
                            false,
                            true,
                            true,
                            "Legacy Swagger UI index redirect on :8080"),
                    RoutePolicy.publicWildcard(
                            "/swagger-ui/**", false, "Legacy Swagger UI assets/redirect on :8080"),
                    RoutePolicy.publicRoute(
                            HttpMethod.GET,
                            "/api-docs",
                            false,
                            true,
                            true,
                            "Legacy OpenAPI JSON spec on :8080"),
                    RoutePolicy.publicRoute(
                            HttpMethod.GET,
                            "/api-docs.yaml",
                            false,
                            true,
                            true,
                            "Legacy OpenAPI YAML spec on :8080"),
                    RoutePolicy.publicRoute(
                            HttpMethod.GET,
                            "/api-docs/swagger-config",
                            false,
                            true,
                            true,
                            "Legacy Swagger UI config JSON on :8080"),
                    RoutePolicy.publicWildcard(
                            "/api-docs/**", false, "Legacy OpenAPI sub-resources on :8080"),
                    RoutePolicy.publicWildcard(
                            "/v3/api-docs/**", false, "Default Springdoc v3 OpenAPI paths"),

                    // 3. Dev-only TestErrorController (blocked in non-dev via denyAll -> 401/403)
                    RoutePolicy.publicRoute(
                            HttpMethod.POST,
                            "/api/v1/test/validation",
                            true,
                            true,
                            false,
                            "Dev-only error handling test probe"),
                    RoutePolicy.publicRoute(
                            HttpMethod.GET,
                            "/api/v1/test/not-found",
                            true,
                            true,
                            false,
                            "Dev-only error handling test probe"),
                    RoutePolicy.publicRoute(
                            HttpMethod.POST,
                            "/api/v1/test/conflict",
                            true,
                            true,
                            false,
                            "Dev-only error handling test probe"),
                    RoutePolicy.publicRoute(
                            HttpMethod.GET,
                            "/api/v1/test/rate-limit",
                            true,
                            true,
                            false,
                            "Dev-only error handling test probe"),
                    RoutePolicy.publicRoute(
                            HttpMethod.GET,
                            "/api/v1/test/external-unavailable",
                            true,
                            true,
                            false,
                            "Dev-only error handling test probe"),
                    RoutePolicy.publicRoute(
                            HttpMethod.GET,
                            "/api/v1/test/external/courses",
                            true,
                            true,
                            false,
                            "Dev-only external mock test probe"),
                    RoutePolicy.publicRoute(
                            HttpMethod.POST,
                            "/api/v1/test/external/verify-ticket",
                            true,
                            true,
                            false,
                            "Dev-only external mock test probe"),

                    // AI-05 administration
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/admin/ai-config",
                            true,
                            "Read AI settings",
                            "ADMIN"),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/admin/ai-config",
                            true,
                            "Update AI settings",
                            "ADMIN"),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/admin/ai-logs",
                            true,
                            "Read masked AI audit",
                            "ADMIN"),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/admin/ai-usage/summary",
                            true,
                            "Read AI usage",
                            "ADMIN"),

                    // 4. Authenticated Any (all 5 roles)
                    RoutePolicy.authenticatedAny(
                            HttpMethod.POST,
                            "/api/v1/auth/change-password",
                            "Self-service password change (ALLOW_LIST in MustChangePasswordFilter)"),
                    RoutePolicy.authenticatedAny(
                            HttpMethod.GET,
                            "/api/v1/auth/me",
                            "Current authenticated user profile (ALLOW_LIST in MustChangePasswordFilter)"),
                    RoutePolicy.authenticatedAny(
                            HttpMethod.GET,
                            "/api/v1/target-positions",
                            "authenticated-any (D6): reference target position catalog readable by all authenticated roles"),
                    RoutePolicy.authenticatedAny(
                            HttpMethod.GET,
                            "/api/v1/skills",
                            "authenticated-any (D6): standard skill catalog readable by all authenticated roles (DN-02)"),
                    RoutePolicy.authenticatedAny(
                            HttpMethod.GET,
                            "/api/v1/jobs/{jobId}",
                            "authenticated-any (D6): approved, non-expired JD readable by all authenticated roles; owning HR reads own-company JDs in any status (DN-02)"),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/jobs/{id}/match/me",
                            true,
                            "DN-06: candidate reads personal 70/30 skill match score for an open public JD",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/jobs/{id}/match/{userId}",
                            true,
                            "DN-06: owning HR (public or applicant only) and STAFF inspect candidate 70/30 skill match score for a JD",
                            OwnershipGuard.ROLE_HR,
                            OwnershipGuard.ROLE_STAFF),

                    // 5. Candidate Profile & Gap Analysis & AI Recommendations (literal /me BEFORE
                    // parameterized /{userId})
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/profiles/me",
                            true,
                            "HS-02: candidate reads own profile (bootstraps from LMS)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/profiles/me",
                            true,
                            "HS-02: candidate updates own editable profile fields",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/profiles/me/educations",
                            true,
                            "HS-02: candidate reads own education history",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/profiles/me/educations",
                            true,
                            "HS-02: candidate adds an education entry",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/profiles/me/educations/{id}",
                            true,
                            "HS-02: candidate updates an owned education entry",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.DELETE,
                            "/api/v1/profiles/me/educations/{id}",
                            true,
                            "HS-02: candidate deletes an owned education entry",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/profiles/me/certificates",
                            true,
                            "HS-02: candidate reads own certificates",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/profiles/me/certificates",
                            true,
                            "HS-02: candidate adds a certificate",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/profiles/me/certificates/{id}",
                            true,
                            "HS-02: candidate updates an owned certificate",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.DELETE,
                            "/api/v1/profiles/me/certificates/{id}",
                            true,
                            "HS-02: candidate deletes an owned certificate",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/profiles/me/self-skills",
                            true,
                            "HS-02: candidate replaces own self-declared skills",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/profiles/me/visibility",
                            true,
                            "HS-05: candidate reads own publication state",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/profiles/me/publish",
                            true,
                            "HS-05: candidate submits own profile for review (requires consent)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/profiles/me/withdraw",
                            true,
                            "HS-05: candidate withdraws own publication immediately",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/profiles/me/review-history",
                            true,
                            "HS-05: candidate reads own review history",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/staff/profile-reviews",
                            true,
                            "HS-05/HS-06: staff reads the pending review queue",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/staff/profiles/{userId}/approve",
                            true,
                            "HS-05: staff approves a pending profile",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/staff/profiles/{userId}/reject",
                            true,
                            "HS-05: staff rejects a pending profile with a reason",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/staff/profiles/{userId}/preview",
                            true,
                            "HS-06: staff previews a profile exactly as recruiters see it (contacts masked)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/staff/profiles/{userId}/self-declared",
                            true,
                            "HS-06: staff corrects self-declared fields with a mandatory reason",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/profiles/me/portfolio",
                            true,
                            "HS-03: candidate reads own portfolio including hidden projects",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/profiles/me/portfolio",
                            true,
                            "HS-03: candidate adds a personal portfolio project",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/profiles/me/portfolio/order",
                            true,
                            "HS-03: candidate reorders own portfolio projects",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/profiles/me/portfolio/{id}",
                            true,
                            "HS-03: candidate updates an owned portfolio project",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.DELETE,
                            "/api/v1/profiles/me/portfolio/{id}",
                            true,
                            "HS-03: candidate deletes an owned PERSONAL portfolio project",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/profiles/me/portfolio/{id}/media",
                            true,
                            "HS-03: candidate uploads a project image (max 6 per project)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/profiles/me/portfolio/{id}/media/order",
                            true,
                            "HS-03: candidate reorders images of an owned project",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.DELETE,
                            "/api/v1/profiles/me/portfolio/{id}/media/{mediaId}",
                            true,
                            "HS-03: candidate deletes an image from an owned project",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/profiles/{userId}/portfolio",
                            true,
                            "HS-03: CANDIDATE (own only -> else 404) and HR (public, visible only)",
                            OwnershipGuard.ROLE_CANDIDATE,
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/files",
                            true,
                            "HS-02: candidate uploads a PDF/JPG/PNG file (max 5 MB)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/files/{id}",
                            true,
                            "HS-02: owner downloads own file; HR only for public profiles (else 404)",
                            OwnershipGuard.ROLE_CANDIDATE,
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/profiles/me/skills",
                            true,
                            "D6 Group A: self-service candidate skill profile",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/profiles/me/skills/recompute",
                            true,
                            "D6 Group A: self-service skill score recomputation",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/profiles/me/competency",
                            true,
                            "DG-03: candidate reads own overall competency score",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/profiles/{userId}/competency",
                            true,
                            "DG-03: CANDIDATE (own only -> else 404) and HR (public only -> else 404)",
                            OwnershipGuard.ROLE_CANDIDATE,
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/profiles/{userId}/skills",
                            true,
                            "D6 Group C: CANDIDATE (own only -> else 404) and HR (public only -> else 404)",
                            OwnershipGuard.ROLE_CANDIDATE,
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/profiles/{userId}/evaluations",
                            true,
                            "CANDIDATE (own only -> else 404) and HR (public only -> else 404)",
                            OwnershipGuard.ROLE_CANDIDATE,
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/profiles/{userId}/badges",
                            true,
                            "CANDIDATE (own only -> else 404) and HR (public only -> else 404): view verified badges",
                            OwnershipGuard.ROLE_CANDIDATE,
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/profiles/me/internships",
                            true,
                            "Candidate reads own internship history",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/profiles/{userId}/internships",
                            true,
                            "CANDIDATE (own only -> else 404) and HR (public only -> else 404)",
                            OwnershipGuard.ROLE_CANDIDATE,
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/profiles/{userId}/internships/{id}",
                            true,
                            "CANDIDATE (own only -> else 404) and HR (public only -> else 404): view one internship batch",
                            OwnershipGuard.ROLE_CANDIDATE,
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/me/target",
                            true,
                            "D6 Group A: candidate selects personal target position or JD",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/target",
                            true,
                            "D6 Group A: candidate reads personal target position or JD",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/gap-analysis",
                            true,
                            "D6 Group A: candidate runs personal skill gap analysis",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/job-recommendations",
                            true,
                            "Candidate reads personal AI job recommendations",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/self-assessment/template",
                            true,
                            "Candidate retrieves the self-assessment template",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/me/self-assessments",
                            true,
                            "Candidate submits a self-assessment",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/skill-comparison",
                            true,
                            "Candidate retrieves self-assessment and verified skill score comparison",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/course-suggestions",
                            true,
                            "DT-02: candidate reads supplementary LMS course suggestions for the gap",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/enrollments",
                            true,
                            "DT-02: candidate reads personal LMS enrollments",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/me/enrollments",
                            true,
                            "DT-02: candidate enrolls in a suggested LMS course",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/me/enrollments/refresh",
                            true,
                            "DT-02: candidate refreshes LMS enrollment progress",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/me/learning-path",
                            true,
                            "DT-03: candidate generates the supplementary learning path",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/learning-path",
                            true,
                            "DT-03: candidate reads the supplementary learning path and progress",
                            OwnershipGuard.ROLE_CANDIDATE),

                    // 6. Mentor Evaluation
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/evaluations",
                            true,
                            "Mentor creates candidate evaluation draft",
                            OwnershipGuard.ROLE_MENTOR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/evaluations/{id}",
                            true,
                            "Mentor retrieves own evaluation details (OwnershipGuard 404)",
                            OwnershipGuard.ROLE_MENTOR),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/evaluations/{id}",
                            true,
                            "Mentor updates own evaluation draft (OwnershipGuard 404)",
                            OwnershipGuard.ROLE_MENTOR),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/evaluations/{id}/submit",
                            true,
                            "Mentor submits own evaluation (OwnershipGuard 404)",
                            OwnershipGuard.ROLE_MENTOR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/evaluation-templates",
                            true,
                            "Mentor queries active evaluation templates",
                            OwnershipGuard.ROLE_MENTOR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/mentor/evaluation-tasks",
                            true,
                            "Mentor retrieves internship and interview evaluation tasks",
                            OwnershipGuard.ROLE_MENTOR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/mentor/evaluation-tasks/candidate-summary",
                            true,
                            "Mentor retrieves assigned candidate skill summary and internship tasks",
                            OwnershipGuard.ROLE_MENTOR),

                    // 7. Staff & Company (literal /me and /me/logo BEFORE parameterized /{id})
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/staff/companies",
                            true,
                            "Staff lists paginated companies with search/status filters and counts (UT-04 / DN-05)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/staff/companies/{id}",
                            true,
                            "Staff reads company detail and its HR account list (DN-05)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/staff/companies",
                            true,
                            "Staff creates a new company",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/staff/companies/{id}/jobs",
                            true,
                            "Staff lists paginated jobs of a company for read-only Kanban board (UT-04)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/staff/companies/{id}/hr-accounts",
                            true,
                            "Staff provisions an HR account for a company",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/staff/jobs",
                            true,
                            "Staff lists the JD moderation queue (DN-07)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/staff/jobs/{jobId}",
                            true,
                            "Staff reads a JD under moderation (DN-07)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/staff/jobs/{jobId}/approve",
                            true,
                            "Staff approves a pending JD (DN-07)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/staff/jobs/{jobId}/reject",
                            true,
                            "Staff returns a pending JD with a reason (DN-07)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/staff/jobs/{jobId}/close",
                            true,
                            "Staff closes an approved JD (DN-07)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/staff/companies/{companyId}/lock",
                            true,
                            "Staff locks a company (DN-07)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/staff/companies/{companyId}/unlock",
                            true,
                            "Staff unlocks a company (DN-07)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/staff/companies/{companyId}/history",
                            true,
                            "Staff reads the company action history (DN-07)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/staff/hr-accounts/{id}/lock",
                            true,
                            "Staff locks an HR account with mandatory reason (DN-05)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/staff/hr-accounts/{id}/unlock",
                            true,
                            "Staff unlocks an HR account (DN-05)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/companies/me",
                            true,
                            "HR reads own company profile",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/companies/me",
                            true,
                            "HR updates own company profile",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/companies/me/logo",
                            false,
                            "HR uploads own company logo (methodScoped=false preserves 405 on GET)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/companies/me/interviews",
                            true,
                            "HR queries weekly company interview schedule (UT-06)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/companies/me/interns",
                            true,
                            "HR retrieves interns and progress belonging to own company (TT-02)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/companies/me/interns/{userId}",
                            true,
                            "HR retrieves detailed internship progress only for interns belonging to own company (TT-03)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/companies/me/jobs/summary",
                            true,
                            "HR lists own-company JDs with per-status pipeline applicant counts and shortlist count (DN-03)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/companies/me/jobs",
                            true,
                            "HR lists own-company JDs with optional status filter and pagination (DN-02)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/companies/{id}",
                            false,
                            "HR reads own company (404 on mismatch), STAFF reads any (methodScoped=false preserves 405 on PUT)",
                            OwnershipGuard.ROLE_HR,
                            OwnershipGuard.ROLE_STAFF),

                    // 8. Recruitment Applications (UT-01: Candidate
                    // apply/list/detail/withdraw/snapshot & HR read-only)
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/jobs/{id}/apply",
                            true,
                            "Candidate submits CV application to an eligible job",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/applications",
                            true,
                            "Candidate lists own applications",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/applications/{id}",
                            true,
                            "Candidate views own application detail and history",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/me/applications/{id}/withdraw",
                            true,
                            "Candidate withdraws own application before OFFER",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/applications/{id}/cv-snapshot",
                            true,
                            "Candidate downloads own submitted CV PDF snapshot",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/hr/jobs",
                            true,
                            "HR lists jobs belonging to own company (Option 1A; extended by DN-04)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/hr/jobs/{jobId}/applications",
                            true,
                            "HR lists applications for own company job",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/hr/jobs/{jobId}/applications/{applicationId}",
                            true,
                            "HR views application detail for own company job",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/hr/jobs/{jobId}/applications/{applicationId}/cv-snapshot",
                            true,
                            "HR downloads submitted CV PDF snapshot for own company job",
                            OwnershipGuard.ROLE_HR),

                    // 9. Recruitment Process & Staff Oversight (UT-02 + Option 2A)
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/applications/{id}",
                            true,
                            "HR (owning company -> else 404) or STAFF views full recruitment application process detail",
                            OwnershipGuard.ROLE_HR,
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/applications/{id}/cv-snapshot",
                            true,
                            "HR (owning company -> else 404) or STAFF downloads CV PDF snapshot (Option 2A)",
                            OwnershipGuard.ROLE_HR,
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/applications/{id}/transition",
                            true,
                            "HR transitions application status along strict UT-02 workflow",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/applications/{id}/rounds",
                            true,
                            "HR creates an interview round for an application in SCREENING or INTERVIEW",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/applications/{id}/rounds/{roundId}",
                            true,
                            "HR updates interview round result, score, and feedback note in INTERVIEW",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/staff/applications",
                            true,
                            "STAFF monitors paginated recruitment applications across companies",
                            OwnershipGuard.ROLE_STAFF),

                    // 9b. Offers & Employment Records (UT-07; literal /me/* BEFORE /{id})
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/offers",
                            true,
                            "Candidate lists personal job offers (UT-07)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/employment-records",
                            true,
                            "Candidate reads employment records from accepted offers (UT-07)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/offers/{id}",
                            true,
                            "Candidate reads own offer detail (404 on mismatch) (UT-07)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/me/offers/{id}/accept",
                            true,
                            "Candidate accepts own valid offer (UT-07)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/me/offers/{id}/decline",
                            true,
                            "Candidate declines own offer with mandatory reason (UT-07)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/applications/{id}/offer",
                            true,
                            "HR sends offer when INTERVIEW and last round PASS (UT-07)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/applications/{id}/offer/confirm-onboard",
                            true,
                            "HR confirms candidate onboarded after HIRED (UT-07)",
                            OwnershipGuard.ROLE_HR),

                    // 9c. Interview Scheduling (UT-06; literal /me before parameterized)
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/interviews",
                            true,
                            "Candidate lists personal interview invitations and slots (UT-06)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/me/interviews/{roundId}/pick",
                            true,
                            "Candidate picks an OPEN interview slot and creates Rikkei Meet room (UT-06)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/rounds/{roundId}/slots",
                            true,
                            "HR proposes 1-5 future interview slots >= 30 mins (UT-06)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/rounds/{roundId}/reschedule",
                            true,
                            "HR cancels existing interview schedule/slots and proposes new slots (UT-06)",
                            OwnershipGuard.ROLE_HR),

                    // 10. NT-05 Staff External Data Sync & Manual Overrides
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/staff/sync/{userId}",
                            true,
                            "STAFF triggers manual external sync for one candidate",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/staff/sync-runs",
                            true,
                            "STAFF lists external sync runs with filters and pagination",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/staff/external-records/{id}/override",
                            true,
                            "STAFF applies a manual override on an external record",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/staff/external-records",
                            true,
                            "STAFF lists synced external records and manual override history",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/staff/sync/candidates",
                            true,
                            "STAFF searches candidates eligible for external sync",
                            OwnershipGuard.ROLE_STAFF),

                    // 11. HS-04 Candidate CV Builder (owner-scoped; foreign ids -> 404)
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/cvs",
                            true,
                            "HS-04: candidate lists own CVs (max 5)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/cvs",
                            true,
                            "HS-04: candidate creates a CV for a target position",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/cvs/{id}",
                            true,
                            "HS-04: candidate reads own CV selection (else 404)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/cvs/{id}",
                            true,
                            "HS-04: candidate renames or retargets own CV (else 404)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.DELETE,
                            "/api/v1/cvs/{id}",
                            true,
                            "HS-04: candidate deletes own CV (else 404)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/cvs/{id}/sections",
                            true,
                            "HS-04: candidate replaces own CV section selection (else 404)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/cvs/{id}/catalog",
                            true,
                            "HS-04: candidate loads the profile item catalogue for the builder",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/cvs/{id}/preview",
                            true,
                            "HS-04: candidate previews own CV assembled from the live profile",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/cvs/{id}/pdf",
                            true,
                            "HS-04: candidate downloads own CV PDF with QR (else 404)",
                            OwnershipGuard.ROLE_CANDIDATE),

                    // 12. AI-02 AI CV drafts (owner-scoped; draft rows live in ai_drafts, the CV
                    // write happens only through the candidate module on accept)
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/cvs/{id}/ai-write",
                            true,
                            "AI-02: candidate generates an AI draft for own CV (else 404)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/cvs/{id}/ai-drafts",
                            true,
                            "AI-02: candidate lists AI draft history of own CV (else 404)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/ai-drafts/{id}/accept",
                            true,
                            "AI-02: candidate applies an own AI draft into the CV (else 404)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/ai-drafts/{id}/discard",
                            true,
                            "AI-02: candidate discards an own AI draft; CV stays unchanged",
                            OwnershipGuard.ROLE_CANDIDATE),

                    // 12b. AI-03 AI interview practice (owner-scoped; foreign IDs -> 404)
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/me/interview-practices",
                            true,
                            "AI-03: candidate starts a JD-based AI interview practice",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/interview-practices",
                            true,
                            "AI-03: candidate lists own interview practice history",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/interview-practices/{id}",
                            true,
                            "AI-03: candidate reads own interview practice detail (else 404)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/me/interview-practices/{id}/questions/{qid}/answer",
                            true,
                            "AI-03: candidate submits an answer for AI scoring (else 404)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/me/interview-practices/{id}/finish",
                            true,
                            "AI-03: candidate finishes own interview practice (else 404)",
                            OwnershipGuard.ROLE_CANDIDATE),

                    // 13. DG-03 Admin Score Adjustments
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/admin/users/{id}/skills/{skillId}/score",
                            true,
                            "DG-03: ADMIN manually adjusts a candidate's verified skill score",
                            OwnershipGuard.ROLE_ADMIN),
                    RoutePolicy.roles(
                            HttpMethod.DELETE,
                            "/api/v1/admin/users/{id}/skills/{skillId}/score",
                            true,
                            "DG-03: ADMIN removes a manual score adjustment and recomputes",
                            OwnershipGuard.ROLE_ADMIN),

                    // 14. Recruitment Kanban Board (UT-04)
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/jobs/{id}/board",
                            true,
                            "HR (company-scoped 404) & STAFF (read-only) inspect 6-column Kanban"
                                    + " board for a job (UT-04)",
                            OwnershipGuard.ROLE_HR,
                            OwnershipGuard.ROLE_STAFF),

                    // 15. Internship Placement & Company Internship Tracking (TT-02)
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/staff/internship-demands",
                            true,
                            "STAFF retrieves approved internship demands and hired candidates"
                                    + " waiting for IOC placement (TT-02)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/staff/internship-placements",
                            true,
                            "STAFF places a hired candidate into an IOC internship batch (TT-02)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/staff/internship-placements/{id}/cancel",
                            true,
                            "STAFF cancels an internship placement (TT-02)",
                            OwnershipGuard.ROLE_STAFF),

                    // 16. HR Job Description Management (DN-02)
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/jobs",
                            true,
                            "HR creates a DRAFT JD for own company (DN-02)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/jobs/{jobId}",
                            true,
                            "HR updates own company JD (DN-02)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/jobs/{jobId}/skills",
                            true,
                            "HR replaces required skill matrix of own company JD (DN-02)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/jobs/{jobId}/submit",
                            true,
                            "HR submits own company DRAFT or REJECTED JD for approval (DN-02)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/jobs/{jobId}/close",
                            true,
                            "HR closes own company JD (DN-02)",
                            OwnershipGuard.ROLE_HR),

                    // 17. HR Candidate Sourcing, Shortlists & Job Invitations (DN-03)
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/jobs/{id}/candidates",
                            true,
                            "HR searches HS-05 public ACTIVE candidates ranked by DN-06 match score for own JD (DN-03)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/jobs/{id}/shortlist",
                            true,
                            "HR lists shortlisted public ACTIVE candidates for own JD (DN-03)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/jobs/{id}/shortlist/{userId}",
                            true,
                            "HR adds or updates shortlist note for a public ACTIVE candidate on own JD (DN-03)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.DELETE,
                            "/api/v1/jobs/{id}/shortlist/{userId}",
                            true,
                            "HR removes a candidate from own JD shortlist (DN-03)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/jobs/{id}/invite/{userId}",
                            true,
                            "HR invites a public ACTIVE candidate to an open APPROVED JD (409 on duplicate) (DN-03)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/invitations",
                            true,
                            "Candidate lists personal job invitations with JD apply eligibility (DN-03)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/me/invitations/{id}/decline",
                            true,
                            "Candidate declines an own SENT job invitation (DN-03)",
                            OwnershipGuard.ROLE_CANDIDATE),

                    // 18. Candidate Contact Protection & Unlock Oversight (UT-03)
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/contact-access-logs",
                            true,
                            "Candidate lists companies that revealed their contact details (UT-03)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/candidates",
                            true,
                            "HR searches public candidate directory with masked contact (UT-03)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/candidates/{userId}",
                            true,
                            "HR reads candidate summary detail with UT-03 contact lock status",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/candidates/{userId}/contact-requests",
                            true,
                            "HR submits a contact unlock request for a company JD (UT-03)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/candidates/{userId}/contact",
                            true,
                            "HR reveals candidate email/phone if eligible and writes access log (UT-03)",
                            OwnershipGuard.ROLE_HR),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/staff/contact-requests",
                            true,
                            "STAFF lists contact unlock requests with optional status filter (UT-03)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/staff/contact-requests/{id}/approve",
                            true,
                            "STAFF approves a pending contact unlock request (UT-03)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/staff/contact-requests/{id}/reject",
                            true,
                            "STAFF rejects a pending contact unlock request with mandatory reason (UT-03)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/staff/contact-access-logs",
                            true,
                            "STAFF filters and audits candidate contact access logs (UT-03)",
                            OwnershipGuard.ROLE_STAFF),

                    // 19. Recruitment Analytics & Excel Export (UT-05)
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/reports/recruitment/export",
                            true,
                            "HR (own company) and STAFF export 3-sheet .xlsx recruitment report"
                                    + " (UT-05)",
                            OwnershipGuard.ROLE_HR,
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/reports/recruitment",
                            true,
                            "HR (own company) and STAFF view recruitment funnel and daily"
                                    + " analytics (UT-05)",
                            OwnershipGuard.ROLE_HR,
                            OwnershipGuard.ROLE_STAFF),

                    // 20. Staff Upskilling Monitoring (DT-04)
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/staff/upskilling",
                            true,
                            "STAFF lists candidates monitored for supplementary training by class/course (DT-04)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/staff/upskilling/summary",
                            true,
                            "STAFF reads upskilling cohort totals and top missing skills (DT-04)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/staff/upskilling/export",
                            true,
                            "STAFF exports the filtered upskilling cohort as XLSX (DT-04)",
                            OwnershipGuard.ROLE_STAFF),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/staff/upskilling/{candidateId}/learning-path",
                            true,
                            "STAFF reads one candidate supplementary learning path (DT-04)",
                            OwnershipGuard.ROLE_STAFF),

                    // 20. Admin Governance (NT-12)
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/admin/skills",
                            true,
                            "ADMIN lists the full skill catalogue including inactive skills (NT-12)",
                            OwnershipGuard.ROLE_ADMIN),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/admin/skills",
                            true,
                            "ADMIN creates a catalogue skill (NT-12)",
                            OwnershipGuard.ROLE_ADMIN),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/admin/skills/{id}",
                            true,
                            "ADMIN updates a catalogue skill (NT-12)",
                            OwnershipGuard.ROLE_ADMIN),
                    RoutePolicy.roles(
                            HttpMethod.PATCH,
                            "/api/v1/admin/skills/{id}/active",
                            true,
                            "ADMIN activates or deactivates a catalogue skill (NT-12)",
                            OwnershipGuard.ROLE_ADMIN),
                    RoutePolicy.roles(
                            HttpMethod.DELETE,
                            "/api/v1/admin/skills/{id}",
                            true,
                            "ADMIN deletes an unused catalogue skill (NT-12)",
                            OwnershipGuard.ROLE_ADMIN),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/admin/score-weights",
                            true,
                            "ADMIN reads the four source weights (NT-12)",
                            OwnershipGuard.ROLE_ADMIN),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/admin/score-weights",
                            true,
                            "ADMIN replaces the source weights when the total equals 100 (NT-12)",
                            OwnershipGuard.ROLE_ADMIN),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/admin/evaluation-templates",
                            true,
                            "ADMIN lists evaluation templates with criteria (NT-12)",
                            OwnershipGuard.ROLE_ADMIN),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/admin/evaluation-templates",
                            true,
                            "ADMIN creates an evaluation template with criteria (NT-12)",
                            OwnershipGuard.ROLE_ADMIN),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/admin/evaluation-templates/{id}",
                            true,
                            "ADMIN reads one evaluation template (NT-12)",
                            OwnershipGuard.ROLE_ADMIN),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/admin/evaluation-templates/{id}",
                            true,
                            "ADMIN updates an evaluation template and its criteria (NT-12)",
                            OwnershipGuard.ROLE_ADMIN),
                    RoutePolicy.roles(
                            HttpMethod.DELETE,
                            "/api/v1/admin/evaluation-templates/{id}",
                            true,
                            "ADMIN deletes an evaluation template (NT-12)",
                            OwnershipGuard.ROLE_ADMIN),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/admin/profiles/{userId}",
                            true,
                            "ADMIN corrects a candidate profile with a mandatory reason (NT-12)",
                            OwnershipGuard.ROLE_ADMIN),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/admin/evidences/{id}",
                            true,
                            "ADMIN corrects an evidence with a mandatory reason (NT-12)",
                            OwnershipGuard.ROLE_ADMIN),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/me/data-reports",
                            true,
                            "Candidate reports wrong data in an own evidence (NT-12)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/data-reports",
                            true,
                            "Candidate lists own data reports with resolutions (NT-12)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/admin/data-reports",
                            true,
                            "ADMIN lists candidate data-wrongness reports (NT-12)",
                            OwnershipGuard.ROLE_ADMIN),
                    RoutePolicy.roles(
                            HttpMethod.PUT,
                            "/api/v1/admin/data-reports/{id}",
                            true,
                            "ADMIN resolves a data-wrongness report (NT-12)",
                            OwnershipGuard.ROLE_ADMIN),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/admin/change-logs",
                            true,
                            "ADMIN queries the audited change-log trail (NT-12)",
                            OwnershipGuard.ROLE_ADMIN),

                    // 21. AI Career Assistant Chat & Interview Mode (AI-04)
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/conversations",
                            true,
                            "Candidate lists own AI Career Assistant conversations and daily quota"
                                    + " (AI-04)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/me/conversations",
                            true,
                            "Candidate starts a CAREER or INTERVIEW AI conversation (AI-04)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.GET,
                            "/api/v1/me/conversations/{id}/messages",
                            true,
                            "Candidate reads own conversation message history (AI-04)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/me/conversations/{id}/messages/stream",
                            true,
                            "Candidate streams an AI Career Assistant reply via SSE (AI-04)",
                            OwnershipGuard.ROLE_CANDIDATE),
                    RoutePolicy.roles(
                            HttpMethod.POST,
                            "/api/v1/me/conversations/{id}/messages",
                            true,
                            "Candidate sends a message to AI Career Assistant and persists"
                                    + " response (AI-04)",
                            OwnershipGuard.ROLE_CANDIDATE));

    private static final PathPatternParser PATTERN_PARSER = new PathPatternParser();

    public List<RoutePolicy> policies() {
        return POLICIES;
    }

    public Optional<RoutePolicy> findExactPolicy(HttpMethod method, String pattern) {
        for (RoutePolicy policy : POLICIES) {
            if (policy.pattern().equals(pattern)
                    && (policy.method() == null || policy.method().equals(method))) {
                return Optional.of(policy);
            }
        }
        return Optional.empty();
    }

    public Optional<RoutePolicy> findMatchingPolicy(HttpMethod method, String path) {
        PathContainer pathContainer = PathContainer.parsePath(path);
        for (RoutePolicy policy : POLICIES) {
            if (policy.method() != null && !policy.method().equals(method)) {
                continue;
            }
            PathPattern parsed = PATTERN_PARSER.parse(policy.pattern());
            if (parsed.matches(pathContainer)) {
                return Optional.of(policy);
            }
        }
        return Optional.empty();
    }
}
