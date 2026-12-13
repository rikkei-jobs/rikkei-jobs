package com.rikkei.jobs.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.ai.dto.AiConfigDto;
import com.rikkei.jobs.ai.service.AiConfigService;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * AI-02 on a real PostgreSQL with AI_PROVIDER=mock: draft generation warns about fabricated facts,
 * accept writes the CV, discard leaves it untouched, and every route is owner-scoped.
 */
@SpringBootTest
@Testcontainers
@ActiveProfiles("dev")
class AiCvDraftIntegrationTest {

    private static final String SEED_SUMMARY =
            "Sinh viên kỹ sư phần mềm, tập trung vào Java và Spring Boot.";
    private static final long BACKEND_CV_ID = 1L;

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("ai.provider", () -> "mock");
        registry.add("ai.openai.api-key", () -> "");
        registry.add("ai.gemini.api-key", () -> "");
        registry.add("ai.claude.api-key", () -> "");
    }

    @Autowired private WebApplicationContext context;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private UserRepository users;
    @Autowired private JwtService jwt;
    @Autowired private AiConfigService config;

    private MockMvc mvc;

    @BeforeEach
    void setUp() throws Exception {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        jdbc.update("DELETE FROM ai_usage");
        jdbc.update("DELETE FROM ai_drafts");
        jdbc.update("DELETE FROM ai_config");
        config.evictCache();
        jdbc.update(
                "UPDATE candidate_profiles SET summary = ?, version = version + 1 WHERE user_id = 1",
                SEED_SUMMARY);
        // The seeded CV ids are stable in the dev profile; resolve by token to be explicit.
        Long cvId =
                jdbc.queryForObject(
                        "SELECT id FROM cvs WHERE public_token = 'hs04-dev-cand1-backend-token-01'",
                        Long.class);
        assertNotNull(cvId);
        assertEquals(BACKEND_CV_ID, cvId);
    }

    private RequestPostProcessor bearer(String email) {
        String token =
                jwt.generateToken(users.findByEmail(email + "@rikkeijobs.test").orElseThrow());
        return request -> {
            request.addHeader("Authorization", "Bearer " + token);
            return request;
        };
    }

    @Test
    @DisplayName("Mock summary draft warns about Kubernetes and 30%, then accept writes the CV")
    void summaryDraftWarnsAndAcceptWritesProfile() throws Exception {
        String body =
                mvc.perform(
                                post("/api/v1/cvs/1/ai-write")
                                        .with(bearer("candidate1"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"section\":\"SUMMARY\"}"))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.section").value("SUMMARY"))
                        .andExpect(jsonPath("$.status").value("DRAFT"))
                        .andExpect(jsonPath("$.currentText").value(SEED_SUMMARY))
                        .andExpect(jsonPath("$.warnings.length()").value(2))
                        .andExpect(jsonPath("$.warnings[0].kind").value("UNSUPPORTED_CLAIM"))
                        .andExpect(jsonPath("$.warnings[0].value").value("Kubernetes"))
                        .andExpect(jsonPath("$.warnings[1].kind").value("NUMERIC_CLAIM"))
                        .andExpect(jsonPath("$.warnings[1].value").value("30"))
                        .andExpect(
                                jsonPath("$.output")
                                        .value(org.hamcrest.Matchers.containsString("Kubernetes")))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        long draftId =
                new com.fasterxml.jackson.databind.ObjectMapper()
                        .readTree(body)
                        .path("id")
                        .asLong();

        // The CV did not change on write.
        assertEquals(SEED_SUMMARY, profileSummary());

        mvc.perform(post("/api/v1/ai-drafts/" + draftId + "/accept").with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACCEPTED"));
        String acceptedSummary = profileSummary();
        assertNotEquals(SEED_SUMMARY, acceptedSummary);
        assertTrue(acceptedSummary.contains("Kubernetes"));
        assertTrue(acceptedSummary.contains("Spring Boot"));

        // The CV preview now shows the accepted text in the SUMMARY section.
        mvc.perform(get("/api/v1/cvs/1/preview").with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary").value(acceptedSummary));

        // Accepting twice is rejected with 409.
        mvc.perform(post("/api/v1/ai-drafts/" + draftId + "/accept").with(bearer("candidate1")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("AI_DRAFT_ALREADY_RESOLVED"));
    }

    @Test
    @DisplayName("Discarding a project draft leaves the project description untouched")
    void discardKeepsProjectUnchanged() throws Exception {
        long projectId =
                jdbc.queryForObject(
                        "SELECT id FROM portfolio_projects WHERE user_id = 1 AND source ="
                                + " 'PERSONAL' ORDER BY sort_order, id LIMIT 1",
                        Long.class);
        String original =
                jdbc.queryForObject(
                        "SELECT description FROM portfolio_projects WHERE id = ?",
                        String.class,
                        projectId);

        String body =
                mvc.perform(
                                post("/api/v1/cvs/1/ai-write")
                                        .with(bearer("candidate1"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                "{\"section\":\"PROJECT\",\"projectId\":"
                                                        + projectId
                                                        + "}"))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.section").value("PROJECT"))
                        .andExpect(jsonPath("$.projectId").value(projectId))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        long draftId =
                new com.fasterxml.jackson.databind.ObjectMapper()
                        .readTree(body)
                        .path("id")
                        .asLong();

        mvc.perform(post("/api/v1/ai-drafts/" + draftId + "/discard").with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DISCARDED"));

        assertEquals(
                original,
                jdbc.queryForObject(
                        "SELECT description FROM portfolio_projects WHERE id = ?",
                        String.class,
                        projectId));

        // A discarded draft cannot be accepted afterwards.
        mvc.perform(post("/api/v1/ai-drafts/" + draftId + "/accept").with(bearer("candidate1")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("AI_DRAFT_ALREADY_RESOLVED"));
    }

    @Test
    @DisplayName("Accepting a project draft rewrites only the description")
    void acceptProjectDraftRewritesDescription() throws Exception {
        long projectId =
                jdbc.queryForObject(
                        "SELECT id FROM portfolio_projects WHERE user_id = 1 AND source ="
                                + " 'PERSONAL' ORDER BY sort_order, id LIMIT 1",
                        Long.class);
        String nameBefore =
                jdbc.queryForObject(
                        "SELECT name FROM portfolio_projects WHERE id = ?",
                        String.class,
                        projectId);
        String techBefore =
                jdbc.queryForObject(
                        "SELECT tech_stack FROM portfolio_projects WHERE id = ?",
                        String.class,
                        projectId);

        String body =
                mvc.perform(
                                post("/api/v1/cvs/1/ai-write")
                                        .with(bearer("candidate1"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                "{\"section\":\"PROJECT\",\"projectId\":"
                                                        + projectId
                                                        + "}"))
                        .andExpect(status().isCreated())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        long draftId =
                new com.fasterxml.jackson.databind.ObjectMapper()
                        .readTree(body)
                        .path("id")
                        .asLong();

        mvc.perform(post("/api/v1/ai-drafts/" + draftId + "/accept").with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACCEPTED"));

        assertEquals(
                "Lập trình viên Backend với nền tảng Java, Spring Boot và SQL vững chắc, đã xây"
                        + " dựng REST API và phối hợp tốt trong nhóm phát triển. Thành thạo triển"
                        + " khai Kubernetes cho hệ thống lớn, giúp rút ngắn 30% thời gian phản hồi.",
                jdbc.queryForObject(
                        "SELECT description FROM portfolio_projects WHERE id = ?",
                        String.class,
                        projectId));
        assertEquals(
                nameBefore,
                jdbc.queryForObject(
                        "SELECT name FROM portfolio_projects WHERE id = ?",
                        String.class,
                        projectId));
        assertEquals(
                techBefore,
                jdbc.queryForObject(
                        "SELECT tech_stack FROM portfolio_projects WHERE id = ?",
                        String.class,
                        projectId));
    }

    @Test
    @DisplayName("History returns every draft of the CV, newest first, with pagination")
    void historyListsAllDraftsNewestFirst() throws Exception {
        createSummaryDraft();
        createSummaryDraft();

        mvc.perform(get("/api/v1/cvs/1/ai-drafts?page=1&size=20").with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(2))
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].status").value("DRAFT"))
                .andExpect(jsonPath("$.items[0].currentText").value(SEED_SUMMARY));

        long newerId = jdbc.queryForObject("SELECT max(id) FROM ai_drafts", Long.class);
        long olderId = jdbc.queryForObject("SELECT min(id) FROM ai_drafts", Long.class);
        assertEquals(
                newerId,
                jdbc.queryForObject(
                        "SELECT id FROM ai_drafts ORDER BY created_at DESC, id DESC LIMIT 1",
                        Long.class));
        assertTrue(newerId > olderId);

        mvc.perform(get("/api/v1/cvs/1/ai-drafts?page=1&size=1").with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.totalPages").value(2));
        mvc.perform(get("/api/v1/cvs/1/ai-drafts?page=0").with(bearer("candidate1")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        mvc.perform(get("/api/v1/cvs/1/ai-drafts?size=101").with(bearer("candidate1")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    @DisplayName("A target JD is accepted and stored, while a closed or draft JD returns 404")
    void targetJobIsValidated() throws Exception {
        mvc.perform(
                        post("/api/v1/cvs/1/ai-write")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"section\":\"SUMMARY\",\"jobId\":4}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.targetJobId").value(4));

        // Job 11 is DRAFT, job 12 is expired: neither is open for candidates.
        for (long closedJob : new long[] {11L, 12L}) {
            mvc.perform(
                            post("/api/v1/cvs/1/ai-write")
                                    .with(bearer("candidate1"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            "{\"section\":\"SUMMARY\",\"jobId\":"
                                                    + closedJob
                                                    + "}"))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        }
    }

    @Test
    @DisplayName("Invalid section/project combinations return 400")
    void invalidSectionOrProjectReturns400() throws Exception {
        mvc.perform(
                        post("/api/v1/cvs/1/ai-write")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"section\":\"SKILLS\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        mvc.perform(
                        post("/api/v1/cvs/1/ai-write")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"section\":\"SUMMARY\",\"projectId\":5}"))
                .andExpect(status().isBadRequest());
        mvc.perform(
                        post("/api/v1/cvs/1/ai-write")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"section\":\"PROJECT\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(
                        post("/api/v1/cvs/1/ai-write")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"section\":\"PROJECT\",\"projectId\":999999}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    @DisplayName("Foreign CVs and drafts are 404, HR is 403 and anonymous is 401")
    void ownershipAndRoleBoundaries() throws Exception {
        createSummaryDraft();
        long draftId = jdbc.queryForObject("SELECT max(id) FROM ai_drafts", Long.class);

        mvc.perform(
                        post("/api/v1/cvs/1/ai-write")
                                .with(bearer("candidate2"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"section\":\"SUMMARY\"}"))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/cvs/1/ai-drafts").with(bearer("candidate2")))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/v1/ai-drafts/" + draftId + "/accept").with(bearer("candidate2")))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/v1/ai-drafts/" + draftId + "/discard").with(bearer("candidate2")))
                .andExpect(status().isNotFound());

        mvc.perform(
                        post("/api/v1/cvs/1/ai-write")
                                .with(bearer("hr1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"section\":\"SUMMARY\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("MUST_CHANGE_PASSWORD"));
        mvc.perform(get("/api/v1/cvs/1/ai-drafts").with(bearer("hr1")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("MUST_CHANGE_PASSWORD"));
        mvc.perform(post("/api/v1/ai-drafts/" + draftId + "/accept").with(bearer("hr1")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("MUST_CHANGE_PASSWORD"));
        mvc.perform(post("/api/v1/ai-drafts/" + draftId + "/discard").with(bearer("hr1")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("MUST_CHANGE_PASSWORD"));

        for (String roleAccount : List.of("hr2", "staff1", "mentor1", "admin1")) {
            mvc.perform(
                            post("/api/v1/cvs/1/ai-write")
                                    .with(bearer(roleAccount))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"section\":\"SUMMARY\"}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
            mvc.perform(get("/api/v1/cvs/1/ai-drafts").with(bearer(roleAccount)))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
            mvc.perform(post("/api/v1/ai-drafts/" + draftId + "/accept").with(bearer(roleAccount)))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
            mvc.perform(post("/api/v1/ai-drafts/" + draftId + "/discard").with(bearer(roleAccount)))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        }

        mvc.perform(
                        post("/api/v1/cvs/1/ai-write")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"section\":\"SUMMARY\"}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/cvs/1/ai-drafts")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/ai-drafts/" + draftId + "/accept"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/ai-drafts/" + draftId + "/discard"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Self-declared-only skills are excluded from input_snapshot")
    void selfDeclaredOnlySkillsAreExcludedFromSnapshot() throws Exception {
        String body =
                mvc.perform(
                                post("/api/v1/cvs/1/ai-write")
                                        .with(bearer("candidate1"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"section\":\"SUMMARY\"}"))
                        .andExpect(status().isCreated())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        long draftId = new ObjectMapper().readTree(body).path("id").asLong();
        String snapshotJson =
                jdbc.queryForObject(
                        "SELECT input_snapshot::text FROM ai_drafts WHERE id = ?",
                        String.class,
                        draftId);
        JsonNode skills = new ObjectMapper().readTree(snapshotJson).path("snapshot").path("skills");
        assertTrue(skills.isArray() && skills.size() > 0);
        List<String> codes = new ArrayList<>();
        for (JsonNode skill : skills) {
            assertTrue(
                    skill.path("verified").asBoolean(),
                    "Every skill in input_snapshot must be verified");
            codes.add(skill.path("code").asText());
        }
        assertTrue(codes.contains("JAVA"));
        // COMMUNICATION and ENGLISH are self-declared only in V4 dev seed for candidate1.
        assertTrue(!codes.contains("COMMUNICATION"));
        assertTrue(!codes.contains("ENGLISH"));
    }

    @Test
    @DisplayName("Concurrent accept resolves exactly once with 200 and once with 409")
    void concurrentAcceptAllowsOnlyOneWinner() throws Exception {
        String body =
                mvc.perform(
                                post("/api/v1/cvs/1/ai-write")
                                        .with(bearer("candidate1"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"section\":\"SUMMARY\"}"))
                        .andExpect(status().isCreated())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        long draftId = new ObjectMapper().readTree(body).path("id").asLong();

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<MvcResult>> futures = new ArrayList<>();
        try (var pool = Executors.newFixedThreadPool(2)) {
            for (int i = 0; i < 2; i++) {
                futures.add(
                        pool.submit(
                                () -> {
                                    ready.countDown();
                                    start.await();
                                    return mvc.perform(
                                                    post("/api/v1/ai-drafts/" + draftId + "/accept")
                                                            .with(bearer("candidate1")))
                                            .andReturn();
                                }));
            }
            ready.await();
            start.countDown();
            List<Integer> statuses = new ArrayList<>();
            List<String> codes = new ArrayList<>();
            for (Future<MvcResult> future : futures) {
                MvcResult res = future.get();
                statuses.add(res.getResponse().getStatus());
                codes.add(
                        new ObjectMapper()
                                .readTree(res.getResponse().getContentAsString())
                                .path("code")
                                .asText());
            }
            assertEquals(1, statuses.stream().filter(s -> s == 200).count());
            assertEquals(1, statuses.stream().filter(s -> s == 409).count());
            assertTrue(codes.contains("AI_DRAFT_ALREADY_RESOLVED"));
        }
    }

    @Test
    @DisplayName(
            "Disabled AI returns 409 AI_DISABLED and exhausted daily quota returns 429 RATE_LIMITED")
    void disabledAiReturns409AndExceededQuotaReturns429() throws Exception {
        AiConfigDto current = config.get();
        mvc.perform(
                        put("/api/v1/admin/ai-config")
                                .with(bearer("admin1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"provider\":\"MOCK\",\"model\":\"mock\",\"temperature\":0.3,"
                                                + "\"maxTokens\":150,\"dailyLimitPerUser\":1,"
                                                + "\"enabled\":false,\"version\":"
                                                + current.version()
                                                + "}"))
                .andExpect(status().isOk());

        mvc.perform(
                        post("/api/v1/cvs/1/ai-write")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"section\":\"SUMMARY\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("AI_DISABLED"));

        AiConfigDto disabled = config.get();
        mvc.perform(
                        put("/api/v1/admin/ai-config")
                                .with(bearer("admin1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"provider\":\"MOCK\",\"model\":\"mock\",\"temperature\":0.3,"
                                                + "\"maxTokens\":150,\"dailyLimitPerUser\":1,"
                                                + "\"enabled\":true,\"version\":"
                                                + disabled.version()
                                                + "}"))
                .andExpect(status().isOk());

        mvc.perform(
                        post("/api/v1/cvs/1/ai-write")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"section\":\"SUMMARY\"}"))
                .andExpect(status().isCreated());

        mvc.perform(
                        post("/api/v1/cvs/1/ai-write")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"section\":\"SUMMARY\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"));
    }

    private void createSummaryDraft() throws Exception {
        mvc.perform(
                        post("/api/v1/cvs/1/ai-write")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"section\":\"SUMMARY\"}"))
                .andExpect(status().isCreated());
    }

    private String profileSummary() {
        return jdbc.queryForObject(
                "SELECT summary FROM candidate_profiles WHERE user_id = 1", String.class);
    }
}
