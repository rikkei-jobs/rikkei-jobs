package com.rikkei.jobs.assessment.integration;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.candidate.model.SyncTrigger;
import com.rikkei.jobs.candidate.service.ExternalSyncService;
import com.rikkei.jobs.candidate.service.SkillRecomputeService;
import com.rikkei.jobs.common.client.ExternalApiClient;
import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import java.math.BigDecimal;
import java.text.Collator;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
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
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest(properties = {"app.sync.on-open-enabled=false", "app.sync.nightly-cron=-"})
@Testcontainers
@ActiveProfiles("dev")
@DisplayName("DG-02 Self-Assessment End-to-End Backend Integration Tests")
class SelfAssessmentIntegrationTest {

    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("jwt.secret", () -> "dg02-self-assessment-integration-secret-32-bytes!");
    }

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private JwtService jwtService;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private SkillRecomputeService skillRecomputeService;
    @Autowired private ExternalSyncService externalSyncService;
    @MockitoBean private ExternalApiClient externalApiClient;

    private MockMvc mockMvc;
    private User candidate1;
    private User candidate2;
    private User hr2;
    private User mentor1;
    private User staff1;
    private User admin1;

    private RequestPostProcessor asUser(User user) {
        String token = jwtService.generateToken(user);
        return request -> {
            request.addHeader("Authorization", "Bearer " + token);
            return request;
        };
    }

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        candidate1 = userRepository.findByEmail("candidate1@rikkeijobs.test").orElseThrow();
        candidate2 = userRepository.findByEmail("candidate2@rikkeijobs.test").orElseThrow();
        hr2 = userRepository.findByEmail("hr2@rikkeijobs.test").orElseThrow();
        mentor1 = userRepository.findByEmail("mentor1@rikkeijobs.test").orElseThrow();
        staff1 = userRepository.findByEmail("staff1@rikkeijobs.test").orElseThrow();
        admin1 = userRepository.findByEmail("admin1@rikkeijobs.test").orElseThrow();
        when(externalApiClient.getStudentLmsResults(anyString())).thenReturn("[]");
        when(externalApiClient.getStudentExamResults(anyString())).thenReturn("[]");
        when(externalApiClient.getStudentInternships(anyString())).thenReturn("[]");
        resetCandidate1State();
    }

    @AfterEach
    void tearDown() {
        jdbcTemplate.update("UPDATE evaluation_templates SET active = TRUE");
        resetCandidate1State();
    }

    private void resetCandidate1State() {
        jdbcTemplate.update("DELETE FROM self_assessments WHERE user_id = ?", candidate1.getId());
        jdbcTemplate.update("DELETE FROM candidate_targets WHERE user_id = ?", candidate1.getId());
        jdbcTemplate.update("DELETE FROM sync_runs WHERE user_id = ?", candidate1.getId());
        jdbcTemplate.update(
                "DELETE FROM skill_evidences WHERE user_id = ? AND source = 'SELF'",
                candidate1.getId());
        // Restore V4 self evidences for candidate1 (JAVA=90, TEAMWORK=75, COMMUNICATION=70,
        // ENGLISH=65)
        jdbcTemplate.update(
                """
                INSERT INTO skill_evidences (user_id, skill_id, source, source_ref, title, score, weight, recorded_at, verified)
                SELECT ?, s.id, 'SELF', NULL, 'Tự khai', v.score, 1, NOW() - INTERVAL '20 days', FALSE
                FROM (VALUES ('JAVA', 90), ('TEAMWORK', 75), ('COMMUNICATION', 70), ('ENGLISH', 65)) AS v(code, score)
                JOIN skills s ON s.code = v.code
                """,
                candidate1.getId());
        skillRecomputeService.recomputeSkills(candidate1.getId());
    }

    private String buildSubmissionJson(
            Long templateId, JsonNode criteria, int scoreValue, String note) throws Exception {
        List<Map<String, Object>> scores = new ArrayList<>();
        for (JsonNode c : criteria) {
            scores.add(
                    Map.of(
                            "skillId",
                            c.get("skillId").asInt(),
                            "score",
                            scoreValue,
                            "note",
                            note == null ? "" : note));
        }
        return objectMapper.writeValueAsString(Map.of("templateId", templateId, "scores", scores));
    }

    @Test
    @DisplayName(
            "candidate2 seeded >7d shows all comparison flags, deterministic vi-VN order, and canSubmit=true")
    void candidate2ComparisonAndTemplateState() throws Exception {
        mockMvc.perform(get("/api/v1/me/self-assessment/template").with(asUser(candidate2)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.position").value("DEFAULT"))
                .andExpect(jsonPath("$.canSubmit").value(true))
                .andExpect(jsonPath("$.lastSubmittedAt").isNotEmpty())
                .andExpect(jsonPath("$.nextAvailableAt").value(nullValue()))
                .andExpect(jsonPath("$.criteria", hasSize(5)));

        MvcResult cmpRes =
                mockMvc.perform(get("/api/v1/me/skill-comparison").with(asUser(candidate2)))
                        .andExpect(status().isOk())
                        .andReturn();

        JsonNode arr = objectMapper.readTree(cmpRes.getResponse().getContentAsString());
        assertTrue(arr.isArray() && arr.size() >= 9);

        // Verify deterministic vi-VN Collator ordering + non-null skillCode/skill
        Collator viCollator = Collator.getInstance(Locale.forLanguageTag("vi-VN"));
        String prevName = null;
        Integer prevId = null;
        for (JsonNode item : arr) {
            assertNotNull(item.get("skillCode").asText());
            assertTrue(!item.get("skillCode").asText().isBlank());
            assertTrue(!item.get("skill").isNull() && !item.get("skill").asText().isBlank());
            String curName = item.get("skill").asText();
            int curId = item.get("skillId").asInt();
            if (prevName != null) {
                int cmp = viCollator.compare(prevName, curName);
                assertTrue(
                        cmp < 0 || (cmp == 0 && prevId < curId),
                        "Comparison items must be sorted by vi-VN collator then skillId");
            }
            prevName = curName;
            prevId = curId;
        }

        // Verify exact seeded comparison states for candidate2
        assertComparisonItem(arr, "JAVA", "65.00", "85.00", "20.00", "OVER");
        assertComparisonItem(arr, "TEAMWORK", "80.00", "55.00", "-25.00", "UNDER");
        assertComparisonItem(arr, "GIT", "80.00", "95.00", "15.00", "MATCH");
        assertComparisonItem(arr, "SPRING_BOOT", null, "70.00", null, null);
        assertComparisonItem(arr, "HTML_CSS", "90.00", null, null, null);
    }

    private void assertComparisonItem(
            JsonNode arr,
            String skillCode,
            String expectedMeasured,
            String expectedSelf,
            String expectedGap,
            String expectedFlag) {
        JsonNode found = null;
        for (JsonNode n : arr) {
            if (skillCode.equals(n.get("skillCode").asText())) {
                found = n;
                break;
            }
        }
        assertNotNull(found, "Expected skillCode in comparison: " + skillCode);
        if (expectedMeasured == null) {
            assertTrue(found.get("measured").isNull());
        } else {
            assertEquals(
                    0,
                    new BigDecimal(expectedMeasured)
                            .compareTo(found.get("measured").decimalValue()));
        }
        if (expectedSelf == null) {
            assertTrue(found.get("self").isNull());
        } else {
            assertEquals(
                    0, new BigDecimal(expectedSelf).compareTo(found.get("self").decimalValue()));
        }
        if (expectedGap == null) {
            assertTrue(found.get("gap").isNull());
        } else {
            assertEquals(0, new BigDecimal(expectedGap).compareTo(found.get("gap").decimalValue()));
        }
        if (expectedFlag == null) {
            assertTrue(found.get("flag").isNull());
        } else {
            assertEquals(expectedFlag, found.get("flag").asText());
        }
    }

    @Test
    @DisplayName(
            "Full flow: POST 201, 409 SELF_ASSESSMENT_TOO_SOON with date, window expiry, B2 recompute durability & HS-01")
    void fullFlowDurabilityAndHs01Compatibility() throws Exception {
        MvcResult tplRes =
                mockMvc.perform(get("/api/v1/me/self-assessment/template").with(asUser(candidate1)))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.canSubmit").value(true))
                        .andExpect(jsonPath("$.lastSubmittedAt").value(nullValue()))
                        .andExpect(jsonPath("$.nextAvailableAt").value(nullValue()))
                        .andReturn();
        JsonNode tpl = objectMapper.readTree(tplRes.getResponse().getContentAsString());
        long templateId = tpl.get("templateId").asLong();
        JsonNode criteria = tpl.get("criteria");

        // Submit with blank notes & trimmed notes
        List<Map<String, Object>> scores = new ArrayList<>();
        for (int i = 0; i < criteria.size(); i++) {
            JsonNode c = criteria.get(i);
            scores.add(
                    Map.of(
                            "skillId",
                            c.get("skillId").asInt(),
                            "score",
                            92,
                            "note",
                            i == 0 ? "   " : "  Tự đánh giá tốt  "));
        }
        String payload =
                objectMapper.writeValueAsString(Map.of("templateId", templateId, "scores", scores));

        MvcResult postRes =
                mockMvc.perform(
                                post("/api/v1/me/self-assessments")
                                        .with(asUser(candidate1))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(payload))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.id").isNumber())
                        .andExpect(jsonPath("$.submittedAt").isNotEmpty())
                        .andReturn();

        JsonNode postJson = objectMapper.readTree(postRes.getResponse().getContentAsString());
        long assessmentId = postJson.get("id").asLong();
        OffsetDateTime submittedAt = OffsetDateTime.parse(postJson.get("submittedAt").asText());
        String expectedDate = submittedAt.plusDays(7).atZoneSameInstant(VN_ZONE).format(DATE_FMT);

        // Verify blank note -> NULL and non-blank note -> trimmed
        Integer firstSkillId = criteria.get(0).get("skillId").asInt();
        Integer secondSkillId = criteria.get(1).get("skillId").asInt();
        String firstNote =
                jdbcTemplate.queryForObject(
                        "SELECT note FROM self_assessment_scores WHERE assessment_id = ? AND skill_id = ?",
                        String.class,
                        assessmentId,
                        firstSkillId);
        String secondNote =
                jdbcTemplate.queryForObject(
                        "SELECT note FROM self_assessment_scores WHERE assessment_id = ? AND skill_id = ?",
                        String.class,
                        assessmentId,
                        secondSkillId);
        assertNull(firstNote, "Blank note must be normalized to NULL");
        assertEquals("Tự đánh giá tốt", secondNote, "Non-blank note must be trimmed");

        // Second POST within 7 days -> 409 SELF_ASSESSMENT_TOO_SOON containing dd/MM/yyyy
        mockMvc.perform(
                        post("/api/v1/me/self-assessments")
                                .with(asUser(candidate1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(payload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SELF_ASSESSMENT_TOO_SOON"))
                .andExpect(jsonPath("$.message", containsString(expectedDate)));

        // GET /template now reflects blocked state
        mockMvc.perform(get("/api/v1/me/self-assessment/template").with(asUser(candidate1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.canSubmit").value(false))
                .andExpect(jsonPath("$.lastSubmittedAt").isNotEmpty())
                .andExpect(jsonPath("$.nextAvailableAt").isNotEmpty());

        // B2 durability: SkillRecomputeService + /profiles/me/skills/recompute + on-open sync path
        // preserve DG-02 self_score AND unrelated HS-01 SELF evidences
        skillRecomputeService.recomputeSkills(candidate1.getId());
        mockMvc.perform(post("/api/v1/profiles/me/skills/recompute").with(asUser(candidate1)))
                .andExpect(status().isOk());
        externalSyncService.syncUser(candidate1.getId(), SyncTrigger.ON_OPEN);

        MvcResult afterRecomputeCmp =
                mockMvc.perform(get("/api/v1/me/skill-comparison").with(asUser(candidate1)))
                        .andExpect(status().isOk())
                        .andReturn();
        JsonNode cmpAfterRecompute =
                objectMapper.readTree(afterRecomputeCmp.getResponse().getContentAsString());
        assertComparisonItem(cmpAfterRecompute, "JAVA", "79.07", "92.00", "12.93", "MATCH");
        // Unrelated HS-01 SELF skill COMMUNICATION (from V4) must remain preserved!
        assertComparisonItem(cmpAfterRecompute, "COMMUNICATION", null, "70.00", null, null);

        // HS-01 replaceSelfSkills does not 500 and latest SELF evidence wins
        String hs01Body =
                """
                [
                  { "skillId": 1, "selfScore": 55 }
                ]
                """;
        mockMvc.perform(
                        put("/api/v1/profiles/me/self-skills")
                                .with(asUser(candidate1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(hs01Body))
                .andExpect(status().isOk());

        MvcResult afterHs01Cmp =
                mockMvc.perform(get("/api/v1/me/skill-comparison").with(asUser(candidate1)))
                        .andExpect(status().isOk())
                        .andReturn();
        JsonNode cmpAfterHs01 =
                objectMapper.readTree(afterHs01Cmp.getResponse().getContentAsString());
        assertComparisonItem(cmpAfterHs01, "JAVA", "79.07", "55.00", "-24.07", "UNDER");

        // Move stored submitted_at back 7 days -> allowed again!
        jdbcTemplate.update(
                "UPDATE self_assessments SET submitted_at = submitted_at - INTERVAL '7 days' WHERE id = ?",
                assessmentId);

        mockMvc.perform(get("/api/v1/me/self-assessment/template").with(asUser(candidate1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.canSubmit").value(true));

        String secondPayload = buildSubmissionJson(templateId, criteria, 88, "Lần 2");
        mockMvc.perform(
                        post("/api/v1/me/self-assessments")
                                .with(asUser(candidate1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(secondPayload))
                .andExpect(status().isCreated());
    }

    @Test
    @DisplayName(
            "B6 & B7: Target position resolves DG-01 INTERNSHIP template, mismatches rejected 400, missing template 409")
    void templateResolutionAndMismatchAndMissingTemplate409() throws Exception {
        // Choose JAVA_BACKEND_FRESHER ("Java Backend Fresher") -> matches DG-01 "Java Backend"
        // INTERNSHIP
        Long javaPosId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM target_positions WHERE code = 'JAVA_BACKEND_FRESHER'",
                        Long.class);
        jdbcTemplate.update(
                "INSERT INTO candidate_targets (user_id, position_id, job_id, chosen_at) VALUES (?, ?, NULL, NOW())",
                candidate1.getId(),
                javaPosId);

        MvcResult javaTplRes =
                mockMvc.perform(get("/api/v1/me/self-assessment/template").with(asUser(candidate1)))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.position").value("Java Backend"))
                        .andReturn();
        JsonNode javaTpl = objectMapper.readTree(javaTplRes.getResponse().getContentAsString());

        // Attempting to submit DEFAULT templateId when candidate's resolved template is Java
        // Backend -> 400 VALIDATION_ERROR
        Long defaultTplId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM evaluation_templates WHERE position = 'DEFAULT' AND context = 'SELF_ASSESSMENT' LIMIT 1",
                        Long.class);
        String wrongTemplatePayload =
                buildSubmissionJson(defaultTplId, javaTpl.get("criteria"), 80, "test");
        mockMvc.perform(
                        post("/api/v1/me/self-assessments")
                                .with(asUser(candidate1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(wrongTemplatePayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Submitting with resolved DG-01 INTERNSHIP templateId -> 201 Created!
        String validPayload =
                buildSubmissionJson(
                        javaTpl.get("templateId").asLong(), javaTpl.get("criteria"), 80, "OK");
        mockMvc.perform(
                        post("/api/v1/me/self-assessments")
                                .with(asUser(candidate1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(validPayload))
                .andExpect(status().isCreated());

        // Frontend target without matching DG-01 template -> falls back to DEFAULT
        Long fePosId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM target_positions WHERE code = 'FRONTEND_REACTJS_FRESHER'",
                        Long.class);
        jdbcTemplate.update(
                "UPDATE candidate_targets SET position_id = ?, chosen_at = NOW() WHERE user_id = ?",
                fePosId,
                candidate1.getId());
        mockMvc.perform(get("/api/v1/me/self-assessment/template").with(asUser(candidate1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.position").value("DEFAULT"));

        // No configured template -> 409 SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED (never 500)
        jdbcTemplate.update("UPDATE evaluation_templates SET active = FALSE");
        mockMvc.perform(get("/api/v1/me/self-assessment/template").with(asUser(candidate1)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SELF_ASSESSMENT_TEMPLATE_NOT_CONFIGURED"));
    }

    @Test
    @DisplayName("B4 Concurrency: 2-thread parallel POST yields 1x 201 and 1x 409 and 1 stored row")
    void concurrentDoublePostYieldsOneCreatedAndOneConflict() throws Exception {
        MvcResult tplRes =
                mockMvc.perform(get("/api/v1/me/self-assessment/template").with(asUser(candidate1)))
                        .andExpect(status().isOk())
                        .andReturn();
        JsonNode tpl = objectMapper.readTree(tplRes.getResponse().getContentAsString());
        String payload =
                buildSubmissionJson(
                        tpl.get("templateId").asLong(), tpl.get("criteria"), 77, "concurrent");

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            try {
                List<Future<Integer>> futures = new ArrayList<>();
                for (int i = 0; i < 2; i++) {
                    futures.add(
                            pool.submit(
                                    () -> {
                                        ready.countDown();
                                        start.await(5, TimeUnit.SECONDS);
                                        MvcResult r =
                                                mockMvc.perform(
                                                                post("/api/v1/me/self-assessments")
                                                                        .with(asUser(candidate1))
                                                                        .contentType(
                                                                                MediaType
                                                                                        .APPLICATION_JSON)
                                                                        .content(payload))
                                                        .andReturn();
                                        return r.getResponse().getStatus();
                                    }));
                }
                assertTrue(ready.await(5, TimeUnit.SECONDS));
                start.countDown();

                List<Integer> statuses = new ArrayList<>();
                for (Future<Integer> f : futures) {
                    statuses.add(f.get(10, TimeUnit.SECONDS));
                }
                assertEquals(1, statuses.stream().filter(s -> s == 201).count());
                assertEquals(1, statuses.stream().filter(s -> s == 409).count());
                Integer count =
                        jdbcTemplate.queryForObject(
                                "SELECT COUNT(*) FROM self_assessments WHERE user_id = ?",
                                Integer.class,
                                candidate1.getId());
                assertEquals(1, count);
            } finally {
                pool.shutdownNow();
            }
        }
    }

    @Test
    @DisplayName(
            "RBAC matrix: anonymous -> 401; HR, MENTOR, STAFF, ADMIN -> 403 on all 3 endpoints")
    void rbacMatrixAllRoles() throws Exception {
        String[] getPaths = {"/api/v1/me/self-assessment/template", "/api/v1/me/skill-comparison"};
        for (String path : getPaths) {
            mockMvc.perform(get(path))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
            for (User nonCandidate : List.of(hr2, mentor1, staff1, admin1)) {
                mockMvc.perform(get(path).with(asUser(nonCandidate)))
                        .andExpect(status().isForbidden())
                        .andExpect(jsonPath("$.code").value("FORBIDDEN"));
            }
        }

        mockMvc.perform(
                        post("/api/v1/me/self-assessments")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        for (User nonCandidate : List.of(hr2, mentor1, staff1, admin1)) {
            mockMvc.perform(
                            post("/api/v1/me/self-assessments")
                                    .with(asUser(nonCandidate))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        }
    }

    @Test
    @DisplayName(
            "Validation matrix: missing/duplicate/foreign skill, score -1/101, note 501 chars -> 400 VALIDATION_ERROR")
    void validationMatrix() throws Exception {
        MvcResult tplRes =
                mockMvc.perform(get("/api/v1/me/self-assessment/template").with(asUser(candidate1)))
                        .andExpect(status().isOk())
                        .andReturn();
        JsonNode tpl = objectMapper.readTree(tplRes.getResponse().getContentAsString());
        long templateId = tpl.get("templateId").asLong();
        JsonNode criteria = tpl.get("criteria");
        int firstSkillId = criteria.get(0).get("skillId").asInt();

        // 1. Missing criterion
        String missingJson =
                objectMapper.writeValueAsString(
                        Map.of(
                                "templateId",
                                templateId,
                                "scores",
                                List.of(Map.of("skillId", firstSkillId, "score", 70))));
        mockMvc.perform(
                        post("/api/v1/me/self-assessments")
                                .with(asUser(candidate1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(missingJson))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // 2. Duplicate skillId (must not echo raw ID)
        List<Map<String, Object>> dupScores = new ArrayList<>();
        for (int i = 0; i < criteria.size(); i++) {
            dupScores.add(Map.of("skillId", firstSkillId, "score", 70));
        }
        String dupJson =
                objectMapper.writeValueAsString(
                        Map.of("templateId", templateId, "scores", dupScores));
        mockMvc.perform(
                        post("/api/v1/me/self-assessments")
                                .with(asUser(candidate1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(dupJson))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(
                        jsonPath("$.message", not(containsString(String.valueOf(firstSkillId)))));

        // 3. Foreign skillId (skill 20 CLOUD is not in DEFAULT template, must not echo raw ID)
        List<Map<String, Object>> foreignScores = new ArrayList<>();
        for (int i = 0; i < criteria.size(); i++) {
            int sid = (i == 0) ? 20 : criteria.get(i).get("skillId").asInt();
            foreignScores.add(Map.of("skillId", sid, "score", 70));
        }
        String foreignJson =
                objectMapper.writeValueAsString(
                        Map.of("templateId", templateId, "scores", foreignScores));
        mockMvc.perform(
                        post("/api/v1/me/self-assessments")
                                .with(asUser(candidate1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(foreignJson))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.message", not(containsString("20"))));

        // 4. Score -1 and 101
        for (int invalidScore : new int[] {-1, 101}) {
            String invalidScoreJson = buildSubmissionJson(templateId, criteria, invalidScore, "ok");
            mockMvc.perform(
                            post("/api/v1/me/self-assessments")
                                    .with(asUser(candidate1))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(invalidScoreJson))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        }

        // 5. Note 501 chars
        String longNote = "a".repeat(501);
        String longNoteJson = buildSubmissionJson(templateId, criteria, 80, longNote);
        mockMvc.perform(
                        post("/api/v1/me/self-assessments")
                                .with(asUser(candidate1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(longNoteJson))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }
}
