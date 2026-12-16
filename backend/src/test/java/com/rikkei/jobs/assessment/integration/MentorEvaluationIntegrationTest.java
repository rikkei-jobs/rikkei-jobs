package com.rikkei.jobs.assessment.integration;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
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

@SpringBootTest
@Testcontainers
@ActiveProfiles("dev")
@DisplayName("DG-04 Mentor Evaluation Hardening Integration Tests")
class MentorEvaluationIntegrationTest {

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("jwt.secret", () -> "dg04-mentor-evaluation-it-secret-key-32-bytes!");
    }

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private JwtService jwtService;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private ObjectMapper objectMapper;

    private MockMvc mockMvc;
    private User mentor1;
    private User mentor2;
    private User candidate1;
    private User candidate2;
    private User hr2;
    private User staff1;
    private User admin1;
    private Long internshipTemplateId;
    private Long interviewTemplateId;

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
        mentor1 = userRepository.findByEmail("mentor1@rikkeijobs.test").orElseThrow();
        mentor2 = userRepository.findByEmail("mentor2@rikkeijobs.test").orElseThrow();
        candidate1 = userRepository.findByEmail("candidate1@rikkeijobs.test").orElseThrow();
        candidate2 = userRepository.findByEmail("candidate2@rikkeijobs.test").orElseThrow();
        hr2 = userRepository.findByEmail("hr2@rikkeijobs.test").orElseThrow();
        staff1 = userRepository.findByEmail("staff1@rikkeijobs.test").orElseThrow();
        admin1 = userRepository.findByEmail("admin1@rikkeijobs.test").orElseThrow();
        internshipTemplateId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM evaluation_templates WHERE context = 'INTERNSHIP' AND active = TRUE LIMIT 1",
                        Long.class);
        interviewTemplateId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM evaluation_templates WHERE context = 'INTERVIEW' AND active = TRUE LIMIT 1",
                        Long.class);
    }

    @Test
    @DisplayName(
            "A1 & K13: Two mentors see only their own interview & internship tasks with deadline, roundNo, roundName, statuses & batchId filter")
    void testTwoMentorsIsolationStatusesBatchFilterAndMetadata() throws Exception {
        // 1. From V26: mentor1 owns interview rounds 1, 2, 3; mentor2 owns round 4; rounds 5, 6
        // belong to other interviewers
        MvcResult m1Interview =
                mockMvc.perform(
                                get("/api/v1/mentor/evaluation-tasks")
                                        .param("context", "INTERVIEW")
                                        .with(asUser(mentor1)))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.context").value("INTERVIEW"))
                        .andExpect(jsonPath("$.total").value(3))
                        .andExpect(jsonPath("$.remainingCount").value(3))
                        .andExpect(jsonPath("$.items", hasSize(3)))
                        .andReturn();

        JsonNode m1Root = objectMapper.readTree(m1Interview.getResponse().getContentAsString());
        for (JsonNode item : m1Root.path("items")) {
            long rId = item.path("interviewRoundId").asLong();
            assertTrue(rId >= 1 && rId <= 3, "mentor1 must only see rounds 1..3, saw " + rId);
            assertTrue(item.path("roundNo").asInt() >= 1);
            assertFalse(item.path("roundName").asText().isBlank());
            assertFalse(item.path("deadline").asText().isBlank());
            assertEquals("NOT_STARTED", item.path("status").asText());
        }

        MvcResult m2Interview =
                mockMvc.perform(
                                get("/api/v1/mentor/evaluation-tasks")
                                        .param("context", "INTERVIEW")
                                        .with(asUser(mentor2)))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.total").value(1))
                        .andExpect(jsonPath("$.remainingCount").value(1))
                        .andExpect(jsonPath("$.items[0].interviewRoundId").value(4))
                        .andExpect(jsonPath("$.items[0].roundNo").value(2))
                        .andExpect(
                                jsonPath("$.items[0].roundName")
                                        .value("Vòng 2: Phỏng vấn quản lý kỹ thuật"))
                        .andReturn();
        assertFalse(
                objectMapper
                        .readTree(m2Interview.getResponse().getContentAsString())
                        .path("items")
                        .get(0)
                        .path("deadline")
                        .asText()
                        .isBlank());

        // 2. Seed internships for mentor1 (2 batches) and mentor2 (1 batch) and verify all 3
        // statuses + batch filter + remainingCount
        String m1BatchA = "IT-A1-BATCH-A";
        String m1BatchB = "IT-A1-BATCH-B";
        String m2Batch = "IT-A1-BATCH-M2";
        insertInternship(
                candidate1.getId(),
                m1BatchA,
                "Batch Alpha",
                mentor1.getEmail(),
                LocalDate.of(2026, 11, 30));
        insertInternship(candidate2.getId(), m1BatchB, "Batch Beta", mentor1.getEmail(), null);
        insertInternship(
                candidate1.getId(),
                m2Batch,
                "Batch Mentor2",
                mentor2.getEmail(),
                LocalDate.of(2026, 12, 15));

        Long round1EvalId = null;
        try {
            // Create DRAFT for mentor1 on m1BatchA
            mockMvc.perform(
                            post("/api/v1/evaluations")
                                    .with(asUser(mentor1))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            """
                                            {"templateId":%d,"userId":%d,"context":"INTERNSHIP","batchId":"%s","scores":[]}
                                            """
                                                    .formatted(
                                                            internshipTemplateId,
                                                            candidate1.getId(),
                                                            m1BatchA)))
                    .andExpect(status().isCreated());

            // Create + submit for mentor1 on interview round 1
            String createRound1Res =
                    mockMvc.perform(
                                    post("/api/v1/evaluations")
                                            .with(asUser(mentor1))
                                            .contentType(MediaType.APPLICATION_JSON)
                                            .content(
                                                    """
                                                    {"templateId":%d,"userId":%d,"context":"INTERVIEW","interviewRoundId":1,"scores":[]}
                                                    """
                                                            .formatted(
                                                                    interviewTemplateId,
                                                                    candidate1.getId())))
                            .andExpect(status().isCreated())
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            JsonNode round1Eval = objectMapper.readTree(createRound1Res);
            round1EvalId = round1Eval.path("id").asLong();

            List<String> fullScoreJson = new ArrayList<>();
            for (JsonNode score : round1Eval.path("scores")) {
                fullScoreJson.add(
                        "{\"criterionId\":"
                                + score.path("criterionId").asLong()
                                + ",\"score\":85,\"comment\":\"Good\"}");
            }
            mockMvc.perform(
                            put("/api/v1/evaluations/" + round1EvalId)
                                    .with(asUser(mentor1))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            "{\"overallComment\":\"Solid\",\"scores\":["
                                                    + String.join(",", fullScoreJson)
                                                    + "]}"))
                    .andExpect(status().isOk());
            mockMvc.perform(
                            post("/api/v1/evaluations/" + round1EvalId + "/submit")
                                    .with(asUser(mentor1)))
                    .andExpect(status().isOk());

            // Verify INTERVIEW remainingCount drops from 3 to 2 and round 1 is SUBMITTED
            mockMvc.perform(
                            get("/api/v1/mentor/evaluation-tasks")
                                    .param("context", "INTERVIEW")
                                    .with(asUser(mentor1)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.total").value(3))
                    .andExpect(jsonPath("$.remainingCount").value(2));

            // Verify INTERNSHIP list for mentor1: DRAFT + NOT_STARTED, deadline YYYY-MM-DD and
            // null.
            // V34 (HS-03) seeds a third mentor1 internship (IOC-JB-2026-09) for the IOC portfolio.
            MvcResult m1InternAll =
                    mockMvc.perform(
                                    get("/api/v1/mentor/evaluation-tasks")
                                            .param("context", "INTERNSHIP")
                                            .with(asUser(mentor1)))
                            .andExpect(status().isOk())
                            .andExpect(jsonPath("$.total").value(3))
                            .andExpect(jsonPath("$.remainingCount").value(3))
                            .andReturn();
            JsonNode internItems =
                    objectMapper
                            .readTree(m1InternAll.getResponse().getContentAsString())
                            .path("items");
            boolean sawDraftAlpha = false;
            boolean sawNotStartedBeta = false;
            for (JsonNode item : internItems) {
                assertNotEquals(
                        m2Batch,
                        item.path("batchId").asText(),
                        "mentor1 must NOT see mentor2's internship batch");
                if (m1BatchA.equals(item.path("batchId").asText())) {
                    assertEquals("DRAFT", item.path("status").asText());
                    assertEquals("2026-11-30", item.path("deadline").asText());
                    sawDraftAlpha = true;
                } else if (m1BatchB.equals(item.path("batchId").asText())) {
                    assertEquals("NOT_STARTED", item.path("status").asText());
                    assertTrue(item.path("deadline").isNull());
                    sawNotStartedBeta = true;
                }
            }
            assertTrue(sawDraftAlpha && sawNotStartedBeta);

            // Verify batchId filter for INTERNSHIP
            mockMvc.perform(
                            get("/api/v1/mentor/evaluation-tasks")
                                    .param("context", "INTERNSHIP")
                                    .param("batchId", m1BatchA)
                                    .with(asUser(mentor1)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.total").value(1))
                    .andExpect(jsonPath("$.items[0].batchId").value(m1BatchA))
                    .andExpect(jsonPath("$.items[0].status").value("DRAFT"));

            // Verify mentor2 sees ONLY her own internship
            mockMvc.perform(
                            get("/api/v1/mentor/evaluation-tasks")
                                    .param("context", "INTERNSHIP")
                                    .with(asUser(mentor2)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.total").value(1))
                    .andExpect(jsonPath("$.items[0].batchId").value(m2Batch));
        } finally {
            if (round1EvalId != null) {
                jdbcTemplate.update(
                        "DELETE FROM skill_evidences WHERE source = 'MENTOR' AND source_ref = ?",
                        String.valueOf(round1EvalId));
            }
            jdbcTemplate.update(
                    "DELETE FROM evaluations WHERE batch_id IN (?, ?) OR (mentor_id = ? AND context = 'INTERVIEW' AND interview_round_id = 1)",
                    m1BatchA,
                    m1BatchB,
                    mentor1.getId());
            jdbcTemplate.update(
                    "DELETE FROM internships WHERE batch_id IN (?, ?, ?)",
                    m1BatchA,
                    m1BatchB,
                    m2Batch);
        }
    }

    @Test
    @DisplayName("K13: Missing/invalid context, batchId on INTERVIEW, and batchId > 255 return 400")
    void testGetEvaluationTasksValidationAndOpenApiCodes() throws Exception {
        mockMvc.perform(get("/api/v1/mentor/evaluation-tasks").with(asUser(mentor1)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(
                        get("/api/v1/mentor/evaluation-tasks")
                                .param("context", "INVALID")
                                .with(asUser(mentor1)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(
                        get("/api/v1/mentor/evaluation-tasks")
                                .param("context", "INTERVIEW")
                                .param("batchId", "IOC-JB-2026-09")
                                .with(asUser(mentor1)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(
                        get("/api/v1/mentor/evaluation-tasks")
                                .param("context", "INTERNSHIP")
                                .param("batchId", "X".repeat(256))
                                .with(asUser(mentor1)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Verify OpenAPI spec does NOT contain phantom error codes INVALID_CONTEXT /
        // BATCH_ID_NOT_ALLOWED
        String apiDocs =
                mockMvc.perform(get("/api/api-docs"))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertFalse(apiDocs.contains("INVALID_CONTEXT"));
        assertFalse(apiDocs.contains("BATCH_ID_NOT_ALLOWED"));
    }

    @Test
    @DisplayName(
            "RBAC & Anti-IDOR: 401 anonymous, 403 non-MENTOR (and profiles/skills stays 403 for MENTOR), indistinguishable 404")
    void testRoleMatrixAndAntiIdorIndistinguishable404() throws Exception {
        // 401 anonymous
        mockMvc.perform(get("/api/v1/mentor/evaluation-tasks").param("context", "INTERNSHIP"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mockMvc.perform(
                        get("/api/v1/mentor/evaluation-tasks/candidate-summary")
                                .param("context", "INTERVIEW")
                                .param("userId", "1")
                                .param("interviewRoundId", "1"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        // 403 non-MENTOR roles
        for (User nonMentor : List.of(candidate1, hr2, staff1, admin1)) {
            mockMvc.perform(
                            get("/api/v1/mentor/evaluation-tasks")
                                    .param("context", "INTERNSHIP")
                                    .with(asUser(nonMentor)))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
            mockMvc.perform(
                            get("/api/v1/mentor/evaluation-tasks/candidate-summary")
                                    .param("context", "INTERVIEW")
                                    .param("userId", "1")
                                    .param("interviewRoundId", "1")
                                    .with(asUser(nonMentor)))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
            mockMvc.perform(get("/api/v1/evaluations/1").with(asUser(nonMentor)))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        }

        // K14: Existing /profiles/{userId}/skills remains 403 FORBIDDEN for MENTOR
        mockMvc.perform(get("/api/v1/profiles/1/skills").with(asUser(mentor1)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));

        // Indistinguishable 404 for GET /evaluations/{id} (nonexistent vs mentor1's eval 1 read by
        // mentor2)
        String missingEvalBody =
                mockMvc.perform(get("/api/v1/evaluations/999999").with(asUser(mentor2)))
                        .andExpect(status().isNotFound())
                        .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        String foreignEvalBody =
                mockMvc.perform(get("/api/v1/evaluations/1").with(asUser(mentor2)))
                        .andExpect(status().isNotFound())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertEquals(missingEvalBody, foreignEvalBody);

        // Indistinguishable 404 for POST /evaluations (nonexistent round vs another interviewer's
        // round)
        String missingTaskCreateBody =
                mockMvc.perform(
                                post("/api/v1/evaluations")
                                        .with(asUser(mentor1))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                """
                                                {"templateId":%d,"userId":%d,"context":"INTERVIEW","interviewRoundId":999999,"scores":[]}
                                                """
                                                        .formatted(
                                                                interviewTemplateId,
                                                                candidate1.getId())))
                        .andExpect(status().isNotFound())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        String foreignTaskCreateBody =
                mockMvc.perform(
                                post("/api/v1/evaluations")
                                        .with(asUser(mentor1))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                """
                                                {"templateId":%d,"userId":%d,"context":"INTERVIEW","interviewRoundId":4,"scores":[]}
                                                """
                                                        .formatted(
                                                                interviewTemplateId,
                                                                candidate1.getId())))
                        .andExpect(status().isNotFound())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertEquals(missingTaskCreateBody, foreignTaskCreateBody);
    }

    @Test
    @DisplayName(
            "K8/D2: Create evaluation rejects missing/contradictory fields (400) and unassigned/foreign tasks (404)")
    void testCreateEvaluationEnforcesAssignmentAndValidation() throws Exception {
        // 1. INTERNSHIP without batchId -> 400 VALIDATION_ERROR
        mockMvc.perform(
                        post("/api/v1/evaluations")
                                .with(asUser(mentor1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        """
                                        {"templateId":%d,"userId":%d,"context":"INTERNSHIP","scores":[]}
                                        """
                                                .formatted(
                                                        internshipTemplateId, candidate1.getId())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // 2. INTERNSHIP with both batchId and interviewRoundId -> 400 VALIDATION_ERROR
        mockMvc.perform(
                        post("/api/v1/evaluations")
                                .with(asUser(mentor1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        """
                                        {"templateId":%d,"userId":%d,"context":"INTERNSHIP","batchId":"B1","interviewRoundId":1,"scores":[]}
                                        """
                                                .formatted(
                                                        internshipTemplateId, candidate1.getId())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // 3. INTERVIEW without interviewRoundId -> 400 VALIDATION_ERROR
        mockMvc.perform(
                        post("/api/v1/evaluations")
                                .with(asUser(mentor1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        """
                                        {"templateId":%d,"userId":%d,"context":"INTERVIEW","scores":[]}
                                        """
                                                .formatted(
                                                        interviewTemplateId, candidate1.getId())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // 4. INTERVIEW with batchId -> 400 VALIDATION_ERROR
        mockMvc.perform(
                        post("/api/v1/evaluations")
                                .with(asUser(mentor1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        """
                                        {"templateId":%d,"userId":%d,"context":"INTERVIEW","batchId":"B1","interviewRoundId":1,"scores":[]}
                                        """
                                                .formatted(
                                                        interviewTemplateId, candidate1.getId())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // 5. Unassigned internship batch -> 404 NOT_FOUND
        mockMvc.perform(
                        post("/api/v1/evaluations")
                                .with(asUser(mentor1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        """
                                        {"templateId":%d,"userId":%d,"context":"INTERNSHIP","batchId":"UNASSIGNED-BATCH","scores":[]}
                                        """
                                                .formatted(
                                                        internshipTemplateId, candidate1.getId())))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        // 6. Nonexistent interviewRoundId -> 404 NOT_FOUND
        mockMvc.perform(
                        post("/api/v1/evaluations")
                                .with(asUser(mentor1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        """
                                        {"templateId":%d,"userId":%d,"context":"INTERVIEW","interviewRoundId":999999,"scores":[]}
                                        """
                                                .formatted(
                                                        interviewTemplateId, candidate1.getId())))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        // 7. Round belonging to another candidate (round 1 belongs to candidate1, passed with
        // candidate2) -> 404 NOT_FOUND
        mockMvc.perform(
                        post("/api/v1/evaluations")
                                .with(asUser(mentor1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        """
                                        {"templateId":%d,"userId":%d,"context":"INTERVIEW","interviewRoundId":1,"scores":[]}
                                        """
                                                .formatted(
                                                        interviewTemplateId, candidate2.getId())))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        // 8. Round assigned to another interviewer (round 5 belongs to fe-lead@cmcglobal.test) ->
        // 404 NOT_FOUND
        mockMvc.perform(
                        post("/api/v1/evaluations")
                                .with(asUser(mentor1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        """
                                        {"templateId":%d,"userId":%d,"context":"INTERVIEW","interviewRoundId":5,"scores":[]}
                                        """
                                                .formatted(
                                                        interviewTemplateId, candidate1.getId())))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    @DisplayName(
            "K9: batchId > 255 chars returns 400 VALIDATION_ERROR and 25 chars does not return 409")
    void testCreateEvaluationBatchIdLengthValidation() throws Exception {
        String batch300 = "B".repeat(300);
        mockMvc.perform(
                        post("/api/v1/evaluations")
                                .with(asUser(mentor1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        """
                                        {"templateId":%d,"userId":%d,"context":"INTERNSHIP","batchId":"%s","scores":[]}
                                        """
                                                .formatted(
                                                        internshipTemplateId,
                                                        candidate1.getId(),
                                                        batch300)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        String batch25 = "IOC-BATCH-123456789012345";
        MvcResult res25 =
                mockMvc.perform(
                                post("/api/v1/evaluations")
                                        .with(asUser(mentor1))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                """
                                                {"templateId":%d,"userId":%d,"context":"INTERNSHIP","batchId":"%s","scores":[]}
                                                """
                                                        .formatted(
                                                                internshipTemplateId,
                                                                candidate1.getId(),
                                                                batch25)))
                        .andReturn();
        assertNotEquals(409, res25.getResponse().getStatus());
    }

    @Test
    @DisplayName(
            "K10/D3: 10 parallel create requests for same (mentor, task) produce exactly one 201 and nine 409")
    void testConcurrentCreateEvaluationAllowsOnlyOnePerMentorAndTask() throws Exception {
        String batchId = "IOC-K10-CONCURRENT-BATCH";
        insertInternship(
                candidate1.getId(),
                batchId,
                "Concurrent Batch",
                mentor1.getEmail(),
                LocalDate.now().plusDays(10));

        try {
            String payload =
                    """
                    {"templateId":%d,"userId":%d,"context":"INTERNSHIP","batchId":"%s","scores":[]}
                    """
                            .formatted(internshipTemplateId, candidate1.getId(), batchId);

            int threads = 10;
            CountDownLatch start = new CountDownLatch(1);
            CountDownLatch done = new CountDownLatch(threads);
            AtomicInteger createdCount = new AtomicInteger();
            AtomicInteger conflictCount = new AtomicInteger();
            AtomicInteger otherCount = new AtomicInteger();

            try (ExecutorService pool = Executors.newFixedThreadPool(threads)) {
                try {
                    for (int i = 0; i < threads; i++) {
                        pool.submit(
                                () -> {
                                    try {
                                        start.await();
                                        MvcResult res =
                                                mockMvc.perform(
                                                                post("/api/v1/evaluations")
                                                                        .with(asUser(mentor1))
                                                                        .contentType(
                                                                                MediaType
                                                                                        .APPLICATION_JSON)
                                                                        .content(payload))
                                                        .andReturn();
                                        int status = res.getResponse().getStatus();
                                        if (status == 201) {
                                            createdCount.incrementAndGet();
                                        } else if (status == 409) {
                                            conflictCount.incrementAndGet();
                                        } else {
                                            otherCount.incrementAndGet();
                                        }
                                    } catch (Exception ex) {
                                        otherCount.incrementAndGet();
                                    } finally {
                                        done.countDown();
                                    }
                                });
                    }

                    start.countDown();
                    done.await(15, TimeUnit.SECONDS);
                } finally {
                    pool.shutdownNow();
                }
            }

            assertEquals(0, otherCount.get(), "No unexpected status codes allowed");
            assertEquals(1, createdCount.get(), "Exactly 1 create must succeed with 201");
            assertEquals(9, conflictCount.get(), "Remaining 9 creates must fail with 409 CONFLICT");
        } finally {
            jdbcTemplate.update("DELETE FROM evaluations WHERE batch_id = ?", batchId);
            jdbcTemplate.update("DELETE FROM internships WHERE batch_id = ?", batchId);
        }
    }

    @Test
    @DisplayName(
            "K12: Task matching requires candidate AND task match, and deterministically picks SUBMITTED then highest id on legacy duplicates")
    void testInterviewTaskDoesNotShowWrongCandidatesEvaluationAndDeterministicDuplicates()
            throws Exception {
        // Even if a legacy evaluation exists for candidate2 with interview_round_id = 1,
        // candidate1's round 1 must remain NOT_STARTED
        Long wrongCandEvalId =
                jdbcTemplate.queryForObject(
                        """
                        INSERT INTO evaluations (template_id, user_id, mentor_id, context, batch_id, interview_round_id, status, overall_comment, version)
                        VALUES (?, ?, ?, 'INTERVIEW', NULL, 1, 'SUBMITTED', 'Legacy wrong candidate row', 0)
                        RETURNING id
                        """,
                        Long.class,
                        interviewTemplateId,
                        candidate2.getId(),
                        mentor1.getId());

        // Also seed legacy duplicates for candidate1 on round 2: older DRAFT, newer DRAFT, and
        // SUBMITTED (must pick SUBMITTED!)
        Long draftOlderId =
                jdbcTemplate.queryForObject(
                        """
                        INSERT INTO evaluations (template_id, user_id, mentor_id, context, batch_id, interview_round_id, status, overall_comment, version)
                        VALUES (?, ?, ?, 'INTERVIEW', NULL, 2, 'DRAFT', 'Older draft', 0)
                        RETURNING id
                        """,
                        Long.class,
                        interviewTemplateId,
                        candidate1.getId(),
                        mentor1.getId());
        Long submittedWinnerId =
                jdbcTemplate.queryForObject(
                        """
                        INSERT INTO evaluations (template_id, user_id, mentor_id, context, batch_id, interview_round_id, status, overall_comment, version)
                        VALUES (?, ?, ?, 'INTERVIEW', NULL, 2, 'SUBMITTED', 'Submitted winner', 0)
                        RETURNING id
                        """,
                        Long.class,
                        interviewTemplateId,
                        candidate1.getId(),
                        mentor1.getId());
        Long draftNewerThanSubmittedId =
                jdbcTemplate.queryForObject(
                        """
                        INSERT INTO evaluations (template_id, user_id, mentor_id, context, batch_id, interview_round_id, status, overall_comment, version)
                        VALUES (?, ?, ?, 'INTERVIEW', NULL, 2, 'DRAFT', 'Newer draft', 0)
                        RETURNING id
                        """,
                        Long.class,
                        interviewTemplateId,
                        candidate1.getId(),
                        mentor1.getId());

        // Seed 2 legacy DRAFTs on round 3 -> must pick highest id deterministically
        Long r3OlderDraftId =
                jdbcTemplate.queryForObject(
                        """
                        INSERT INTO evaluations (template_id, user_id, mentor_id, context, batch_id, interview_round_id, status, overall_comment, version)
                        VALUES (?, ?, ?, 'INTERVIEW', NULL, 3, 'DRAFT', 'R3 older', 0)
                        RETURNING id
                        """,
                        Long.class,
                        interviewTemplateId,
                        candidate1.getId(),
                        mentor1.getId());
        Long r3NewerDraftId =
                jdbcTemplate.queryForObject(
                        """
                        INSERT INTO evaluations (template_id, user_id, mentor_id, context, batch_id, interview_round_id, status, overall_comment, version)
                        VALUES (?, ?, ?, 'INTERVIEW', NULL, 3, 'DRAFT', 'R3 newer', 0)
                        RETURNING id
                        """,
                        Long.class,
                        interviewTemplateId,
                        candidate1.getId(),
                        mentor1.getId());

        try {
            MvcResult res =
                    mockMvc.perform(
                                    get("/api/v1/mentor/evaluation-tasks")
                                            .param("context", "INTERVIEW")
                                            .with(asUser(mentor1)))
                            .andExpect(status().isOk())
                            .andExpect(jsonPath("$.items[*].interviewRoundId", hasItem(1)))
                            .andReturn();

            JsonNode root = objectMapper.readTree(res.getResponse().getContentAsString());
            for (JsonNode item : root.path("items")) {
                long rId = item.path("interviewRoundId").asLong();
                if (rId == 1L) {
                    assertEquals(candidate1.getId().longValue(), item.path("userId").asLong());
                    assertEquals("NOT_STARTED", item.path("status").asText());
                    assertTrue(item.path("evaluationId").isNull());
                } else if (rId == 2L) {
                    assertEquals("SUBMITTED", item.path("status").asText());
                    assertEquals(submittedWinnerId.longValue(), item.path("evaluationId").asLong());
                } else if (rId == 3L) {
                    assertEquals("DRAFT", item.path("status").asText());
                    assertEquals(r3NewerDraftId.longValue(), item.path("evaluationId").asLong());
                }
            }
        } finally {
            jdbcTemplate.update(
                    "DELETE FROM evaluations WHERE id IN (?, ?, ?, ?, ?, ?)",
                    wrongCandEvalId,
                    draftOlderId,
                    submittedWinnerId,
                    draftNewerThanSubmittedId,
                    r3OlderDraftId,
                    r3NewerDraftId);
        }
    }

    @Test
    @DisplayName(
            "K14: Candidate summary returns skills + batch tasks without PII, validates params (400), and enforces anti-IDOR 404")
    void testCandidateSummaryEndpoint() throws Exception {
        String batchId = "IOC-K14-SUMMARY";
        Long internId =
                insertInternship(
                        candidate1.getId(),
                        batchId,
                        "Summary Batch",
                        mentor1.getEmail(),
                        LocalDate.of(2026, 12, 1));
        jdbcTemplate.update(
                """
                INSERT INTO internship_tasks (internship_id, title, accepted_score, accepted_at)
                VALUES (?, 'Build REST API', 92.50, ?)
                """,
                internId,
                OffsetDateTime.now());

        try {
            // 1. INTERNSHIP summary returns skills + internshipTasks and ZERO PII
            MvcResult internRes =
                    mockMvc.perform(
                                    get("/api/v1/mentor/evaluation-tasks/candidate-summary")
                                            .param("context", "INTERNSHIP")
                                            .param("userId", candidate1.getId().toString())
                                            .param("batchId", batchId)
                                            .with(asUser(mentor1)))
                            .andExpect(status().isOk())
                            .andExpect(jsonPath("$.userId").value(candidate1.getId()))
                            .andExpect(jsonPath("$.skills").isArray())
                            .andExpect(jsonPath("$.internshipTasks", hasSize(1)))
                            .andExpect(
                                    jsonPath("$.internshipTasks[0].title").value("Build REST API"))
                            .andReturn();
            JsonNode internJson =
                    objectMapper.readTree(internRes.getResponse().getContentAsString());
            assertFalse(internJson.has("email"));
            assertFalse(internJson.has("phone"));
            assertFalse(internJson.has("fullName"));
            assertFalse(internJson.path("skills").isEmpty());
            JsonNode firstSkill = internJson.path("skills").get(0);
            assertTrue(firstSkill.has("skillId"));
            assertTrue(firstSkill.has("skillCode"));
            assertTrue(firstSkill.has("skillName"));
            assertTrue(firstSkill.has("verifiedScore"));
            assertTrue(firstSkill.has("selfScore"));
            assertTrue(firstSkill.has("level"));

            // 2. INTERVIEW summary returns skills and empty internshipTasks
            mockMvc.perform(
                            get("/api/v1/mentor/evaluation-tasks/candidate-summary")
                                    .param("context", "INTERVIEW")
                                    .param("userId", candidate1.getId().toString())
                                    .param("interviewRoundId", "1")
                                    .with(asUser(mentor1)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.userId").value(candidate1.getId()))
                    .andExpect(jsonPath("$.skills").isArray())
                    .andExpect(jsonPath("$.internshipTasks", hasSize(0)));

            // 3. 400 validation errors (missing batchId for INTERNSHIP, batchId on INTERVIEW, etc.)
            mockMvc.perform(
                            get("/api/v1/mentor/evaluation-tasks/candidate-summary")
                                    .param("context", "INTERNSHIP")
                                    .param("userId", candidate1.getId().toString())
                                    .with(asUser(mentor1)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
            mockMvc.perform(
                            get("/api/v1/mentor/evaluation-tasks/candidate-summary")
                                    .param("context", "INTERVIEW")
                                    .param("userId", candidate1.getId().toString())
                                    .param("batchId", batchId)
                                    .param("interviewRoundId", "1")
                                    .with(asUser(mentor1)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

            // 4. Indistinguishable 404 anti-IDOR: nonexistent batch vs mentor1's batch queried by
            // mentor2
            String missingSummary =
                    mockMvc.perform(
                                    get("/api/v1/mentor/evaluation-tasks/candidate-summary")
                                            .param("context", "INTERNSHIP")
                                            .param("userId", candidate1.getId().toString())
                                            .param("batchId", "NO-SUCH-BATCH")
                                            .with(asUser(mentor2)))
                            .andExpect(status().isNotFound())
                            .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            String foreignSummary =
                    mockMvc.perform(
                                    get("/api/v1/mentor/evaluation-tasks/candidate-summary")
                                            .param("context", "INTERNSHIP")
                                            .param("userId", candidate1.getId().toString())
                                            .param("batchId", batchId)
                                            .with(asUser(mentor2)))
                            .andExpect(status().isNotFound())
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            assertEquals(missingSummary, foreignSummary);
        } finally {
            jdbcTemplate.update("DELETE FROM internships WHERE batch_id = ?", batchId);
        }
    }

    @Test
    @DisplayName(
            "K16: Existing DRAFT/SUBMITTED evaluation opens, updates, and submits even after its template is deactivated")
    void testDeactivatedTemplateEvaluationCanStillOpenUpdateAndSubmit() throws Exception {
        // Insert a temporary template, create a DRAFT evaluation, then deactivate the template
        Long tempTemplateId =
                jdbcTemplate.queryForObject(
                        """
                        INSERT INTO evaluation_templates (name, position, context, active)
                        VALUES ('Temp K16 Template', 'Backend', 'INTERVIEW', TRUE)
                        RETURNING id
                        """,
                        Long.class);
        Long crit1Id =
                jdbcTemplate.queryForObject(
                        """
                        INSERT INTO evaluation_criteria (template_id, skill_id, description, weight)
                        SELECT ?, id, 'K16 Java Criterion', 100.00 FROM skills WHERE code = 'JAVA'
                        RETURNING id
                        """,
                        Long.class,
                        tempTemplateId);

        Long evalId = null;
        try {
            String createBody =
                    mockMvc.perform(
                                    post("/api/v1/evaluations")
                                            .with(asUser(mentor1))
                                            .contentType(MediaType.APPLICATION_JSON)
                                            .content(
                                                    """
                                                    {"templateId":%d,"userId":%d,"context":"INTERVIEW","interviewRoundId":3,"scores":[]}
                                                    """
                                                            .formatted(
                                                                    tempTemplateId,
                                                                    candidate1.getId())))
                            .andExpect(status().isCreated())
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            evalId = objectMapper.readTree(createBody).path("id").asLong();

            // Deactivate the template
            jdbcTemplate.update(
                    "UPDATE evaluation_templates SET active = FALSE WHERE id = ?", tempTemplateId);

            // Creating a NEW evaluation on inactive template must still be rejected (400)
            mockMvc.perform(
                            post("/api/v1/evaluations")
                                    .with(asUser(mentor1))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            """
                                            {"templateId":%d,"userId":%d,"context":"INTERVIEW","interviewRoundId":2,"scores":[]}
                                            """
                                                    .formatted(tempTemplateId, candidate1.getId())))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

            // Existing DRAFT must STILL open with template metadata + criteria even though active =
            // false
            mockMvc.perform(get("/api/v1/evaluations/" + evalId).with(asUser(mentor1)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.templateName").value("Temp K16 Template"))
                    .andExpect(jsonPath("$.templatePosition").value("Backend"))
                    .andExpect(jsonPath("$.templateActive").value(false))
                    .andExpect(jsonPath("$.templateCriteria", hasSize(1)))
                    .andExpect(jsonPath("$.templateCriteria[0].criterionId").value(crit1Id))
                    .andExpect(jsonPath("$.templateCriteria[0].skillCode").value("JAVA"))
                    .andExpect(
                            jsonPath("$.templateCriteria[0].description")
                                    .value("K16 Java Criterion"))
                    .andExpect(jsonPath("$.scores[0].skillCode").value("JAVA"))
                    .andExpect(
                            jsonPath("$.scores[0].criterionDescription")
                                    .value("K16 Java Criterion"));

            // Existing DRAFT must STILL update and submit with score 0
            mockMvc.perform(
                            put("/api/v1/evaluations/" + evalId)
                                    .with(asUser(mentor1))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            """
                                            {"overallComment":"Closed template still submits","scores":[{"criterionId":%d,"score":0,"comment":"Zero valid"}]}
                                            """
                                                    .formatted(crit1Id)))
                    .andExpect(status().isOk());

            mockMvc.perform(post("/api/v1/evaluations/" + evalId + "/submit").with(asUser(mentor1)))
                    .andExpect(status().isOk());

            mockMvc.perform(get("/api/v1/evaluations/" + evalId).with(asUser(mentor1)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("SUBMITTED"))
                    .andExpect(jsonPath("$.scores[0].score").value(0));
        } finally {
            if (evalId != null) {
                jdbcTemplate.update(
                        "DELETE FROM skill_evidences WHERE source = 'MENTOR' AND source_ref = ?",
                        String.valueOf(evalId));
                jdbcTemplate.update("DELETE FROM evaluations WHERE id = ?", evalId);
            }
            jdbcTemplate.update("DELETE FROM evaluation_templates WHERE id = ?", tempTemplateId);
        }
    }

    @Test
    @DisplayName(
            "F1 / D6: PUT with null or omitted score clears it, unlisted criteria and null comments stay intact, submit returns 400")
    void testUpdateEvaluationClearsNullAndOmittedScoresUnderD6() throws Exception {
        String batchId = "IOC-F1-D6-CLEAR";
        insertInternship(
                candidate1.getId(),
                batchId,
                "F1 D6 Batch",
                mentor1.getEmail(),
                LocalDate.of(2026, 12, 15));

        Long evalId = null;
        try {
            String createBody =
                    mockMvc.perform(
                                    post("/api/v1/evaluations")
                                            .with(asUser(mentor1))
                                            .contentType(MediaType.APPLICATION_JSON)
                                            .content(
                                                    """
                                                    {"templateId":%d,"userId":%d,"context":"INTERNSHIP","batchId":"%s","scores":[]}
                                                    """
                                                            .formatted(
                                                                    internshipTemplateId,
                                                                    candidate1.getId(),
                                                                    batchId)))
                            .andExpect(status().isCreated())
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            JsonNode created = objectMapper.readTree(createBody);
            evalId = created.path("id").asLong();

            List<Long> criterionIds = new ArrayList<>();
            for (JsonNode criterion : created.path("templateCriteria")) {
                criterionIds.add(criterion.path("criterionId").asLong());
            }
            assertEquals(5, criterionIds.size());

            List<String> initialScores = new ArrayList<>();
            for (Long cid : criterionIds) {
                initialScores.add(
                        "{\"criterionId\":" + cid + ",\"score\":80,\"comment\":\"Saved comment\"}");
            }
            mockMvc.perform(
                            put("/api/v1/evaluations/" + evalId)
                                    .with(asUser(mentor1))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            "{\"overallComment\":\"Saved overall\",\"scores\":["
                                                    + String.join(",", initialScores)
                                                    + "]}"))
                    .andExpect(status().isOk());

            // Send PUT with ONLY c0 (score: null, comment: null) and c1 (omitted score/comment),
            // leaving c2..c4 unlisted and overallComment: null
            Long c0 = criterionIds.get(0);
            Long c1 = criterionIds.get(1);
            mockMvc.perform(
                            put("/api/v1/evaluations/" + evalId)
                                    .with(asUser(mentor1))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            """
                                            {"overallComment":null,"scores":[{"criterionId":%d,"score":null,"comment":null},{"criterionId":%d}]}
                                            """
                                                    .formatted(c0, c1)))
                    .andExpect(status().isOk());

            String afterBody =
                    mockMvc.perform(get("/api/v1/evaluations/" + evalId).with(asUser(mentor1)))
                            .andExpect(status().isOk())
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            JsonNode afterJson = objectMapper.readTree(afterBody);
            assertEquals("Saved overall", afterJson.path("overallComment").asText());

            for (JsonNode scoreNode : afterJson.path("scores")) {
                long cid = scoreNode.path("criterionId").asLong();
                if (cid == c0 || cid == c1) {
                    assertTrue(
                            scoreNode.path("score").isNull(),
                            "Expected null score after clearing criterion " + cid);
                } else {
                    assertEquals(
                            80,
                            scoreNode.path("score").asInt(),
                            "Expected unlisted criterion " + cid + " to keep score 80");
                }
                assertEquals(
                        "Saved comment",
                        scoreNode.path("comment").asText(),
                        "Expected null/omitted comment to keep stored comment for " + cid);
            }

            // Submit must fail with 400 VALIDATION_ERROR because c0 and c1 are unscored
            mockMvc.perform(post("/api/v1/evaluations/" + evalId + "/submit").with(asUser(mentor1)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        } finally {
            if (evalId != null) {
                jdbcTemplate.update(
                        "DELETE FROM skill_evidences WHERE source = 'MENTOR' AND source_ref = ?",
                        String.valueOf(evalId));
                jdbcTemplate.update("DELETE FROM evaluations WHERE id = ?", evalId);
            }
            jdbcTemplate.update("DELETE FROM internships WHERE batch_id = ?", batchId);
        }
    }

    private Long insertInternship(
            Long userId, String batchId, String batchName, String mentorEmail, LocalDate endDate) {
        return jdbcTemplate.queryForObject(
                """
                INSERT INTO internships (user_id, batch_id, batch_name, mentor_email, start_date, end_date, synced_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (user_id, batch_id) DO UPDATE SET mentor_email = EXCLUDED.mentor_email
                RETURNING id
                """,
                Long.class,
                userId,
                batchId,
                batchName,
                mentorEmail,
                LocalDate.of(2026, 9, 1),
                endDate,
                OffsetDateTime.now());
    }
}
