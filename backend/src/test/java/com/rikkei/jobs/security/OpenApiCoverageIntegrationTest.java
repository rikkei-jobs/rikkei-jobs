package com.rikkei.jobs.security;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.common.security.PolicyAccessType;
import com.rikkei.jobs.common.security.RoutePolicy;
import com.rikkei.jobs.common.security.RoutePolicyRegistry;
import io.swagger.v3.oas.annotations.Hidden;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.http.HttpMethod;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@DisplayName("B5 / D4 OpenAPI /api/docs Coverage & Profile Isolation Integration Tests")
class OpenApiCoverageIntegrationTest {

    @Nested
    @SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
    @Testcontainers
    @ActiveProfiles("dev")
    @DisplayName("Dev OpenAPI Coverage & Swagger UI Assets")
    class DevOpenApiCoverageTests {

        @Container
        static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

        @DynamicPropertySource
        static void configureProperties(DynamicPropertyRegistry registry) {
            registry.add("spring.datasource.url", postgres::getJdbcUrl);
            registry.add("spring.datasource.username", postgres::getUsername);
            registry.add("spring.datasource.password", postgres::getPassword);
        }

        @Autowired private WebApplicationContext context;
        @Autowired private ObjectMapper objectMapper;

        @Autowired
        @Qualifier("requestMappingHandlerMapping")
        private RequestMappingHandlerMapping handlerMapping;

        @Autowired private RoutePolicyRegistry routePolicyRegistry;

        private MockMvc mockMvc;

        @BeforeEach
        void setUp() {
            mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        }

        @Test
        @DisplayName(
                "100% of non-@Hidden controllers appear across default /api/api-docs (111 paths) and /api/api-docs/public-jobs (4 paths) with server '/'")
        void shouldDocumentAllProductionEndpointsInBothApiDocsEndpoints() throws Exception {
            String apiDocsJson =
                    mockMvc.perform(get("/api/api-docs"))
                            .andExpect(status().isOk())
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            String legacyApiDocsJson =
                    mockMvc.perform(get("/api-docs"))
                            .andExpect(status().isOk())
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            String publicJobsApiDocsJson =
                    mockMvc.perform(get("/api/api-docs/public-jobs"))
                            .andExpect(status().isOk())
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            String coreYaml =
                    mockMvc.perform(get("/api/api-docs.yaml"))
                            .andExpect(status().isOk())
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            String publicJobsYaml =
                    mockMvc.perform(get("/api/api-docs.yaml/public-jobs"))
                            .andExpect(status().isOk())
                            .andReturn()
                            .getResponse()
                            .getContentAsString();

            JsonNode primarySpec = objectMapper.readTree(apiDocsJson);
            JsonNode legacySpec = objectMapper.readTree(legacyApiDocsJson);
            JsonNode publicSpec = objectMapper.readTree(publicJobsApiDocsJson);

            assertEquals("/", primarySpec.path("servers").get(0).path("url").asText());
            assertEquals("/", publicSpec.path("servers").get(0).path("url").asText());
            assertEquals(
                    "http",
                    primarySpec
                            .path("components")
                            .path("securitySchemes")
                            .path("bearerAuth")
                            .path("type")
                            .asText());
            assertEquals(
                    "bearer",
                    primarySpec
                            .path("components")
                            .path("securitySchemes")
                            .path("bearerAuth")
                            .path("scheme")
                            .asText());

            assertEquals(primarySpec.path("paths"), legacySpec.path("paths"));

            JsonNode paths = primarySpec.path("paths");
            JsonNode publicPaths = publicSpec.path("paths");

            assertTrue(coreYaml.contains("openapi:"));
            assertFalse(
                    coreYaml.contains("/api/v1/public/jobs"),
                    "Default /api/api-docs.yaml must exclude public-jobs group paths");
            assertTrue(publicJobsYaml.contains("openapi:"));
            assertTrue(
                    publicJobsYaml.contains("/api/v1/public/jobs"),
                    "/api/api-docs.yaml/public-jobs must include public job paths");

            // TestErrorController must remain hidden from both groups
            for (var it = paths.fieldNames(); it.hasNext(); ) {
                String p = it.next();
                assertFalse(
                        p.startsWith("/api/v1/test"),
                        "TestErrorController path must be @Hidden from OpenAPI: " + p);
                assertFalse(
                        p.startsWith("/api/v1/public/"),
                        "Public Job Search paths belong in /api/api-docs/public-jobs, not default /api/api-docs: "
                                + p);
            }
            for (var it = publicPaths.fieldNames(); it.hasNext(); ) {
                String p = it.next();
                assertTrue(
                        p.startsWith("/api/v1/public/"),
                        "public-jobs group must contain only /api/v1/public/** paths: " + p);
            }

            List<String> missingInOpenApi = new ArrayList<>();
            for (Map.Entry<RequestMappingInfo, HandlerMethod> entry :
                    handlerMapping.getHandlerMethods().entrySet()) {
                HandlerMethod handler = entry.getValue();
                Class<?> beanType = handler.getBeanType();
                if (!beanType.getPackageName().startsWith("com.rikkei.jobs")) {
                    continue;
                }
                if (AnnotatedElementUtils.hasAnnotation(beanType, Hidden.class)
                        || AnnotatedElementUtils.hasAnnotation(handler.getMethod(), Hidden.class)) {
                    continue;
                }

                Set<String> patterns = entry.getKey().getPatternValues();
                Set<RequestMethod> methods = entry.getKey().getMethodsCondition().getMethods();
                for (String pattern : patterns) {
                    boolean isPublicJobRoute = pattern.startsWith("/api/v1/public/");
                    JsonNode targetPaths = isPublicJobRoute ? publicPaths : paths;
                    JsonNode excludedPaths = isPublicJobRoute ? paths : publicPaths;
                    for (RequestMethod requestMethod : methods) {
                        String methodKey = requestMethod.name().toLowerCase(Locale.ROOT);
                        assertTrue(
                                excludedPaths.path(pattern).path(methodKey).isMissingNode(),
                                "Endpoint appeared in wrong OpenAPI group: "
                                        + requestMethod
                                        + " "
                                        + pattern);
                        JsonNode op = targetPaths.path(pattern).path(methodKey);
                        if (op.isMissingNode()) {
                            missingInOpenApi.add(requestMethod.name() + " " + pattern);
                            continue;
                        }
                        assertTrue(
                                op.path("tags").isArray() && op.path("tags").size() > 0,
                                "Missing @Tag on " + requestMethod + " " + pattern);
                        assertFalse(
                                op.path("summary").asText().isBlank(),
                                "Missing @Operation summary on " + requestMethod + " " + pattern);

                        RoutePolicy policy =
                                routePolicyRegistry
                                        .findExactPolicy(
                                                HttpMethod.valueOf(requestMethod.name()), pattern)
                                        .orElseThrow();
                        if (policy.accessType() != PolicyAccessType.PUBLIC) {
                            assertTrue(
                                    op.path("security").toString().contains("bearerAuth"),
                                    "Protected endpoint must declare bearerAuth: "
                                            + requestMethod
                                            + " "
                                            + pattern);
                            assertTrue(
                                    op.path("responses").has("401"),
                                    "Protected endpoint must document 401: "
                                            + requestMethod
                                            + " "
                                            + pattern);
                        }
                        if (policy.accessType() == PolicyAccessType.ROLES) {
                            assertTrue(
                                    op.path("responses").has("403"),
                                    "Role-restricted endpoint must document 403: "
                                            + requestMethod
                                            + " "
                                            + pattern);
                        }
                    }
                }
            }
            assertEquals(
                    List.of(),
                    missingInOpenApi,
                    "Every non-@Hidden production endpoint must appear in OpenAPI spec");

            // Spot-check newly added GET /api/v1/companies/{id} and HealthController 200/503
            JsonNode companyByIdGet = paths.path("/api/v1/companies/{id}").path("get");
            assertTrue(companyByIdGet.path("responses").has("200"));
            assertTrue(companyByIdGet.path("responses").has("400"));
            assertTrue(companyByIdGet.path("responses").has("401"));
            assertTrue(companyByIdGet.path("responses").has("403"));
            assertTrue(companyByIdGet.path("responses").has("404"));

            JsonNode healthGet = paths.path("/api/v1/health").path("get");
            assertTrue(healthGet.path("responses").has("200"));
            assertTrue(healthGet.path("responses").has("503"));

            // Spot-check IOC internship endpoints (D11 OpenAPI contract)
            JsonNode myInternshipsGet = paths.path("/api/v1/profiles/me/internships").path("get");
            JsonNode myInternshipsResponses = myInternshipsGet.path("responses");
            assertTrue(myInternshipsResponses.has("200"));
            assertTrue(myInternshipsResponses.has("401"));
            assertTrue(myInternshipsResponses.has("403"));
            assertTrue(myInternshipsResponses.has("503"));
            JsonNode my200Schema = responseSchema(myInternshipsResponses.path("200"));
            assertEquals("array", my200Schema.path("type").asText());
            assertEquals(
                    "#/components/schemas/InternshipResponse",
                    my200Schema.path("items").path("$ref").asText());
            for (String code : new String[] {"401", "403", "503"}) {
                assertEquals(
                        "#/components/schemas/ErrorResponse",
                        responseSchema(myInternshipsResponses.path(code)).path("$ref").asText());
            }
            String my403Desc = myInternshipsResponses.path("403").path("description").asText();
            assertTrue(my403Desc.contains("CANDIDATE"));
            assertTrue(my403Desc.contains("MUST_CHANGE_PASSWORD"));

            JsonNode userInternshipsGet =
                    paths.path("/api/v1/profiles/{userId}/internships").path("get");
            JsonNode userInternshipsResponses = userInternshipsGet.path("responses");
            assertTrue(userInternshipsResponses.has("200"));
            assertTrue(userInternshipsResponses.has("400"));
            assertTrue(userInternshipsResponses.has("401"));
            assertTrue(userInternshipsResponses.has("403"));
            assertTrue(userInternshipsResponses.has("404"));
            JsonNode user200Schema = responseSchema(userInternshipsResponses.path("200"));
            assertEquals("array", user200Schema.path("type").asText());
            assertEquals(
                    "#/components/schemas/InternshipResponse",
                    user200Schema.path("items").path("$ref").asText());
            for (String code : new String[] {"400", "401", "403", "404"}) {
                assertEquals(
                        "#/components/schemas/ErrorResponse",
                        responseSchema(userInternshipsResponses.path(code)).path("$ref").asText());
            }
            String user403Desc = userInternshipsResponses.path("403").path("description").asText();
            assertTrue(user403Desc.contains("CANDIDATE"));
            assertTrue(user403Desc.contains("HR"));
            assertTrue(user403Desc.contains("MUST_CHANGE_PASSWORD"));

            JsonNode schemas = primarySpec.path("components").path("schemas");
            assertTrue(schemas.has("InternshipResponse"));
            assertTrue(schemas.has("InternshipTaskResponse"));
            assertTrue(schemas.has("ErrorResponse"));

            // Spot-check UT-01 recruitment endpoints & schemas
            JsonNode applyPost = paths.path("/api/v1/jobs/{id}/apply").path("post");
            assertErrorResponsesAnd403(
                    applyPost, "CANDIDATE", "400", "401", "403", "404", "409", "503");
            assertTrue(applyPost.path("responses").has("201"));

            JsonNode myAppsGet = paths.path("/api/v1/me/applications").path("get");
            assertErrorResponsesAnd403(myAppsGet, "CANDIDATE", "400", "401", "403");
            assertTrue(myAppsGet.path("responses").has("200"));

            JsonNode myAppDetailGet = paths.path("/api/v1/me/applications/{id}").path("get");
            assertErrorResponsesAnd403(myAppDetailGet, "CANDIDATE", "400", "401", "403", "404");
            assertTrue(myAppDetailGet.path("responses").has("200"));

            JsonNode withdrawPost =
                    paths.path("/api/v1/me/applications/{id}/withdraw").path("post");
            assertErrorResponsesAnd403(
                    withdrawPost, "CANDIDATE", "400", "401", "403", "404", "409");
            assertTrue(withdrawPost.path("responses").has("200"));

            JsonNode mySnapshotGet =
                    paths.path("/api/v1/me/applications/{id}/cv-snapshot").path("get");
            assertErrorResponsesAnd403(mySnapshotGet, "CANDIDATE", "400", "401", "403", "404");
            assertTrue(
                    mySnapshotGet
                            .path("responses")
                            .path("200")
                            .path("content")
                            .has("application/pdf"));

            JsonNode hrAppsGet = paths.path("/api/v1/hr/jobs/{jobId}/applications").path("get");
            assertErrorResponsesAnd403(hrAppsGet, "HR", "400", "401", "403", "404");
            assertTrue(hrAppsGet.path("responses").has("200"));

            JsonNode hrAppDetailGet =
                    paths.path("/api/v1/hr/jobs/{jobId}/applications/{applicationId}").path("get");
            assertErrorResponsesAnd403(hrAppDetailGet, "HR", "400", "401", "403", "404");
            assertTrue(hrAppDetailGet.path("responses").has("200"));

            JsonNode hrSnapshotGet =
                    paths.path("/api/v1/hr/jobs/{jobId}/applications/{applicationId}/cv-snapshot")
                            .path("get");
            assertErrorResponsesAnd403(hrSnapshotGet, "HR", "400", "401", "403", "404");
            assertTrue(
                    hrSnapshotGet
                            .path("responses")
                            .path("200")
                            .path("content")
                            .has("application/pdf"));

            assertTrue(schemas.has("ApplicationDetailResponse"));
            assertTrue(schemas.has("ApplicationSummaryResponse"));
            assertTrue(schemas.has("HrApplicationSummaryResponse"));
            assertEquals(
                    "/api/v1/me/applications/1/cv-snapshot",
                    schemas.path("ApplicationDetailResponse")
                            .path("properties")
                            .path("cvSnapshotUrl")
                            .path("example")
                            .asText());

            // Spot-check Option 1A, Option 2A, and UT-02 recruitment endpoints & schemas
            JsonNode hrJobsGet = paths.path("/api/v1/hr/jobs").path("get");
            assertErrorResponsesAnd403(hrJobsGet, "HR", "400", "401", "403", "404");
            assertTrue(hrJobsGet.path("responses").has("200"));
            assertTrue(hrJobsGet.path("description").asText().contains("DN-04"));

            JsonNode appDetailGet = paths.path("/api/v1/applications/{id}").path("get");
            assertErrorResponsesAnd403(appDetailGet, "HR", "400", "401", "403", "404");
            assertErrorResponsesAnd403(appDetailGet, "STAFF", "400", "401", "403", "404");
            assertTrue(appDetailGet.path("responses").has("200"));

            JsonNode appSnapshotGet =
                    paths.path("/api/v1/applications/{id}/cv-snapshot").path("get");
            assertErrorResponsesAnd403(appSnapshotGet, "HR", "400", "401", "403", "404");
            assertErrorResponsesAnd403(appSnapshotGet, "STAFF", "400", "401", "403", "404");
            assertTrue(
                    appSnapshotGet
                            .path("responses")
                            .path("200")
                            .path("content")
                            .has("application/pdf"));

            JsonNode transitionPost =
                    paths.path("/api/v1/applications/{id}/transition").path("post");
            assertErrorResponsesAnd403(transitionPost, "HR", "400", "401", "403", "404", "409");
            assertTrue(transitionPost.path("responses").has("200"));

            JsonNode addRoundPost = paths.path("/api/v1/applications/{id}/rounds").path("post");
            assertErrorResponsesAnd403(addRoundPost, "HR", "400", "401", "403", "404", "409");
            assertTrue(addRoundPost.path("responses").has("201"));

            JsonNode updateRoundPut =
                    paths.path("/api/v1/applications/{id}/rounds/{roundId}").path("put");
            assertErrorResponsesAnd403(updateRoundPut, "HR", "400", "401", "403", "404", "409");
            assertTrue(updateRoundPut.path("responses").has("200"));

            JsonNode staffAppsGet = paths.path("/api/v1/staff/applications").path("get");
            assertErrorResponsesAnd403(staffAppsGet, "STAFF", "400", "401", "403");
            assertTrue(staffAppsGet.path("responses").has("200"));

            assertTrue(schemas.has("HrJobSummaryDto"));
            assertTrue(
                    schemas.path("HrJobSummaryDto").path("properties").has("expired"),
                    "HrJobSummaryDto schema must expose expired boolean");
            assertTrue(schemas.has("ApplicationProcessDetailResponse"));
            assertTrue(schemas.has("InterviewRoundResponse"));
            assertTrue(schemas.has("StaffApplicationSummaryResponse"));
            assertTrue(schemas.has("UpdateInterviewRoundRequest"));
            List<String> updateRoundRequired = new ArrayList<>();
            schemas.path("UpdateInterviewRoundRequest")
                    .path("required")
                    .forEach(node -> updateRoundRequired.add(node.asText()));
            assertTrue(
                    updateRoundRequired.contains("version"),
                    "UpdateInterviewRoundRequest OpenAPI schema must require version");
            assertTrue(
                    updateRoundRequired.contains("result"),
                    "UpdateInterviewRoundRequest OpenAPI schema must require result");

            // Spot-check Round A2 Public Jobs endpoints & schemas inside public-jobs group
            JsonNode publicJobsGet = publicPaths.path("/api/v1/public/jobs").path("get");
            assertTrue(publicJobsGet.path("security").isMissingNode());
            assertTrue(publicJobsGet.path("responses").has("200"));
            assertTrue(publicJobsGet.path("responses").has("400"));
            assertTrue(publicJobsGet.path("responses").has("429"));

            JsonNode publicFacetsGet = publicPaths.path("/api/v1/public/jobs/facets").path("get");
            assertTrue(publicFacetsGet.path("security").isMissingNode());
            assertTrue(publicFacetsGet.path("responses").has("200"));
            assertTrue(publicFacetsGet.path("responses").has("429"));

            JsonNode publicDetailGet = publicPaths.path("/api/v1/public/jobs/{jobId}").path("get");
            assertTrue(publicDetailGet.path("security").isMissingNode());
            assertTrue(publicDetailGet.path("responses").has("200"));
            assertTrue(publicDetailGet.path("responses").has("400"));
            assertTrue(publicDetailGet.path("responses").has("404"));
            assertTrue(publicDetailGet.path("responses").has("429"));

            JsonNode publicProfileGet =
                    publicPaths.path("/api/v1/public/profiles/{publicToken}").path("get");
            assertTrue(publicProfileGet.path("security").isMissingNode());
            assertTrue(publicProfileGet.path("responses").has("200"));
            assertTrue(publicProfileGet.path("responses").has("404"));
            assertTrue(publicProfileGet.path("responses").has("429"));

            JsonNode publicSchemas = publicSpec.path("components").path("schemas");
            assertTrue(publicSchemas.has("PublicJobSummaryDto"));
            assertTrue(publicSchemas.has("PublicJobDetailDto"));
            assertTrue(publicSchemas.has("PublicJobFacetsDto"));
            assertTrue(publicSchemas.has("PublicCompanySummaryDto"));
            assertTrue(publicSchemas.has("PublicProfileResponse"));

            assertFalse(schemas.has("PublicJobSummaryDto"));
            assertFalse(schemas.has("PublicJobDetailDto"));
            assertFalse(schemas.has("PublicJobFacetsDto"));
            assertFalse(schemas.has("PublicCompanySummaryDto"));
            assertFalse(schemas.has("PublicProfileResponse"));

            // Spot-check DG-02 Self-Assessment endpoints
            JsonNode selfTemplateGet =
                    paths.path("/api/v1/me/self-assessment/template").path("get");
            assertErrorResponsesAnd403(selfTemplateGet, "CANDIDATE", "401", "403", "409");
            assertTrue(selfTemplateGet.path("responses").has("200"));

            JsonNode selfSubmitPost = paths.path("/api/v1/me/self-assessments").path("post");
            assertErrorResponsesAnd403(selfSubmitPost, "CANDIDATE", "400", "401", "403", "409");
            assertTrue(selfSubmitPost.path("responses").has("201"));

            JsonNode skillComparisonGet = paths.path("/api/v1/me/skill-comparison").path("get");
            assertErrorResponsesAnd403(skillComparisonGet, "CANDIDATE", "401", "403");
            assertTrue(skillComparisonGet.path("responses").has("200"));

            // Spot-check HS-05 Profile Visibility & Staff Review endpoints & schemas
            JsonNode visibilityGet = paths.path("/api/v1/profiles/me/visibility").path("get");
            assertErrorResponsesAnd403(visibilityGet, "CANDIDATE", "401", "403");
            assertTrue(visibilityGet.path("responses").has("200"));

            JsonNode publishPost = paths.path("/api/v1/profiles/me/publish").path("post");
            assertErrorResponsesAnd403(publishPost, "CANDIDATE", "400", "401", "403", "409");
            assertTrue(publishPost.path("responses").has("200"));

            JsonNode profileWithdrawPost = paths.path("/api/v1/profiles/me/withdraw").path("post");
            assertErrorResponsesAnd403(profileWithdrawPost, "CANDIDATE", "401", "403", "409");
            assertTrue(profileWithdrawPost.path("responses").has("200"));

            JsonNode reviewHistoryGet =
                    paths.path("/api/v1/profiles/me/review-history").path("get");
            assertErrorResponsesAnd403(reviewHistoryGet, "CANDIDATE", "400", "401", "403");
            assertTrue(reviewHistoryGet.path("responses").has("200"));

            JsonNode staffReviewsGet = paths.path("/api/v1/staff/profile-reviews").path("get");
            assertErrorResponsesAnd403(staffReviewsGet, "STAFF", "400", "401", "403");
            assertTrue(staffReviewsGet.path("responses").has("200"));

            JsonNode staffApprovePost =
                    paths.path("/api/v1/staff/profiles/{userId}/approve").path("post");
            assertErrorResponsesAnd403(
                    staffApprovePost, "STAFF", "400", "401", "403", "404", "409");
            assertTrue(staffApprovePost.path("responses").has("200"));

            JsonNode staffRejectPost =
                    paths.path("/api/v1/staff/profiles/{userId}/reject").path("post");
            assertErrorResponsesAnd403(staffRejectPost, "STAFF", "400", "401", "403", "404", "409");
            assertTrue(staffRejectPost.path("responses").has("200"));

            assertTrue(schemas.has("ProfileVisibilityResponse"));
            assertTrue(schemas.has("ProfileReviewResponse"));
            assertTrue(schemas.has("PendingProfileReviewResponse"));
            assertTrue(schemas.has("PublishProfileRequest"));
            assertTrue(schemas.has("RejectProfileRequest"));

            // Spot-check HS-06 Staff Profile Review endpoints & schemas (UT-03 contact masking)
            List<String> reviewParams = new ArrayList<>();
            staffReviewsGet
                    .path("parameters")
                    .forEach(node -> reviewParams.add(node.path("name").asText()));
            assertTrue(reviewParams.contains("q"));
            assertTrue(reviewParams.contains("classCode"));
            assertTrue(reviewParams.contains("courseName"));

            JsonNode staffPreviewGet =
                    paths.path("/api/v1/staff/profiles/{userId}/preview").path("get");
            assertErrorResponsesAnd403(staffPreviewGet, "STAFF", "400", "401", "403", "404");
            assertTrue(staffPreviewGet.path("responses").has("200"));

            JsonNode staffSelfDeclaredPut =
                    paths.path("/api/v1/staff/profiles/{userId}/self-declared").path("put");
            assertErrorResponsesAnd403(
                    staffSelfDeclaredPut, "STAFF", "400", "401", "403", "404", "409");
            assertTrue(staffSelfDeclaredPut.path("responses").has("200"));

            assertTrue(schemas.has("StaffProfilePreviewResponse"));
            assertTrue(schemas.has("StaffSelfDeclaredEditRequest"));
            assertTrue(schemas.has("ProfileEditResponse"));
            JsonNode previewProps = schemas.path("StaffProfilePreviewResponse").path("properties");
            assertFalse(previewProps.has("email"));
            assertFalse(previewProps.has("phone"));
            assertFalse(previewProps.has("address"));
            JsonNode queueProps = schemas.path("PendingProfileReviewResponse").path("properties");
            assertFalse(queueProps.has("email"));
            assertFalse(queueProps.has("phone"));
            assertFalse(queueProps.has("address"));

            // Spot-check HS-04 Candidate CV Builder endpoints & schemas
            JsonNode cvsGet = paths.path("/api/v1/cvs").path("get");
            assertErrorResponsesAnd403(cvsGet, "CANDIDATE", "401", "403");
            assertTrue(cvsGet.path("responses").has("200"));

            JsonNode cvsPost = paths.path("/api/v1/cvs").path("post");
            assertErrorResponsesAnd403(cvsPost, "CANDIDATE", "400", "401", "403", "409");
            assertTrue(cvsPost.path("responses").has("201"));

            JsonNode cvGet = paths.path("/api/v1/cvs/{id}").path("get");
            assertErrorResponsesAnd403(cvGet, "CANDIDATE", "401", "403", "404");
            assertTrue(cvGet.path("responses").has("200"));

            JsonNode cvPut = paths.path("/api/v1/cvs/{id}").path("put");
            assertErrorResponsesAnd403(cvPut, "CANDIDATE", "400", "401", "403", "404");
            assertTrue(cvPut.path("responses").has("200"));

            JsonNode cvDelete = paths.path("/api/v1/cvs/{id}").path("delete");
            assertErrorResponsesAnd403(cvDelete, "CANDIDATE", "401", "403", "404");
            assertTrue(cvDelete.path("responses").has("204"));

            JsonNode cvSectionsPut = paths.path("/api/v1/cvs/{id}/sections").path("put");
            assertErrorResponsesAnd403(cvSectionsPut, "CANDIDATE", "400", "401", "403", "404");
            assertTrue(cvSectionsPut.path("responses").has("200"));

            JsonNode cvCatalogGet = paths.path("/api/v1/cvs/{id}/catalog").path("get");
            assertErrorResponsesAnd403(cvCatalogGet, "CANDIDATE", "401", "403", "404");
            assertTrue(cvCatalogGet.path("responses").has("200"));

            JsonNode cvPreviewGet = paths.path("/api/v1/cvs/{id}/preview").path("get");
            assertErrorResponsesAnd403(cvPreviewGet, "CANDIDATE", "401", "403", "404");
            assertTrue(cvPreviewGet.path("responses").has("200"));

            JsonNode cvPdfGet = paths.path("/api/v1/cvs/{id}/pdf").path("get");
            assertErrorResponsesAnd403(cvPdfGet, "CANDIDATE", "401", "403", "404");
            assertTrue(
                    cvPdfGet.path("responses").path("200").path("content").has("application/pdf"));

            assertTrue(schemas.has("CvResponse"));
            assertTrue(schemas.has("CvContentResponse"));
            assertTrue(schemas.has("CreateCvRequest"));
            assertTrue(schemas.has("UpdateCvRequest"));
            assertTrue(schemas.has("UpdateCvSectionsRequest"));

            // Spot-check AI-02 AI CV Drafts endpoints & schemas
            JsonNode aiWritePost = paths.path("/api/v1/cvs/{id}/ai-write").path("post");
            assertErrorResponsesAnd403(
                    aiWritePost, "CANDIDATE", "400", "401", "403", "404", "409", "429");
            assertTrue(aiWritePost.path("responses").has("201"));

            JsonNode aiDraftsGet = paths.path("/api/v1/cvs/{id}/ai-drafts").path("get");
            assertErrorResponsesAnd403(aiDraftsGet, "CANDIDATE", "400", "401", "403", "404");
            assertTrue(aiDraftsGet.path("responses").has("200"));
            assertEquals(
                    "#/components/schemas/PageResponseAiDraftResponse",
                    responseSchema(aiDraftsGet.path("responses").path("200"))
                            .path("$ref")
                            .asText());

            JsonNode aiAcceptPost = paths.path("/api/v1/ai-drafts/{id}/accept").path("post");
            assertErrorResponsesAnd403(aiAcceptPost, "CANDIDATE", "401", "403", "404", "409");
            assertTrue(aiAcceptPost.path("responses").has("200"));

            JsonNode aiDiscardPost = paths.path("/api/v1/ai-drafts/{id}/discard").path("post");
            assertErrorResponsesAnd403(aiDiscardPost, "CANDIDATE", "401", "403", "404", "409");
            assertTrue(aiDiscardPost.path("responses").has("200"));

            assertTrue(schemas.has("AiDraftResponse"));
            assertTrue(schemas.has("AiDraftWarning"));
            assertTrue(schemas.has("CreateAiDraftRequest"));
            assertTrue(schemas.has("PageResponseAiDraftResponse"));

            // Spot-check AI-03 Interview Practice endpoints & schemas
            JsonNode practicePost = paths.path("/api/v1/me/interview-practices").path("post");
            assertErrorResponsesAnd403(
                    practicePost, "CANDIDATE", "400", "401", "403", "404", "409", "429", "502");
            assertTrue(practicePost.path("responses").has("201"));

            JsonNode practiceListGet = paths.path("/api/v1/me/interview-practices").path("get");
            assertErrorResponsesAnd403(practiceListGet, "CANDIDATE", "400", "401", "403");
            assertTrue(practiceListGet.path("responses").has("200"));

            JsonNode practiceGet = paths.path("/api/v1/me/interview-practices/{id}").path("get");
            assertErrorResponsesAnd403(practiceGet, "CANDIDATE", "401", "403", "404");
            assertTrue(practiceGet.path("responses").has("200"));

            JsonNode answerPost =
                    paths.path("/api/v1/me/interview-practices/{id}/questions/{qid}/answer")
                            .path("post");
            assertErrorResponsesAnd403(
                    answerPost, "CANDIDATE", "400", "401", "403", "404", "409", "429", "502");
            assertTrue(answerPost.path("responses").has("200"));

            JsonNode finishPost =
                    paths.path("/api/v1/me/interview-practices/{id}/finish").path("post");
            assertErrorResponsesAnd403(finishPost, "CANDIDATE", "400", "401", "403", "404");
            assertTrue(finishPost.path("responses").has("200"));

            assertTrue(schemas.has("InterviewPracticeResponse"));
            assertTrue(schemas.has("InterviewPracticeQuestionResponse"));
            assertTrue(schemas.has("InterviewPracticeSummaryResponse"));
            assertTrue(schemas.has("CreateInterviewPracticeRequest"));
            assertTrue(schemas.has("SubmitPracticeAnswerRequest"));
            assertTrue(schemas.has("PageResponseInterviewPracticeSummaryResponse"));

            JsonNode suggestionsGet = paths.path("/api/v1/me/course-suggestions").path("get");
            assertErrorResponsesAnd403(suggestionsGet, "CANDIDATE", "401", "403");
            assertTrue(suggestionsGet.path("responses").has("200"));

            JsonNode enrollmentsGet = paths.path("/api/v1/me/enrollments").path("get");
            assertErrorResponsesAnd403(enrollmentsGet, "CANDIDATE", "401", "403");
            assertTrue(enrollmentsGet.path("responses").has("200"));

            JsonNode enrollmentsPost = paths.path("/api/v1/me/enrollments").path("post");
            assertErrorResponsesAnd403(
                    enrollmentsPost, "CANDIDATE", "400", "401", "403", "409", "503");
            assertTrue(enrollmentsPost.path("responses").has("201"));

            JsonNode refreshPost = paths.path("/api/v1/me/enrollments/refresh").path("post");
            assertErrorResponsesAnd403(refreshPost, "CANDIDATE", "401", "403", "503");
            assertTrue(refreshPost.path("responses").has("200"));

            JsonNode learningPathGet = paths.path("/api/v1/me/learning-path").path("get");
            assertErrorResponsesAnd403(learningPathGet, "CANDIDATE", "401", "403", "404");
            assertTrue(learningPathGet.path("responses").has("200"));

            JsonNode learningPathPost = paths.path("/api/v1/me/learning-path").path("post");
            assertErrorResponsesAnd403(learningPathPost, "CANDIDATE", "401", "403", "404");
            assertTrue(learningPathPost.path("responses").has("201"));

            assertTrue(schemas.has("CourseSuggestionsResponse"));
            assertTrue(schemas.has("EnrollCourseRequest"));
            assertTrue(schemas.has("EnrollmentDto"));
            assertTrue(schemas.has("EnrollmentRefreshResponse"));
            assertTrue(schemas.has("LearningPathResponse"));
            assertTrue(schemas.has("LearningPathStepDto"));
            assertTrue(schemas.has("LearningPathRadarSkillDto"));
            assertTrue(schemas.has("LearningPathHistoryDto"));

            // Spot-check DG-03 Composite Competency, Badges & Admin Score Adjustment endpoints
            JsonNode myCompetencyGet = paths.path("/api/v1/profiles/me/competency").path("get");
            assertErrorResponsesAnd403(myCompetencyGet, "CANDIDATE", "401", "403");
            assertTrue(myCompetencyGet.path("responses").has("200"));

            JsonNode userCompetencyGet =
                    paths.path("/api/v1/profiles/{userId}/competency").path("get");
            assertErrorResponsesAnd403(userCompetencyGet, "CANDIDATE", "400", "401", "403", "404");
            assertErrorResponsesAnd403(userCompetencyGet, "HR", "400", "401", "403", "404");
            assertTrue(userCompetencyGet.path("responses").has("200"));

            JsonNode userBadgesGet = paths.path("/api/v1/profiles/{userId}/badges").path("get");
            assertErrorResponsesAnd403(userBadgesGet, "CANDIDATE", "400", "401", "403", "404");
            assertErrorResponsesAnd403(userBadgesGet, "HR", "400", "401", "403", "404");
            assertTrue(userBadgesGet.path("responses").has("200"));

            JsonNode adminScorePut =
                    paths.path("/api/v1/admin/users/{id}/skills/{skillId}/score").path("put");
            assertErrorResponsesAnd403(adminScorePut, "ADMIN", "400", "401", "403", "404");
            assertTrue(adminScorePut.path("responses").has("204"));

            JsonNode adminScoreDelete =
                    paths.path("/api/v1/admin/users/{id}/skills/{skillId}/score").path("delete");
            assertErrorResponsesAnd403(adminScoreDelete, "ADMIN", "400", "401", "403", "404");
            assertTrue(adminScoreDelete.path("responses").has("204"));

            assertTrue(schemas.has("OverallCompetencyDto"));
            assertTrue(schemas.has("BadgeResponse"));
            assertTrue(schemas.has("BadgeRuleDto"));
            assertTrue(schemas.has("ScoreAdjustmentRequest"));
            assertTrue(schemas.has("SkillSourceContributionDto"));

            // Spot-check UT-07 Offer & Onboarding endpoints and schemas
            JsonNode offerPost = paths.path("/api/v1/applications/{id}/offer").path("post");
            assertErrorResponsesAnd403(offerPost, "HR", "400", "401", "403", "404", "409");
            assertTrue(offerPost.path("responses").has("201"));

            JsonNode confirmOnboardPost =
                    paths.path("/api/v1/applications/{id}/offer/confirm-onboard").path("post");
            assertErrorResponsesAnd403(confirmOnboardPost, "HR", "400", "401", "403", "404", "409");
            assertTrue(confirmOnboardPost.path("responses").has("200"));

            JsonNode myOffersGet = paths.path("/api/v1/me/offers").path("get");
            assertErrorResponsesAnd403(myOffersGet, "CANDIDATE", "401", "403");
            assertTrue(myOffersGet.path("responses").has("200"));

            JsonNode myOfferDetailGet = paths.path("/api/v1/me/offers/{id}").path("get");
            assertErrorResponsesAnd403(myOfferDetailGet, "CANDIDATE", "400", "401", "403", "404");
            assertTrue(myOfferDetailGet.path("responses").has("200"));

            JsonNode acceptOfferPost = paths.path("/api/v1/me/offers/{id}/accept").path("post");
            assertErrorResponsesAnd403(
                    acceptOfferPost, "CANDIDATE", "400", "401", "403", "404", "409");
            assertTrue(acceptOfferPost.path("responses").has("200"));

            JsonNode declineOfferPost = paths.path("/api/v1/me/offers/{id}/decline").path("post");
            assertErrorResponsesAnd403(
                    declineOfferPost, "CANDIDATE", "400", "401", "403", "404", "409");
            assertTrue(declineOfferPost.path("responses").has("200"));

            JsonNode employmentRecordsGet = paths.path("/api/v1/me/employment-records").path("get");
            assertErrorResponsesAnd403(employmentRecordsGet, "CANDIDATE", "401", "403");
            assertTrue(employmentRecordsGet.path("responses").has("200"));

            assertTrue(schemas.has("OfferResponse"));
            assertTrue(schemas.has("EmploymentRecordResponse"));
            assertTrue(schemas.has("CreateOfferRequest"));
            assertTrue(schemas.has("DeclineOfferRequest"));
            assertTrue(
                    schemas.path("ApplicationProcessDetailResponse")
                            .path("properties")
                            .has("offer"),
                    "ApplicationProcessDetailResponse schema must expose offer");

            // Spot-check UT-06 Interview Scheduling endpoints and schemas
            JsonNode proposeSlotsPost = paths.path("/api/v1/rounds/{roundId}/slots").path("post");
            assertErrorResponsesAnd403(proposeSlotsPost, "HR", "400", "401", "403", "404", "409");
            assertTrue(proposeSlotsPost.path("responses").has("201"));

            JsonNode reschedulePost =
                    paths.path("/api/v1/rounds/{roundId}/reschedule").path("post");
            assertErrorResponsesAnd403(reschedulePost, "HR", "400", "401", "403", "404", "409");
            assertTrue(reschedulePost.path("responses").has("201"));

            JsonNode hrCalendarGet = paths.path("/api/v1/companies/me/interviews").path("get");
            assertErrorResponsesAnd403(hrCalendarGet, "HR", "400", "401", "403");
            assertTrue(hrCalendarGet.path("responses").has("200"));

            JsonNode myInterviewsGet = paths.path("/api/v1/me/interviews").path("get");
            assertErrorResponsesAnd403(myInterviewsGet, "CANDIDATE", "401", "403");
            assertTrue(myInterviewsGet.path("responses").has("200"));

            JsonNode pickSlotPost = paths.path("/api/v1/me/interviews/{roundId}/pick").path("post");
            assertErrorResponsesAnd403(
                    pickSlotPost, "CANDIDATE", "400", "401", "403", "404", "409", "503");
            assertTrue(pickSlotPost.path("responses").has("200"));

            assertTrue(schemas.has("InterviewSlotResponse"));
            assertTrue(schemas.has("InterviewScheduleResponse"));
            assertTrue(schemas.has("CandidateInterviewInvitationResponse"));
            assertTrue(schemas.has("HrInterviewCalendarItemResponse"));
            assertTrue(schemas.has("ProposeInterviewSlotsRequest"));
            assertTrue(schemas.has("PickInterviewSlotRequest"));

            // Spot-check UT-04 Kanban Board & Staff Selector endpoints and schemas
            JsonNode jobBoardGet = paths.path("/api/v1/jobs/{id}/board").path("get");
            assertErrorResponsesAnd403(jobBoardGet, "HR", "400", "401", "403", "404");
            assertErrorResponsesAnd403(jobBoardGet, "STAFF", "400", "401", "403", "404");
            assertTrue(jobBoardGet.path("responses").has("200"));

            JsonNode staffCompaniesGet = paths.path("/api/v1/staff/companies").path("get");
            assertErrorResponsesAnd403(staffCompaniesGet, "STAFF", "400", "401", "403");
            assertTrue(staffCompaniesGet.path("responses").has("200"));

            JsonNode staffCompanyJobsGet =
                    paths.path("/api/v1/staff/companies/{id}/jobs").path("get");
            assertErrorResponsesAnd403(staffCompanyJobsGet, "STAFF", "400", "401", "403", "404");
            assertTrue(staffCompanyJobsGet.path("responses").has("200"));

            assertTrue(schemas.has("JobBoardResponse"));
            assertTrue(schemas.has("BoardColumnResponse"));
            assertTrue(schemas.has("BoardCardItemResponse"));
            assertTrue(schemas.has("PageResponseCompanyResponse"));
            assertTrue(schemas.has("PageResponseHrJobSummaryDto"));

            // Spot-check TT-02 Internship Placement endpoints and schemas
            JsonNode demandsGet = paths.path("/api/v1/staff/internship-demands").path("get");
            assertErrorResponsesAnd403(demandsGet, "STAFF", "401", "403", "500");
            assertTrue(demandsGet.path("responses").has("200"));

            JsonNode placementsPost =
                    paths.path("/api/v1/staff/internship-placements").path("post");
            assertErrorResponsesAnd403(
                    placementsPost, "STAFF", "400", "401", "403", "404", "409", "503");
            assertTrue(placementsPost.path("responses").has("201"));

            JsonNode cancelPlacementPost =
                    paths.path("/api/v1/staff/internship-placements/{id}/cancel").path("post");
            assertErrorResponsesAnd403(cancelPlacementPost, "STAFF", "401", "403", "404", "409");
            assertTrue(cancelPlacementPost.path("responses").has("200"));

            JsonNode companyInternsGet = paths.path("/api/v1/companies/me/interns").path("get");
            assertErrorResponsesAnd403(companyInternsGet, "HR", "401", "403", "404");
            assertTrue(companyInternsGet.path("responses").has("200"));

            // Spot-check TT-03 Internship Detail endpoints and schemas
            JsonNode userInternshipDetailGet =
                    paths.path("/api/v1/profiles/{userId}/internships/{id}").path("get");
            assertErrorResponsesAnd403(
                    userInternshipDetailGet, "CANDIDATE", "400", "401", "403", "404");
            assertErrorResponsesAnd403(userInternshipDetailGet, "HR", "400", "401", "403", "404");
            assertTrue(userInternshipDetailGet.path("responses").has("200"));

            JsonNode companyInternDetailGet =
                    paths.path("/api/v1/companies/me/interns/{userId}").path("get");
            assertErrorResponsesAnd403(companyInternDetailGet, "HR", "400", "401", "403", "404");
            assertTrue(companyInternDetailGet.path("responses").has("200"));

            assertTrue(schemas.has("InternshipDemandResponse"));
            assertTrue(schemas.has("ActivePlacementSummaryDto"));
            assertTrue(schemas.has("CreateInternshipPlacementRequest"));
            assertTrue(schemas.has("InternshipPlacementResponse"));
            assertTrue(schemas.has("CompanyInternResponse"));
            assertTrue(schemas.has("InternshipDetailResponse"));
            assertTrue(schemas.has("WeeklyAcceptedTaskResponse"));
            assertTrue(schemas.has("InternshipMentorCommentResponse"));
            assertTrue(schemas.has("CompanyInternDetailResponse"));
            assertTrue(schemas.has("CompanyInternBatchDetailResponse"));
            assertFalse(schemas.has("InternshipItem"));
            assertFalse(schemas.has("WeeklyAcceptedTaskView"));
            assertFalse(schemas.has("AcceptedTaskView"));
            assertFalse(schemas.has("MentorCommentView"));

            // Spot-check TT-04 PM Mentor Evaluation Link endpoints and schemas
            JsonNode createEvalLinkPost =
                    paths.path("/api/v1/integrations/pm/evaluation-links").path("post");
            assertTrue(createEvalLinkPost.path("security").isMissingNode());
            for (String code : new String[] {"201", "400", "401", "404"}) {
                assertTrue(
                        createEvalLinkPost.path("responses").has(code),
                        "Missing response code " + code + " on POST /evaluation-links");
            }
            for (String code : new String[] {"400", "401", "404"}) {
                assertEquals(
                        "#/components/schemas/ErrorResponse",
                        responseSchema(createEvalLinkPost.path("responses").path(code))
                                .path("$ref")
                                .asText());
            }

            JsonNode resolveEvalLinkGet = paths.path("/api/v1/evaluate/{token}").path("get");
            assertTrue(resolveEvalLinkGet.path("security").isMissingNode());
            for (String code : new String[] {"200", "400", "404", "409", "410"}) {
                assertTrue(
                        resolveEvalLinkGet.path("responses").has(code),
                        "Missing response code " + code + " on GET /evaluate/{token}");
            }
            for (String code : new String[] {"400", "404", "409", "410"}) {
                assertEquals(
                        "#/components/schemas/ErrorResponse",
                        responseSchema(resolveEvalLinkGet.path("responses").path(code))
                                .path("$ref")
                                .asText());
            }

            assertTrue(schemas.has("CreateEvaluationLinkRequest"));
            assertTrue(schemas.has("CreateEvaluationLinkResponse"));
            assertTrue(schemas.has("ResolveEvaluationLinkResponse"));
            assertTrue(schemas.has("EvaluationLinkUserResponse"));
            assertTrue(
                    schemas.path("ResolveEvaluationLinkResponse").path("properties").has("batchId"),
                    "ResolveEvaluationLinkResponse schema must expose batchId string");
            assertTrue(
                    schemas.path("ResolveEvaluationLinkResponse")
                            .path("properties")
                            .has("readOnly"),
                    "ResolveEvaluationLinkResponse schema must expose readOnly boolean");

            // Spot-check DN-02 HR JD Management & Skill Catalogue endpoints and schemas
            JsonNode skillsGet = paths.path("/api/v1/skills").path("get");
            assertTrue(skillsGet.path("security").toString().contains("bearerAuth"));
            assertTrue(skillsGet.path("responses").has("200"));
            assertTrue(skillsGet.path("responses").has("401"));
            assertTrue(skillsGet.path("responses").has("403"));
            assertTrue(
                    skillsGet
                            .path("responses")
                            .path("403")
                            .path("description")
                            .asText()
                            .contains("MUST_CHANGE_PASSWORD"));

            JsonNode jobsPost = paths.path("/api/v1/jobs").path("post");
            assertErrorResponsesAnd403(jobsPost, "HR", "400", "401", "403", "404");
            assertTrue(jobsPost.path("responses").has("201"));

            JsonNode jobPut = paths.path("/api/v1/jobs/{jobId}").path("put");
            assertErrorResponsesAnd403(jobPut, "HR", "400", "401", "403", "404", "409");
            assertTrue(jobPut.path("responses").has("200"));

            JsonNode jobSkillsPut = paths.path("/api/v1/jobs/{jobId}/skills").path("put");
            assertErrorResponsesAnd403(jobSkillsPut, "HR", "400", "401", "403", "404", "409");
            assertTrue(jobSkillsPut.path("responses").has("200"));

            JsonNode companyMeJobsGet = paths.path("/api/v1/companies/me/jobs").path("get");
            assertErrorResponsesAnd403(companyMeJobsGet, "HR", "400", "401", "403", "404");
            assertTrue(companyMeJobsGet.path("responses").has("200"));

            JsonNode jobSubmitPost = paths.path("/api/v1/jobs/{jobId}/submit").path("post");
            assertErrorResponsesAnd403(jobSubmitPost, "HR", "400", "401", "403", "404", "409");
            assertTrue(jobSubmitPost.path("responses").has("200"));

            JsonNode jobClosePost = paths.path("/api/v1/jobs/{jobId}/close").path("post");
            assertErrorResponsesAnd403(jobClosePost, "HR", "400", "401", "403", "404", "409");
            assertTrue(jobClosePost.path("responses").has("200"));

            assertTrue(schemas.has("SkillDto"));
            assertTrue(schemas.has("CreateJobRequest"));
            assertTrue(schemas.has("UpdateJobRequest"));
            assertTrue(schemas.has("JobSkillRequest"));
            assertTrue(schemas.has("JobDetailDto"));
            assertTrue(schemas.has("JobSkillDetailDto"));
            assertTrue(schemas.has("CompanyJobItemDto"));
            assertTrue(schemas.has("PageResponseCompanyJobItemDto"));

            // Spot-check DN-05 Staff Company Detail & HR Account Lock/Unlock endpoints and schemas
            JsonNode staffCompanyDetailGet = paths.path("/api/v1/staff/companies/{id}").path("get");
            assertErrorResponsesAnd403(staffCompanyDetailGet, "STAFF", "400", "401", "403", "404");
            assertTrue(staffCompanyDetailGet.path("responses").has("200"));

            JsonNode hrLockPost = paths.path("/api/v1/staff/hr-accounts/{id}/lock").path("post");
            assertErrorResponsesAnd403(hrLockPost, "STAFF", "400", "401", "403", "404", "409");
            assertTrue(hrLockPost.path("responses").has("200"));

            JsonNode hrUnlockPost =
                    paths.path("/api/v1/staff/hr-accounts/{id}/unlock").path("post");
            assertErrorResponsesAnd403(hrUnlockPost, "STAFF", "400", "401", "403", "404", "409");
            assertTrue(hrUnlockPost.path("responses").has("200"));

            assertTrue(schemas.has("StaffCompanyDetailResponse"));
            assertTrue(schemas.has("HrAccountDetailResponse"));
            assertTrue(schemas.has("LockHrAccountRequest"));
            assertTrue(
                    schemas.path("CompanyResponse").path("properties").has("hrCount"),
                    "CompanyResponse schema must expose hrCount");
            assertTrue(
                    schemas.path("CompanyResponse").path("properties").has("jobCount"),
                    "CompanyResponse schema must expose jobCount");

            // Spot-check DN-06 Job Skill Match endpoints and schemas
            JsonNode matchMeGet = paths.path("/api/v1/jobs/{id}/match/me").path("get");
            assertErrorResponsesAnd403(matchMeGet, "CANDIDATE", "400", "401", "403", "404");
            assertTrue(matchMeGet.path("responses").has("200"));

            JsonNode matchCandidateGet = paths.path("/api/v1/jobs/{id}/match/{userId}").path("get");
            assertErrorResponsesAnd403(matchCandidateGet, "HR", "400", "401", "403", "404");
            assertErrorResponsesAnd403(matchCandidateGet, "STAFF", "400", "401", "403", "404");
            assertTrue(matchCandidateGet.path("responses").has("200"));

            assertTrue(schemas.has("JobMatchResponse"));
            assertTrue(schemas.has("JobMatchSkillItemDto"));

            // Spot-check DN-03 HR Sourcing, Shortlist, Job Invitation & Candidate Invitation
            // endpoints
            JsonNode jobsSummaryGet = paths.path("/api/v1/companies/me/jobs/summary").path("get");
            assertErrorResponsesAnd403(jobsSummaryGet, "HR", "400", "401", "403", "404");
            assertTrue(jobsSummaryGet.path("responses").has("200"));

            JsonNode jobCandidatesGet = paths.path("/api/v1/jobs/{id}/candidates").path("get");
            assertErrorResponsesAnd403(jobCandidatesGet, "HR", "400", "401", "403", "404");
            assertTrue(jobCandidatesGet.path("responses").has("200"));

            JsonNode shortlistGet = paths.path("/api/v1/jobs/{id}/shortlist").path("get");
            assertErrorResponsesAnd403(shortlistGet, "HR", "400", "401", "403", "404");
            assertTrue(shortlistGet.path("responses").has("200"));

            JsonNode shortlistPost =
                    paths.path("/api/v1/jobs/{id}/shortlist/{userId}").path("post");
            assertErrorResponsesAnd403(shortlistPost, "HR", "400", "401", "403", "404");
            assertTrue(shortlistPost.path("responses").has("201"));

            JsonNode shortlistDelete =
                    paths.path("/api/v1/jobs/{id}/shortlist/{userId}").path("delete");
            assertErrorResponsesAnd403(shortlistDelete, "HR", "400", "401", "403", "404");
            assertTrue(shortlistDelete.path("responses").has("204"));

            JsonNode invitePost = paths.path("/api/v1/jobs/{id}/invite/{userId}").path("post");
            assertErrorResponsesAnd403(invitePost, "HR", "400", "401", "403", "404", "409");
            assertTrue(invitePost.path("responses").has("201"));

            JsonNode myInvitationsGet = paths.path("/api/v1/me/invitations").path("get");
            assertErrorResponsesAnd403(myInvitationsGet, "CANDIDATE", "401", "403");
            assertTrue(myInvitationsGet.path("responses").has("200"));

            JsonNode declineInvitationPost =
                    paths.path("/api/v1/me/invitations/{id}/decline").path("post");
            assertErrorResponsesAnd403(
                    declineInvitationPost, "CANDIDATE", "400", "401", "403", "404", "409");
            assertTrue(declineInvitationPost.path("responses").has("200"));

            assertTrue(schemas.has("HrJobApplicationSummaryDto"));
            assertTrue(schemas.has("JobApplicationStatusCountsDto"));
            assertTrue(schemas.has("SourcedCandidateDto"));
            assertTrue(schemas.has("ShortlistCandidateDto"));
            assertTrue(schemas.has("JobInvitationDto"));
            assertTrue(schemas.has("CandidateInvitationDto"));

            int pathCount = paths.size();
            int operationCount = 0;
            for (var pathEntry : paths.properties()) {
                operationCount += pathEntry.getValue().size();
            }
            // 176 paths / 204 operations before AI-04; AI-04 adds 3 paths (/me/conversations,
            // /me/conversations/{id}/messages, /me/conversations/{id}/messages/stream) and 5 ops.
            assertEquals(179, pathCount, "Default /api/api-docs path count mismatch");
            assertEquals(209, operationCount, "Default /api/api-docs operation count mismatch");

            // Spot-check AI-04 AI Career Assistant endpoints & schemas
            JsonNode conversationsGet = paths.path("/api/v1/me/conversations").path("get");
            assertErrorResponsesAnd403(conversationsGet, "CANDIDATE", "401", "403");
            assertTrue(conversationsGet.path("responses").has("200"));

            JsonNode conversationsPost = paths.path("/api/v1/me/conversations").path("post");
            assertErrorResponsesAnd403(
                    conversationsPost, "CANDIDATE", "400", "401", "403", "404", "409", "429");
            assertTrue(conversationsPost.path("responses").has("201"));

            JsonNode convMessagesGet =
                    paths.path("/api/v1/me/conversations/{id}/messages").path("get");
            assertErrorResponsesAnd403(convMessagesGet, "CANDIDATE", "401", "403", "404");
            assertTrue(convMessagesGet.path("responses").has("200"));

            JsonNode convMessagesPost =
                    paths.path("/api/v1/me/conversations/{id}/messages").path("post");
            assertErrorResponsesAnd403(
                    convMessagesPost, "CANDIDATE", "400", "401", "403", "404", "409", "429");
            assertTrue(convMessagesPost.path("responses").has("200"));

            JsonNode convStreamPost =
                    paths.path("/api/v1/me/conversations/{id}/messages/stream").path("post");
            assertErrorResponsesAnd403(
                    convStreamPost, "CANDIDATE", "400", "401", "403", "404", "409", "429");
            assertTrue(convStreamPost.path("responses").has("200"));

            assertTrue(schemas.has("AiQuotaStatusDto"));
            assertTrue(schemas.has("ChatConversationListResponse"));
            assertTrue(schemas.has("ChatConversationResponse"));
            assertTrue(schemas.has("ChatConversationMessagesResponse"));
            assertTrue(schemas.has("SendChatMessageResponse"));

            // Spot-check UT-05 Recruitment Reports & Excel Export endpoints & schemas
            JsonNode reportGet = paths.path("/api/v1/reports/recruitment").path("get");
            assertErrorResponsesAnd403(reportGet, "HR", "400", "401", "403");
            assertErrorResponsesAnd403(reportGet, "STAFF", "400", "401", "403");
            assertTrue(reportGet.path("responses").has("200"));

            JsonNode reportExportGet = paths.path("/api/v1/reports/recruitment/export").path("get");
            assertErrorResponsesAnd403(reportExportGet, "HR", "400", "401", "403");
            assertErrorResponsesAnd403(reportExportGet, "STAFF", "400", "401", "403");
            assertTrue(reportExportGet.path("responses").has("200"));

            assertTrue(schemas.has("RecruitmentReportResponse"));
            assertTrue(schemas.has("RecruitmentReportTotalsDto"));
            assertTrue(schemas.has("RecruitmentFunnelStepDto"));
            assertTrue(schemas.has("RecruitmentReportJobRowDto"));
            assertTrue(schemas.has("RecruitmentReportCompanyRowDto"));
            assertTrue(schemas.has("RecruitmentReportDayRowDto"));

            // Spot-check UT-03 Contact Protection endpoints & schemas
            JsonNode candidatesSearchGet = paths.path("/api/v1/candidates").path("get");
            assertErrorResponsesAnd403(candidatesSearchGet, "HR", "400", "401", "403");
            assertTrue(candidatesSearchGet.path("responses").has("200"));

            JsonNode candidateDetailGet = paths.path("/api/v1/candidates/{userId}").path("get");
            assertErrorResponsesAnd403(candidateDetailGet, "HR", "400", "401", "403", "404");
            assertTrue(candidateDetailGet.path("responses").has("200"));

            JsonNode contactRequestPost =
                    paths.path("/api/v1/candidates/{userId}/contact-requests").path("post");
            assertErrorResponsesAnd403(contactRequestPost, "HR", "400", "401", "403", "404", "409");
            assertTrue(contactRequestPost.path("responses").has("201"));

            JsonNode candidateContactGet =
                    paths.path("/api/v1/candidates/{userId}/contact").path("get");
            assertErrorResponsesAnd403(candidateContactGet, "HR", "400", "401", "403", "404");
            assertTrue(candidateContactGet.path("responses").has("200"));
            assertTrue(
                    candidateContactGet
                            .path("responses")
                            .path("403")
                            .path("description")
                            .asText()
                            .contains("CONTACT_LOCKED"));

            JsonNode myContactLogsGet = paths.path("/api/v1/me/contact-access-logs").path("get");
            assertErrorResponsesAnd403(myContactLogsGet, "CANDIDATE", "400", "401", "403");
            assertTrue(myContactLogsGet.path("responses").has("200"));

            JsonNode staffContactReqGet = paths.path("/api/v1/staff/contact-requests").path("get");
            assertErrorResponsesAnd403(staffContactReqGet, "STAFF", "400", "401", "403");
            assertTrue(staffContactReqGet.path("responses").has("200"));

            JsonNode ut03ContactApprovePost =
                    paths.path("/api/v1/staff/contact-requests/{id}/approve").path("post");
            assertErrorResponsesAnd403(
                    ut03ContactApprovePost, "STAFF", "400", "401", "403", "404", "409");
            assertTrue(ut03ContactApprovePost.path("responses").has("200"));

            JsonNode ut03ContactRejectPost =
                    paths.path("/api/v1/staff/contact-requests/{id}/reject").path("post");
            assertErrorResponsesAnd403(
                    ut03ContactRejectPost, "STAFF", "400", "401", "403", "404", "409");
            assertTrue(ut03ContactRejectPost.path("responses").has("200"));

            JsonNode staffContactLogsGet =
                    paths.path("/api/v1/staff/contact-access-logs").path("get");
            assertErrorResponsesAnd403(staffContactLogsGet, "STAFF", "400", "401", "403");
            assertTrue(staffContactLogsGet.path("responses").has("200"));

            assertTrue(schemas.has("HrCandidateSummaryResponse"));
            assertTrue(schemas.has("ContactRequestResponse"));
            assertTrue(schemas.has("CandidateContactResponse"));
            assertTrue(schemas.has("StaffContactAccessLogResponse"));
            assertTrue(schemas.has("CandidateContactAccessLogResponse"));

            int publicPathCount = publicPaths.size();
            int publicOperationCount = 0;
            for (var pathEntry : publicPaths.properties()) {
                publicOperationCount += pathEntry.getValue().size();
            }
            assertEquals(4, publicPathCount, "public-jobs OpenAPI path count mismatch");
            assertEquals(4, publicOperationCount, "public-jobs OpenAPI operation count mismatch");
        }

        private void assertErrorResponsesAnd403(
                JsonNode operation, String expectedRole, String... codes) {
            JsonNode responses = operation.path("responses");
            for (String code : codes) {
                assertTrue(responses.has(code), "Missing response code " + code);
                assertEquals(
                        "#/components/schemas/ErrorResponse",
                        responseSchema(responses.path(code)).path("$ref").asText());
            }
            String desc403 = responses.path("403").path("description").asText();
            assertTrue(desc403.contains(expectedRole), "403 must mention role " + expectedRole);
            assertTrue(
                    desc403.contains("MUST_CHANGE_PASSWORD"),
                    "403 must mention MUST_CHANGE_PASSWORD");
        }

        private JsonNode responseSchema(JsonNode responseNode) {
            JsonNode content = responseNode.path("content");
            if (content.has("application/json")) {
                return content.path("application/json").path("schema");
            }
            return content.path("*/*").path("schema");
        }

        @Test
        @DisplayName(
                "/api/docs, Swagger UI assets, /api/api-docs/swagger-config, and legacy redirects serve cleanly in dev")
        void shouldServeSwaggerUiAndAssetsUnderApiPrefixAndLegacyRoutes() throws Exception {
            mockMvc.perform(get("/api/docs"))
                    .andExpect(status().isFound())
                    .andExpect(header().string("Location", "/api/swagger-ui/index.html"));

            mockMvc.perform(get("/api/swagger-ui/index.html"))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Content-Type", containsString("text/html")));

            mockMvc.perform(get("/api/swagger-ui/swagger-ui.css"))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Content-Type", containsString("text/css")));

            mockMvc.perform(get("/api/swagger-ui/swagger-initializer.js"))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Content-Type", containsString("javascript")));

            mockMvc.perform(get("/api/api-docs/swagger-config"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.url").value("/api/api-docs"))
                    .andExpect(jsonPath("$.urls[?(@.url == '/api/api-docs')]").exists())
                    .andExpect(
                            jsonPath("$.urls[?(@.url == '/api/api-docs/public-jobs')]").exists());

            mockMvc.perform(get("/swagger-ui.html"))
                    .andExpect(status().isFound())
                    .andExpect(header().string("Location", "/api/docs"));

            mockMvc.perform(get("/api-docs/swagger-config"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.url").value("/api/api-docs"))
                    .andExpect(jsonPath("$.urls[?(@.url == '/api/api-docs')]").exists())
                    .andExpect(
                            jsonPath("$.urls[?(@.url == '/api/api-docs/public-jobs')]").exists());
        }
    }

    @Nested
    @SpringBootTest(
            webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
            properties = {
                "CORS_ALLOWED_ORIGINS=http://localhost:3000",
                "EXTERNAL_BASE_URL=https://mock.example.com",
                "EXTERNAL_SERVICE_KEY=prod-secret-service-key-999",
                "JWT_SECRET=super-secure-production-jwt-secret-key-32-bytes-minimum!",
                "CLOUDINARY_CLOUD_NAME=prod-rikkei-cloud",
                "CLOUDINARY_API_KEY=prod-cloudinary-key-123",
                "CLOUDINARY_API_SECRET=prod-cloudinary-secret-xyz-987",
                "CLOUDINARY_API_BASE_URL=https://api.cloudinary.com/v1_1",
                "CLOUDINARY_DELIVERY_BASE_URL=https://res.cloudinary.com/prod-rikkei-cloud/image/upload",
                "APP_FRONTEND_URL=https://rikkeijobs.com",
                "APP_MAIL_FROM=no-reply@rikkeijobs.com",
                "APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=true",
                "APP_SECURITY_RATE_LIMIT_TRUSTED_PROXIES=127.0.0.1"
            })
    @Testcontainers
    @ActiveProfiles("prod")
    @DisplayName("Prod Profile Disables All /api/docs and Legacy OpenAPI Routes")
    class ProdOpenApiDisabledTests {

        @Container
        static PostgreSQLContainer prodPostgres = new PostgreSQLContainer("postgres:18.6-alpine");

        @DynamicPropertySource
        static void configureProperties(DynamicPropertyRegistry registry) {
            registry.add("SPRING_DATASOURCE_URL", prodPostgres::getJdbcUrl);
            registry.add("SPRING_DATASOURCE_USERNAME", prodPostgres::getUsername);
            registry.add("SPRING_DATASOURCE_PASSWORD", prodPostgres::getPassword);
            registry.add("spring.datasource.url", prodPostgres::getJdbcUrl);
            registry.add("spring.datasource.username", prodPostgres::getUsername);
            registry.add("spring.datasource.password", prodPostgres::getPassword);
        }

        @Autowired private WebApplicationContext context;
        private MockMvc mockMvc;

        @BeforeEach
        void setUp() {
            mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        }

        @Test
        @DisplayName("All OpenAPI and Swagger UI endpoints return 404 NOT_FOUND in prod")
        void shouldReturn404ForAllOpenApiRoutesInProd() throws Exception {
            for (String route :
                    new String[] {
                        "/api/docs",
                        "/api/api-docs",
                        "/api/api-docs/public-jobs",
                        "/api/api-docs.yaml/public-jobs",
                        "/api/api-docs/swagger-config",
                        "/api/swagger-ui/index.html",
                        "/api-docs",
                        "/api-docs/swagger-config",
                        "/swagger-ui.html"
                    }) {
                mockMvc.perform(get(route))
                        .andExpect(status().isNotFound())
                        .andExpect(jsonPath("$.code").value("NOT_FOUND"));
            }
        }
    }
}
