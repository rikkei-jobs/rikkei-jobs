package com.rikkei.jobs.recruitment.controller;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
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
import com.rikkei.jobs.candidate.service.ScoreAdjustmentService;
import com.rikkei.jobs.identity.model.Role;
import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.model.UserStatus;
import com.rikkei.jobs.identity.repository.RoleRepository;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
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
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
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

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@ActiveProfiles("dev")
@DisplayName("DN-06 Job Match API, Cache Invalidation, Privacy & Concurrency Integration Tests")
class JobMatchControllerIntegrationTest {

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private RoleRepository roleRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtService jwtService;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private ScoreAdjustmentService scoreAdjustmentService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        jdbcTemplate.update("DELETE FROM match_scores");
    }

    @AfterEach
    void tearDown() {
        jdbcTemplate.update("DELETE FROM match_scores");
        jdbcTemplate.update("DELETE FROM score_adjustments WHERE id > 1");
        jdbcTemplate.update("UPDATE companies SET status = 'ACTIVE' WHERE id IN (1, 2)");
        jdbcTemplate.update(
                "UPDATE users SET must_change_password = true WHERE email = 'hr1@rikkeijobs.test'");
        jdbcTemplate.update(
                "DELETE FROM skill_evidences WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'dn06-%')");
        jdbcTemplate.update(
                "DELETE FROM skill_scores WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'dn06-%')");
        jdbcTemplate.update("DELETE FROM users WHERE email LIKE 'dn06-%'");
        jdbcTemplate.update("DELETE FROM job_skills WHERE job_id > 14");
        jdbcTemplate.update("DELETE FROM jobs WHERE id > 14");
    }

    private RequestPostProcessor asEmail(String email) {
        User user = userRepository.findByEmail(email).orElseThrow();
        String token = jwtService.generateToken(user);
        return request -> {
            request.addHeader("Authorization", "Bearer " + token);
            return request;
        };
    }

    @Test
    @DisplayName(
            "V77 schema invariants, candidate1 + Job #1 computes score=85 with self-only ignored, and second request serves fresh cache")
    void computesCandidate1Job1MatchAndCachesResult() throws Exception {
        List<Map<String, Object>> fks =
                jdbcTemplate.queryForList(
                        "SELECT constraint_name FROM information_schema.table_constraints"
                                + " WHERE constraint_type = 'FOREIGN KEY' AND table_schema = 'public'"
                                + " AND table_name = 'match_scores'");
        assertTrue(fks.isEmpty(), "match_scores must have zero cross-module FKs");

        List<String> indexes =
                jdbcTemplate.queryForList(
                        "SELECT indexname FROM pg_indexes WHERE tablename = 'match_scores'",
                        String.class);
        assertTrue(indexes.contains("pk_match_scores"));
        assertTrue(indexes.contains("idx_match_scores_user_stale"));
        assertTrue(indexes.contains("idx_match_scores_job_stale"));

        MvcResult firstResult =
                mockMvc.perform(
                                get("/api/v1/jobs/1/match/me")
                                        .with(asEmail("candidate1@rikkeijobs.test")))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.jobId").value(1))
                        .andExpect(jsonPath("$.userId").value(1))
                        .andExpect(jsonPath("$.score").value(85))
                        .andExpect(jsonPath("$.belowMinimum").value(false))
                        .andExpect(jsonPath("$.met", hasSize(4)))
                        .andExpect(jsonPath("$.met[*].skillCode", hasItem("JAVA")))
                        .andExpect(jsonPath("$.met[*].skillCode", hasItem("SPRING_BOOT")))
                        .andExpect(jsonPath("$.met[*].skillCode", hasItem("SQL")))
                        .andExpect(jsonPath("$.met[*].skillCode", hasItem("REST_API")))
                        .andExpect(jsonPath("$.missing", hasSize(1)))
                        .andExpect(jsonPath("$.missing[0].skillCode").value("DOCKER"))
                        .andExpect(jsonPath("$.missing[0].candidateScore").value(0))
                        .andExpect(jsonPath("$.missing[0].gap").value(60))
                        .andReturn();

        JsonNode firstJson = objectMapper.readTree(firstResult.getResponse().getContentAsString());
        String firstComputedAt = firstJson.path("computedAt").asText();
        assertFalse(firstComputedAt.isBlank());

        Boolean staleAfterFirst =
                jdbcTemplate.queryForObject(
                        "SELECT stale FROM match_scores WHERE job_id = 1 AND user_id = 1",
                        Boolean.class);
        assertEquals(Boolean.FALSE, staleAfterFirst);

        MvcResult secondResult =
                mockMvc.perform(
                                get("/api/v1/jobs/1/match/me")
                                        .with(asEmail("candidate1@rikkeijobs.test")))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.score").value(85))
                        .andReturn();

        JsonNode secondJson =
                objectMapper.readTree(secondResult.getResponse().getContentAsString());
        assertEquals(firstComputedAt, secondJson.path("computedAt").asText());
    }

    @Test
    @DisplayName(
            "Changing JD min_score via PUT /skills or PUT /jobs marks match_scores stale=TRUE and next read recomputes fresh score")
    void updatingJobSkillsInvalidatesMatchCacheAndRecomputesFreshScore() throws Exception {
        jdbcTemplate.update(
                "UPDATE users SET must_change_password = false WHERE email = 'hr1@rikkeijobs.test'");

        String createBody =
                objectMapper.writeValueAsString(
                        Map.of(
                                "title", "DN-06 Invalidation Test JD",
                                "type", "FULLTIME",
                                "quantity", 1,
                                "deadline", OffsetDateTime.now().plusDays(30).toString(),
                                "description", "Verify cache invalidation"));

        MvcResult created =
                mockMvc.perform(
                                post("/api/v1/jobs")
                                        .with(asEmail("hr1@rikkeijobs.test"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(createBody))
                        .andExpect(status().isCreated())
                        .andReturn();
        long newJobId =
                objectMapper
                        .readTree(created.getResponse().getContentAsString())
                        .path("id")
                        .asLong();

        Integer javaId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM skills WHERE code = 'JAVA'", Integer.class);
        Integer commId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM skills WHERE code = 'COMMUNICATION'", Integer.class);
        assertNotNull(javaId);
        assertNotNull(commId);

        // Required JAVA (minScore=80, candidate1=80 -> ratio=1.0), COMMUNICATION (self-only -> 0)
        // With only JAVA (minScore=80) -> score = 100
        String initialSkills =
                objectMapper.writeValueAsString(
                        List.of(Map.of("skillId", javaId, "required", true, "minScore", 80)));

        mockMvc.perform(
                        put("/api/v1/jobs/" + newJobId + "/skills")
                                .with(asEmail("hr1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(initialSkills))
                .andExpect(status().isOk());

        // candidate2 (user_id=2) is PUBLIC, JAVA verified = 65 -> ratio 65/80 -> score = 81
        mockMvc.perform(
                        get("/api/v1/jobs/" + newJobId + "/match/2")
                                .with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.score").value(81))
                .andExpect(jsonPath("$.belowMinimum").value(false));

        assertEquals(
                Boolean.FALSE,
                jdbcTemplate.queryForObject(
                        "SELECT stale FROM match_scores WHERE job_id = ? AND user_id = 2",
                        Boolean.class,
                        newJobId));

        // Raise minScore on JAVA to 100 + add COMMUNICATION (preferred minScore 60; candidate2 has
        // self-only = 0!)
        // avgRequired = 65/100 = 0.65; avgPreferred = 0 -> 70*0.65 + 30*0 = 45.5 -> 46
        String updatedSkills =
                objectMapper.writeValueAsString(
                        List.of(
                                Map.of("skillId", javaId, "required", true, "minScore", 100),
                                Map.of("skillId", commId, "required", false, "minScore", 60)));

        mockMvc.perform(
                        put("/api/v1/jobs/" + newJobId + "/skills")
                                .with(asEmail("hr1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(updatedSkills))
                .andExpect(status().isOk());

        assertEquals(
                Boolean.TRUE,
                jdbcTemplate.queryForObject(
                        "SELECT stale FROM match_scores WHERE job_id = ? AND user_id = 2",
                        Boolean.class,
                        newJobId));

        mockMvc.perform(
                        get("/api/v1/jobs/" + newJobId + "/match/2")
                                .with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.score").value(46))
                .andExpect(
                        jsonPath("$.missing[?(@.skillCode == 'COMMUNICATION')].candidateScore")
                                .value(hasItem(0)))
                .andExpect(
                        jsonPath("$.missing[?(@.skillCode == 'COMMUNICATION')].gap")
                                .value(hasItem(60)));

        // Editing via PUT /api/v1/jobs/{id} with skills also invalidates match_scores -> stale=TRUE
        String updateJobWithSkills =
                objectMapper.writeValueAsString(
                        Map.of(
                                "title",
                                "DN-06 Invalidation Test JD Updated",
                                "type",
                                "FULLTIME",
                                "quantity",
                                1,
                                "deadline",
                                OffsetDateTime.now().plusDays(30).toString(),
                                "skills",
                                List.of(
                                        Map.of(
                                                "skillId",
                                                javaId,
                                                "required",
                                                true,
                                                "minScore",
                                                65))));
        mockMvc.perform(
                        put("/api/v1/jobs/" + newJobId)
                                .with(asEmail("hr1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(updateJobWithSkills))
                .andExpect(status().isOk());

        assertEquals(
                Boolean.TRUE,
                jdbcTemplate.queryForObject(
                        "SELECT stale FROM match_scores WHERE job_id = ? AND user_id = 2",
                        Boolean.class,
                        newJobId));

        mockMvc.perform(
                        get("/api/v1/jobs/" + newJobId + "/match/2")
                                .with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.score").value(100));
    }

    @Test
    @DisplayName(
            "Candidate skill_scores update (ScoreAdjustmentService) marks match_scores stale=TRUE and recomputes updated score")
    void candidateSkillAdjustmentInvalidatesCacheAndRecomputes() throws Exception {
        mockMvc.perform(get("/api/v1/jobs/1/match/me").with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.score").value(85));

        Long dockerSkillId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM skills WHERE code = 'DOCKER'", Long.class);
        assertNotNull(dockerSkillId);

        scoreAdjustmentService.adjustScore(
                1L, dockerSkillId, new BigDecimal("80.00"), "DN-06 cache invalidation", 8L);

        assertEquals(
                Boolean.TRUE,
                jdbcTemplate.queryForObject(
                        "SELECT stale FROM match_scores WHERE job_id = 1 AND user_id = 1",
                        Boolean.class));

        // Now all 5 skills meet threshold (JAVA, SPRING_BOOT, SQL, REST_API, DOCKER) -> 100
        mockMvc.perform(get("/api/v1/jobs/1/match/me").with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.score").value(100))
                .andExpect(jsonPath("$.met", hasSize(5)))
                .andExpect(jsonPath("$.missing", hasSize(0)));

        scoreAdjustmentService.removeAdjustment(1L, dockerSkillId);
        assertEquals(
                Boolean.TRUE,
                jdbcTemplate.queryForObject(
                        "SELECT stale FROM match_scores WHERE job_id = 1 AND user_id = 1",
                        Boolean.class));

        mockMvc.perform(get("/api/v1/jobs/1/match/me").with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.score").value(85));
    }

    @Test
    @DisplayName(
            "Candidate with zero verified skills (and only self-declared score) gets score=0 and all JD skills missing")
    void candidateWithZeroVerifiedAndSelfOnlyScoresZero() throws Exception {
        Role candidateRole = roleRepository.findByName(Role.CANDIDATE).orElseThrow();
        User zeroSkillCandidate = new User();
        zeroSkillCandidate.setEmail("dn06-zeroskill@rikkeijobs.test");
        zeroSkillCandidate.setPasswordHash(passwordEncoder.encode("TestPass@123"));
        zeroSkillCandidate.setFullName("DN06 Zero Verified");
        zeroSkillCandidate.setRole(candidateRole);
        zeroSkillCandidate.setStatus(UserStatus.ACTIVE);
        zeroSkillCandidate.setMustChangePassword(false);
        zeroSkillCandidate = userRepository.saveAndFlush(zeroSkillCandidate);

        // Insert SELF-only score row for JAVA=95 (verified_score IS NULL)
        Integer javaId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM skills WHERE code = 'JAVA'", Integer.class);
        jdbcTemplate.update(
                "INSERT INTO skill_scores (user_id, skill_id, verified_score, self_score) VALUES (?, ?, NULL, 95)",
                zeroSkillCandidate.getId(),
                javaId);

        mockMvc.perform(
                        get("/api/v1/jobs/1/match/me")
                                .with(asEmail("dn06-zeroskill@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.score").value(0))
                .andExpect(jsonPath("$.belowMinimum").value(true))
                .andExpect(jsonPath("$.met", hasSize(0)))
                .andExpect(jsonPath("$.missing", hasSize(5)))
                .andExpect(
                        jsonPath("$.missing[?(@.skillCode == 'JAVA')].candidateScore")
                                .value(hasItem(0)));
    }

    @Test
    @DisplayName(
            "Enforces RBAC, 400 validation, Company LOCKED guard, HS-05 privacy, and anti-IDOR 404 byte parity")
    void enforcesRbacPrivacyCompanyLockedAndAntiIdor() throws Exception {
        jdbcTemplate.update(
                "UPDATE users SET must_change_password = false WHERE email = 'hr1@rikkeijobs.test'");

        // Unauthenticated -> 401
        mockMvc.perform(get("/api/v1/jobs/1/match/me")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/jobs/1/match/1")).andExpect(status().isUnauthorized());

        // Non-positive path variables -> 400 VALIDATION_ERROR
        mockMvc.perform(get("/api/v1/jobs/0/match/me").with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        mockMvc.perform(get("/api/v1/jobs/-1/match/me").with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        mockMvc.perform(get("/api/v1/jobs/1/match/0").with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        mockMvc.perform(get("/api/v1/jobs/-2/match/1").with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Wrong roles -> 403 FORBIDDEN
        mockMvc.perform(get("/api/v1/jobs/1/match/me").with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/jobs/1/match/me").with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/jobs/1/match/me").with(asEmail("mentor1@rikkeijobs.test")))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/jobs/1/match/1").with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/jobs/1/match/1").with(asEmail("mentor1@rikkeijobs.test")))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/jobs/1/match/1").with(asEmail("admin1@rikkeijobs.test")))
                .andExpect(status().isForbidden());

        // MUST_CHANGE_PASSWORD -> 403
        jdbcTemplate.update(
                "UPDATE users SET must_change_password = true WHERE email = 'hr1@rikkeijobs.test'");
        mockMvc.perform(get("/api/v1/jobs/1/match/2").with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("MUST_CHANGE_PASSWORD"));
        jdbcTemplate.update(
                "UPDATE users SET must_change_password = false WHERE email = 'hr1@rikkeijobs.test'");

        // /match/me blocks DRAFT (11), EXPIRED (12), and missing (999999) with identical 404
        String missingBody =
                mockMvc.perform(
                                get("/api/v1/jobs/999999/match/me")
                                        .with(asEmail("candidate1@rikkeijobs.test")))
                        .andExpect(status().isNotFound())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        String draftBody =
                mockMvc.perform(
                                get("/api/v1/jobs/11/match/me")
                                        .with(asEmail("candidate1@rikkeijobs.test")))
                        .andExpect(status().isNotFound())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        String expiredBody =
                mockMvc.perform(
                                get("/api/v1/jobs/12/match/me")
                                        .with(asEmail("candidate1@rikkeijobs.test")))
                        .andExpect(status().isNotFound())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertEquals(missingBody, draftBody);
        assertEquals(missingBody, expiredBody);

        // Company LOCKED blocks /match/me with identical 404
        jdbcTemplate.update("UPDATE companies SET status = 'LOCKED' WHERE id = 1");
        String lockedCompanyBody =
                mockMvc.perform(
                                get("/api/v1/jobs/1/match/me")
                                        .with(asEmail("candidate1@rikkeijobs.test")))
                        .andExpect(status().isNotFound())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertEquals(missingBody, lockedCompanyBody);
        jdbcTemplate.update("UPDATE companies SET status = 'ACTIVE' WHERE id = 1");

        // /match/{userId}: HR1 sees candidate1 (applied to Job #1 in V22) and candidate2 (PUBLIC)
        mockMvc.perform(get("/api/v1/jobs/1/match/1").with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.score").value(85));
        mockMvc.perform(get("/api/v1/jobs/1/match/2").with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isOk());

        // HR1 cannot see candidate3 (private & NOT applied to Job #1) -> 404
        String privateCandidateBody =
                mockMvc.perform(get("/api/v1/jobs/1/match/3").with(asEmail("hr1@rikkeijobs.test")))
                        .andExpect(status().isNotFound())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();

        // HR1 cannot probe non-CANDIDATE userId=4 -> 404 byte-identical
        String nonCandidateBody =
                mockMvc.perform(get("/api/v1/jobs/1/match/4").with(asEmail("hr1@rikkeijobs.test")))
                        .andExpect(status().isNotFound())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertEquals(privateCandidateBody, nonCandidateBody);

        // Cross-company HR2 -> 404 byte-identical to missing job
        String hrCrossCompanyBody =
                mockMvc.perform(get("/api/v1/jobs/1/match/2").with(asEmail("hr2@rikkeijobs.test")))
                        .andExpect(status().isNotFound())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        String hrMissingJobBody =
                mockMvc.perform(
                                get("/api/v1/jobs/999999/match/2")
                                        .with(asEmail("hr2@rikkeijobs.test")))
                        .andExpect(status().isNotFound())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertEquals(hrMissingJobBody, hrCrossCompanyBody);

        // STAFF can inspect private non-applicant candidate3 on Job #1 -> 200
        mockMvc.perform(get("/api/v1/jobs/1/match/3").with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName(
            "Concurrent cold-cache requests serialize safely under advisory lock with single row")
    void concurrentComputeRequestsSerializeSafely() throws Exception {
        int threads = 4;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch start = new CountDownLatch(1);
        RequestPostProcessor candidateAuth = asEmail("candidate1@rikkeijobs.test");
        List<Future<Integer>> futures = new ArrayList<>();

        try {
            for (int i = 0; i < threads; i++) {
                futures.add(
                        executor.submit(
                                () -> {
                                    ready.countDown();
                                    start.await(5, TimeUnit.SECONDS);
                                    MvcResult res =
                                            mockMvc.perform(
                                                            get("/api/v1/jobs/1/match/me")
                                                                    .with(candidateAuth))
                                                    .andExpect(status().isOk())
                                                    .andReturn();
                                    return objectMapper
                                            .readTree(res.getResponse().getContentAsString())
                                            .path("score")
                                            .asInt();
                                }));
            }
            assertTrue(ready.await(5, TimeUnit.SECONDS));
            start.countDown();

            for (Future<Integer> future : futures) {
                assertEquals(85, future.get(15, TimeUnit.SECONDS));
            }
        } finally {
            executor.shutdownNow();
        }

        assertEquals(
                1,
                jdbcTemplate.queryForObject(
                        "SELECT count(*) FROM match_scores WHERE job_id = 1 AND user_id = 1",
                        Integer.class));
        assertNotEquals(
                Boolean.TRUE,
                jdbcTemplate.queryForObject(
                        "SELECT stale FROM match_scores WHERE job_id = 1 AND user_id = 1",
                        Boolean.class));
    }
}
