package com.rikkei.jobs.integration.pm.controller;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.identity.MutableClock;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
            "app.sync.on-open-enabled=false",
            "app.sync.nightly-cron=-",
            "external.api.service-key=test-tt04-service-key",
            "app.frontend-url=https://jobs.rikkei.edu.vn"
        })
@Testcontainers
@ActiveProfiles("dev")
@DisplayName("TT-04 PM Mentor Evaluation Link Integration Tests")
class PmEvaluationLinkControllerIntegrationTest {

    private static final Instant BASE_INSTANT = Instant.parse("2026-12-01T08:00:00Z");
    private static final String SERVICE_KEY = "test-tt04-service-key";

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @TestConfiguration
    static class MutableClockConfig {
        @Bean
        @Primary
        Clock testClock() {
            return new MutableClock(BASE_INSTANT, ZoneOffset.UTC);
        }
    }

    @Autowired private WebApplicationContext context;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private Clock clock;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        ((MutableClock) clock).setInstant(BASE_INSTANT);
        cleanTestArtifacts();
    }

    @AfterEach
    void tearDown() {
        ((MutableClock) clock).setInstant(BASE_INSTANT);
        jdbcTemplate.update(
                "UPDATE evaluation_templates SET active = TRUE WHERE context = 'INTERNSHIP'");
        jdbcTemplate.update("UPDATE users SET status = 'ACTIVE', locked_until = NULL WHERE id = 9");
        cleanTestArtifacts();
    }

    private void cleanTestArtifacts() {
        jdbcTemplate.update("DELETE FROM evaluation_links");
        jdbcTemplate.update("DELETE FROM evaluation_scores WHERE evaluation_id > 3");
        jdbcTemplate.update("DELETE FROM evaluations WHERE id > 3");
        jdbcTemplate.update("DELETE FROM internships WHERE batch_id LIKE 'IOC-TT04-%'");
        jdbcTemplate.update("DELETE FROM users WHERE id > 9");
    }

    @Test
    @DisplayName(
            "POST /integrations/pm/evaluation-links enforces X-Service-Key (401), validates input (400), and stores only SHA-256 hash")
    void shouldEnforceServiceKeyAndStoreOnlySha256Hash() throws Exception {
        String validBody =
                """
                {
                  "mentorEmail": "mentor-ioc@rikkei.edu.vn",
                  "lmsUserId": "lms-sv-003",
                  "batchId": "IOC-JB-2026-09"
                }
                """;

        // Missing, blank, and wrong X-Service-Key -> 401 INVALID_SERVICE_KEY
        mockMvc.perform(
                        post("/api/v1/integrations/pm/evaluation-links")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(validBody))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_SERVICE_KEY"));

        mockMvc.perform(
                        post("/api/v1/integrations/pm/evaluation-links")
                                .header("X-Service-Key", "   ")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(validBody))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_SERVICE_KEY"));

        mockMvc.perform(
                        post("/api/v1/integrations/pm/evaluation-links")
                                .header("X-Service-Key", "wrong-key")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(validBody))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_SERVICE_KEY"));

        // Invalid hidden/control character in batchId -> 400 VALIDATION_ERROR
        mockMvc.perform(
                        post("/api/v1/integrations/pm/evaluation-links")
                                .header("X-Service-Key", SERVICE_KEY)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        """
                                        {
                                          "mentorEmail": "mentor-ioc@rikkei.edu.vn",
                                          "lmsUserId": "lms-sv-003",
                                          "batchId": "IOC\\u200B-BAD"
                                        }
                                        """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Wrong HTTP method preserves 405 METHOD_NOT_ALLOWED
        mockMvc.perform(get("/api/v1/integrations/pm/evaluation-links"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.code").value("METHOD_NOT_ALLOWED"));

        // Valid request -> 201 Created, high-entropy URL-safe token, DB stores 64-char SHA-256 only
        MvcResult created =
                mockMvc.perform(
                                post("/api/v1/integrations/pm/evaluation-links")
                                        .header("X-Service-Key", SERVICE_KEY)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(validBody))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.url").isString())
                        .andReturn();

        JsonNode createdJson = objectMapper.readTree(created.getResponse().getContentAsString());
        String evaluationUrl = createdJson.path("url").asText();
        assertTrue(evaluationUrl.startsWith("https://jobs.rikkei.edu.vn/evaluate/"));
        String rawToken = evaluationUrl.substring("https://jobs.rikkei.edu.vn/evaluate/".length());
        assertTrue(Base64.getUrlDecoder().decode(rawToken).length >= 32);

        String expectedHash =
                HexFormat.of()
                        .formatHex(
                                MessageDigest.getInstance("SHA-256")
                                        .digest(rawToken.getBytes(StandardCharsets.UTF_8)));

        Map<String, Object> storedRow =
                jdbcTemplate.queryForMap(
                        "SELECT token_hash, mentor_email, user_id, batch_id, evaluation_id FROM evaluation_links WHERE mentor_email = ?",
                        "mentor-ioc@rikkei.edu.vn");
        assertEquals(expectedHash, storedRow.get("token_hash"));
        assertEquals(64, ((String) storedRow.get("token_hash")).length());
        assertNotEquals(rawToken, storedRow.get("token_hash"));
        assertEquals(3L, ((Number) storedRow.get("user_id")).longValue());
        assertEquals("IOC-JB-2026-09", storedRow.get("batch_id"));

        // 1-char tampered token -> 404 NOT_FOUND
        char last = rawToken.charAt(rawToken.length() - 1);
        char replacement = (last == 'a') ? 'b' : 'a';
        String tamperedToken = rawToken.substring(0, rawToken.length() - 1) + replacement;
        mockMvc.perform(get("/api/v1/evaluate/{token}", tamperedToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        // Wrong HTTP method on /api/v1/evaluate/{token} -> 405 METHOD_NOT_ALLOWED
        mockMvc.perform(post("/api/v1/evaluate/{token}", rawToken))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.code").value("METHOD_NOT_ALLOWED"));

        // Expiry via Clock (+7 days) -> 410 EVALUATION_LINK_EXPIRED
        ((MutableClock) clock).fastForward(Duration.ofDays(7));
        mockMvc.perform(get("/api/v1/evaluate/{token}", rawToken))
                .andExpect(status().isGone())
                .andExpect(jsonPath("$.code").value("EVALUATION_LINK_EXPIRED"));
    }

    @Test
    @DisplayName(
            "GET /evaluate/{token} enforces 409 non-MENTOR email, 403 locked mentor, and readOnly=true when reopening SUBMITTED even if template deactivated")
    void shouldEnforceRoleConflictLockedStatusAndSubmittedReopen() throws Exception {
        // 1. Non-MENTOR email -> 409 CONFLICT
        jdbcTemplate.update(
                "INSERT INTO internships (user_id, batch_id, mentor_email, synced_at) VALUES (3, 'IOC-TT04-CONFLICT', 'candidate2@rikkeijobs.test', NOW())");
        String conflictToken =
                createLinkAndExtractToken(
                        "candidate2@rikkeijobs.test", "lms-sv-003", "IOC-TT04-CONFLICT");
        mockMvc.perform(get("/api/v1/evaluate/{token}", conflictToken))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));

        // 2. Locked mentor (user 9 = mentor2@rikkeijobs.test) -> 403 FORBIDDEN
        jdbcTemplate.update("UPDATE users SET status = 'LOCKED' WHERE id = 9");
        jdbcTemplate.update(
                "INSERT INTO internships (user_id, batch_id, mentor_email, synced_at) VALUES (3, 'IOC-TT04-LOCKED', 'mentor2@rikkeijobs.test', NOW())");
        String lockedToken =
                createLinkAndExtractToken(
                        "mentor2@rikkeijobs.test", "lms-sv-003", "IOC-TT04-LOCKED");
        mockMvc.perform(get("/api/v1/evaluate/{token}", lockedToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));

        // 3. Reopen SUBMITTED evaluation even after all INTERNSHIP templates are deactivated ->
        // 200 readOnly=true
        jdbcTemplate.update(
                "INSERT INTO internships (user_id, batch_id, mentor_email, synced_at) VALUES (1, 'IOC-TT04-SUBMITTED', 'mentor1@rikkeijobs.test', NOW())");
        Long submittedEvalId =
                jdbcTemplate.queryForObject(
                        "INSERT INTO evaluations (template_id, user_id, mentor_id, context, batch_id, status, overall_comment, submitted_at, version)"
                                + " VALUES ((SELECT id FROM evaluation_templates WHERE context = 'INTERNSHIP' LIMIT 1),"
                                + " 1, 6, 'INTERNSHIP', 'IOC-TT04-SUBMITTED', 'SUBMITTED', 'Hoàn thành tốt', NOW(), 0) RETURNING id",
                        Long.class);
        jdbcTemplate.update(
                "UPDATE evaluation_templates SET active = FALSE WHERE context = 'INTERNSHIP'");
        String submittedToken =
                createLinkAndExtractToken(
                        "mentor1@rikkeijobs.test", "lms-sv-001", "IOC-TT04-SUBMITTED");
        MvcResult reopened =
                mockMvc.perform(get("/api/v1/evaluate/{token}", submittedToken))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.accessToken").isNotEmpty())
                        .andExpect(jsonPath("$.user.email").value("mentor1@rikkeijobs.test"))
                        .andExpect(jsonPath("$.user.role").value("MENTOR"))
                        .andExpect(jsonPath("$.evaluationId").value(submittedEvalId))
                        .andExpect(jsonPath("$.status").value("SUBMITTED"))
                        .andExpect(jsonPath("$.readOnly").value(true))
                        .andReturn();

        String jwt =
                objectMapper
                        .readTree(reopened.getResponse().getContentAsString())
                        .path("accessToken")
                        .asText();
        mockMvc.perform(
                        get("/api/v1/evaluations/" + submittedEvalId)
                                .header("Authorization", "Bearer " + jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUBMITTED"));
    }

    @Test
    @DisplayName(
            "Concurrent duplicate-open on brand-new mentor creates exactly 1 MENTOR user and 1 DRAFT evaluation (both 200)")
    void shouldHandleConcurrentDuplicateOpenCleanly() throws Exception {
        jdbcTemplate.update(
                "INSERT INTO internships (user_id, batch_id, mentor_email, synced_at) VALUES (3, 'IOC-TT04-RACE', 'race-mentor@rikkei.edu.vn', NOW())");
        String token =
                createLinkAndExtractToken(
                        "race-mentor@rikkei.edu.vn", "lms-sv-003", "IOC-TT04-RACE");

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        List<Callable<JsonNode>> tasks = new ArrayList<>();
        for (int i = 0; i < 2; i++) {
            tasks.add(
                    () -> {
                        ready.countDown();
                        assertTrue(start.await(5, TimeUnit.SECONDS));
                        MvcResult res =
                                mockMvc.perform(get("/api/v1/evaluate/{token}", token))
                                        .andExpect(status().isOk())
                                        .andReturn();
                        return objectMapper.readTree(res.getResponse().getContentAsString());
                    });
        }
        try {
            List<Future<JsonNode>> futures = new ArrayList<>();
            for (Callable<JsonNode> task : tasks) {
                futures.add(pool.submit(task));
            }
            assertTrue(ready.await(5, TimeUnit.SECONDS));
            start.countDown();

            JsonNode first = futures.get(0).get(15, TimeUnit.SECONDS);
            JsonNode second = futures.get(1).get(15, TimeUnit.SECONDS);

            assertEquals(
                    first.path("user").path("id").asLong(),
                    second.path("user").path("id").asLong());
            assertEquals(first.path("evaluationId").asLong(), second.path("evaluationId").asLong());
            assertEquals("DRAFT", first.path("status").asText());
            assertEquals("DRAFT", second.path("status").asText());
            assertEquals(false, first.path("readOnly").asBoolean());
            assertEquals(false, second.path("readOnly").asBoolean());

            Integer mentorCount =
                    jdbcTemplate.queryForObject(
                            "SELECT count(*) FROM users WHERE email = 'race-mentor@rikkei.edu.vn'",
                            Integer.class);
            assertEquals(1, mentorCount);

            Long mentorId = first.path("user").path("id").asLong();
            Integer evalCount =
                    jdbcTemplate.queryForObject(
                            "SELECT count(*) FROM evaluations WHERE mentor_id = ? AND user_id = 3 AND batch_id = 'IOC-TT04-RACE'",
                            Integer.class,
                            mentorId);
            assertEquals(1, evalCount);

            // Returned JWT authenticates against protected MENTOR endpoints
            String accessToken = first.path("accessToken").asText();
            assertNotNull(accessToken);
            mockMvc.perform(
                            get("/api/v1/evaluations/" + first.path("evaluationId").asLong())
                                    .header("Authorization", "Bearer " + accessToken))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("DRAFT"));
        } finally {
            pool.shutdownNow();
        }
    }

    private String createLinkAndExtractToken(String mentorEmail, String lmsUserId, String batchId)
            throws Exception {
        String body =
                objectMapper.writeValueAsString(
                        Map.of(
                                "mentorEmail", mentorEmail,
                                "lmsUserId", lmsUserId,
                                "batchId", batchId));
        MvcResult result =
                mockMvc.perform(
                                post("/api/v1/integrations/pm/evaluation-links")
                                        .header("X-Service-Key", SERVICE_KEY)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(body))
                        .andExpect(status().isCreated())
                        .andReturn();
        String url =
                objectMapper
                        .readTree(result.getResponse().getContentAsString())
                        .path("url")
                        .asText();
        return url.substring(url.lastIndexOf('/') + 1);
    }

    @Test
    @DisplayName(
            "V71 evaluation_links table has zero cross-module FKs and expected unique/lookup indexes")
    void shouldVerifyV71SchemaHasZeroForeignKeysAndExpectedIndexes() {
        List<Map<String, Object>> fks =
                jdbcTemplate.queryForList(
                        "SELECT constraint_name FROM information_schema.table_constraints"
                                + " WHERE constraint_type = 'FOREIGN KEY' AND table_schema = 'public'"
                                + " AND table_name = 'evaluation_links'");
        assertTrue(fks.isEmpty(), "evaluation_links must have zero cross-module FKs (Rule 14)");

        List<String> indexes =
                jdbcTemplate.queryForList(
                        "SELECT indexname FROM pg_indexes WHERE tablename = 'evaluation_links'",
                        String.class);
        assertTrue(indexes.contains("uq_evaluation_links_token_hash"));
        assertTrue(indexes.contains("idx_evaluation_links_user_batch"));
        assertTrue(indexes.contains("idx_evaluation_links_expires_at"));
    }

    @Test
    @DisplayName(
            "Real dev seed lms-sv-001 + mentor1 + IOC-JB-2026-09 reuses legacy SUBMITTED evaluation id=1 with readOnly=true and creates no duplicate")
    void shouldReuseLegacySubmittedEvaluationForCandidate1RealDevSeed() throws Exception {
        Integer countBefore =
                jdbcTemplate.queryForObject("SELECT count(*) FROM evaluations", Integer.class);
        assertEquals(3, countBefore);

        String token =
                createLinkAndExtractToken(
                        "mentor1@rikkeijobs.test", "lms-sv-001", "IOC-JB-2026-09");

        MvcResult resolved =
                mockMvc.perform(get("/api/v1/evaluate/{token}", token))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.evaluationId").value(1))
                        .andExpect(jsonPath("$.batchId").value("IOC-JB-2026-09"))
                        .andExpect(jsonPath("$.status").value("SUBMITTED"))
                        .andExpect(jsonPath("$.readOnly").value(true))
                        .andReturn();

        String jwt =
                objectMapper
                        .readTree(resolved.getResponse().getContentAsString())
                        .path("accessToken")
                        .asText();

        mockMvc.perform(get("/api/v1/evaluations/1").header("Authorization", "Bearer " + jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(1))
                .andExpect(jsonPath("$.batchId").value("IOC-JB-2026-09"))
                .andExpect(jsonPath("$.status").value("SUBMITTED"));

        mockMvc.perform(
                        get("/api/v1/mentor/evaluation-tasks/candidate-summary")
                                .param("context", "INTERNSHIP")
                                .param("userId", "1")
                                .param("batchId", "IOC-JB-2026-09")
                                .header("Authorization", "Bearer " + jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userId").value(1))
                .andExpect(jsonPath("$.internshipTasks.length()").value(3));

        Integer countAfter =
                jdbcTemplate.queryForObject("SELECT count(*) FROM evaluations", Integer.class);
        assertEquals(
                countBefore, countAfter, "Must reuse evaluation id=1 without creating a duplicate");
    }
}
