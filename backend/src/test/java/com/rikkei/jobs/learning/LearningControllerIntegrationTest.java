package com.rikkei.jobs.learning;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rikkei.jobs.candidate.service.CandidatePublicService;
import com.rikkei.jobs.common.client.ExternalApiClient;
import com.rikkei.jobs.common.exception.ExternalUnavailableException;
import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import com.rikkei.jobs.learning.repository.EnrollmentRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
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
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest(properties = {"app.sync.on-open-enabled=false", "app.sync.nightly-cron=-"})
@Testcontainers
@ActiveProfiles("dev")
@DisplayName("Learning DT-02 & DT-03 controller integration tests")
class LearningControllerIntegrationTest {

    private static final long CANDIDATE_USER_ID = 1L;
    private static final long CANDIDATE_TWO_USER_ID = 2L;
    private static final long CANDIDATE_THREE_USER_ID = 3L;
    private static final String DOCKER_COURSE = "LMS-C-DOCKER-01";

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @MockitoBean private ExternalApiClient externalApiClient;
    @MockitoSpyBean private CandidatePublicService candidatePublicService;

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private JwtService jwtService;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private EnrollmentRepository enrollmentRepository;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        jdbcTemplate.update(
                "INSERT INTO candidate_targets (user_id, position_id, chosen_at) VALUES (?, 1, NOW())"
                        + " ON CONFLICT (user_id) DO UPDATE SET position_id = 1, job_id = NULL",
                CANDIDATE_USER_ID);
        candidatePublicService.recomputeCandidateSkills(CANDIDATE_USER_ID);
    }

    @AfterEach
    void tearDown() {
        reset(externalApiClient);
        jdbcTemplate.update("DELETE FROM enrollments WHERE user_id = ?", CANDIDATE_USER_ID);
        jdbcTemplate.update(
                "DELETE FROM external_records WHERE user_id = ? AND source = 'LMS'"
                        + " AND source_code IN ('LMS-C-DOCKER-01', 'LMS-C-GIT-01', 'LMS-C-JAVA-02', 'LMS-C-SQL-01', 'LMS-C-SPRING-01', 'LMS-C-REACT-01')",
                CANDIDATE_USER_ID);
        jdbcTemplate.update(
                "DELETE FROM learning_path_steps WHERE path_id IN (SELECT id FROM learning_paths WHERE user_id = ? AND id > 2)",
                CANDIDATE_USER_ID);
        jdbcTemplate.update(
                "DELETE FROM learning_paths WHERE user_id = ? AND id > 2", CANDIDATE_USER_ID);
        jdbcTemplate.update(
                "UPDATE learning_paths SET status = 'ACTIVE' WHERE id = 2 AND user_id = ?",
                CANDIDATE_USER_ID);
        jdbcTemplate.update(
                "UPDATE learning_path_steps SET status = 'PENDING', done_at = NULL WHERE path_id = 2",
                new Object[] {});
        jdbcTemplate.update("DELETE FROM candidate_targets WHERE user_id = ?", CANDIDATE_USER_ID);
        jdbcTemplate.update(
                "DELETE FROM learning_path_steps WHERE path_id IN (SELECT id FROM learning_paths WHERE user_id = ?)",
                CANDIDATE_THREE_USER_ID);
        jdbcTemplate.update(
                "DELETE FROM learning_paths WHERE user_id = ?", CANDIDATE_THREE_USER_ID);
        jdbcTemplate.update(
                "DELETE FROM candidate_targets WHERE user_id = ?", CANDIDATE_THREE_USER_ID);
        candidatePublicService.recomputeCandidateSkills(CANDIDATE_USER_ID);
    }

    private RequestPostProcessor asUser(long userId) {
        User user = userRepository.findById(userId).orElseThrow();
        String token = jwtService.generateToken(user);
        return request -> {
            request.addHeader("Authorization", "Bearer " + token);
            return request;
        };
    }

    private RequestPostProcessor asCandidate() {
        return asUser(CANDIDATE_USER_ID);
    }

    private BigDecimal verifiedScore(String skillCode) {
        var scores =
                jdbcTemplate.queryForList(
                        "SELECT s.verified_score FROM skill_scores s"
                                + " JOIN skills k ON k.id = s.skill_id"
                                + " WHERE s.user_id = ? AND k.code = ?",
                        BigDecimal.class,
                        CANDIDATE_USER_ID,
                        skillCode);
        return scores.isEmpty() ? null : scores.get(0);
    }

    private int readiness() throws Exception {
        byte[] body =
                mockMvc.perform(get("/api/v1/me/gap-analysis").with(asCandidate()))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsByteArray();
        return new com.fasterxml.jackson.databind.ObjectMapper()
                .readTree(body)
                .path("readiness")
                .asInt();
    }

    @Test
    @DisplayName("Suggestions map missing DOCKER to the seeded LMS course and satisfy DT-01 gaps")
    void suggestionsComeFromMappingsOfMissingSkills() throws Exception {
        when(externalApiClient.getCourses(null))
                .thenReturn(
                        "[{\"courseId\":\"LMS-C-DOCKER-01\",\"name\":\"Docker căn bản\","
                                + "\"skills\":[\"DOCKER\",\"LINUX\"]}]");
        mockMvc.perform(get("/api/v1/me/course-suggestions").with(asCandidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.skills[0].skillCode").value("DOCKER"))
                .andExpect(jsonPath("$.skills[0].currentLevel").value("BASIC"))
                .andExpect(jsonPath("$.skills[0].courses[0].lmsCourseId").value(DOCKER_COURSE))
                .andExpect(jsonPath("$.skills[0].courses[0].courseName").value("Docker căn bản"))
                .andExpect(jsonPath("$.skills[0].courses[0].enrollmentStatus").doesNotExist());
    }

    @Test
    @DisplayName("Suggestions fall back to skill_course_mappings when LMS catalog is unavailable")
    void suggestionsFallbackWhenLmsCatalogUnavailable() throws Exception {
        when(externalApiClient.getCourses(null))
                .thenThrow(new ExternalUnavailableException("down"));
        mockMvc.perform(get("/api/v1/me/course-suggestions").with(asCandidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.skills[0].skillCode").value("DOCKER"))
                .andExpect(jsonPath("$.skills[0].courses[0].lmsCourseId").value(DOCKER_COURSE));
    }

    @Test
    @DisplayName("Enrollment rejects invalid (lmsCourseId, skillId) pairs and >100-char course ids")
    void enrollmentRejectsInvalidPairsAndOversizedCourseId() throws Exception {
        mockMvc.perform(
                        post("/api/v1/me/enrollments")
                                .with(asCandidate())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"lmsCourseId\":\"LMS-C-JAVA-02\",\"skillId\":9}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        String longCourseId = "C".repeat(101);
        mockMvc.perform(
                        post("/api/v1/me/enrollments")
                                .with(asCandidate())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"lmsCourseId\":\"" + longCourseId + "\",\"skillId\":9}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    @DisplayName("Enrolling twice answers 409 ALREADY_ENROLLED and keeps a single row")
    void duplicateEnrollmentAnswers409() throws Exception {
        when(externalApiClient.enrollCourse(anyString(), eq(DOCKER_COURSE))).thenReturn("{}");

        mockMvc.perform(
                        post("/api/v1/me/enrollments")
                                .with(asCandidate())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"lmsCourseId\":\"LMS-C-DOCKER-01\",\"skillId\":9}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("ENROLLED"));

        mockMvc.perform(
                        post("/api/v1/me/enrollments")
                                .with(asCandidate())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"lmsCourseId\":\"LMS-C-DOCKER-01\",\"skillId\":9}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ALREADY_ENROLLED"));

        assertEquals(
                1,
                enrollmentRepository
                        .findByUserIdOrderByEnrolledAtDescIdDesc(CANDIDATE_USER_ID)
                        .size());
    }

    @Test
    @DisplayName("An LMS outage answers 503 and persists no enrollment")
    void lmsOutagePersistsNothing() throws Exception {
        when(externalApiClient.enrollCourse(anyString(), eq(DOCKER_COURSE)))
                .thenThrow(new ExternalUnavailableException("down"));

        mockMvc.perform(
                        post("/api/v1/me/enrollments")
                                .with(asCandidate())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"lmsCourseId\":\"LMS-C-DOCKER-01\",\"skillId\":9}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("EXTERNAL_UNAVAILABLE"));

        assertEquals(
                0,
                enrollmentRepository
                        .findByUserIdOrderByEnrolledAtDescIdDesc(CANDIDATE_USER_ID)
                        .size());
    }

    @Test
    @DisplayName("Completing the mock course raises the verified score and shrinks the gap")
    void completionRaisesScoreAndShrinksGap() throws Exception {
        when(externalApiClient.enrollCourse(anyString(), eq(DOCKER_COURSE))).thenReturn("{}");
        mockMvc.perform(
                        post("/api/v1/me/enrollments")
                                .with(asCandidate())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"lmsCourseId\":\"LMS-C-DOCKER-01\",\"skillId\":9}"))
                .andExpect(status().isCreated());

        assertNull(verifiedScore("DOCKER"), "DOCKER has no verified evidence before completion");
        int readinessBefore = readiness();

        when(externalApiClient.getEnrollments(anyString()))
                .thenReturn(
                        "[{\"lmsUserId\":\"lms-sv-001\",\"courseId\":\"LMS-C-DOCKER-01\","
                                + "\"progress\":100,\"score\":9.2,\"status\":\"COMPLETED\"}]");

        mockMvc.perform(post("/api/v1/me/enrollments/refresh").with(asCandidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completed").value(1))
                .andExpect(jsonPath("$.skillDeltas[0].skillCode").value("DOCKER"))
                .andExpect(jsonPath("$.skillDeltas[0].after").value(92.0));

        BigDecimal docker = verifiedScore("DOCKER");
        assertNotNull(docker);
        assertEquals(0, new BigDecimal("92.00").compareTo(docker));
        int readinessAfter = readiness();
        assertTrue(
                readinessAfter > readinessBefore,
                "readiness must rise after a missing skill is satisfied: "
                        + readinessBefore
                        + " -> "
                        + readinessAfter);

        when(externalApiClient.getCourses(null))
                .thenReturn(
                        "[{\"courseId\":\"LMS-C-DOCKER-01\",\"name\":\"Docker căn bản\","
                                + "\"skills\":[\"DOCKER\",\"LINUX\"]}]");
        mockMvc.perform(get("/api/v1/me/course-suggestions").with(asCandidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.skills[?(@.skillCode == 'DOCKER')]").isEmpty());

        mockMvc.perform(get("/api/v1/me/enrollments").with(asCandidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("COMPLETED"))
                .andExpect(jsonPath("$[0].progress").value(100))
                .andExpect(jsonPath("$[0].score").value(92.0));
    }

    @Test
    @DisplayName("Refresh without enrollments returns an empty result without calling the LMS")
    void refreshWithoutEnrollments() throws Exception {
        mockMvc.perform(post("/api/v1/me/enrollments/refresh").with(asCandidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.checked").value(0))
                .andExpect(jsonPath("$.updated").value(0))
                .andExpect(jsonPath("$.enrollments").isEmpty());
    }

    @Test
    @DisplayName("No-op refresh preserves Enrollment @Version and updated_at")
    void noopRefreshPreservesVersionAndUpdatedAt() throws Exception {
        when(externalApiClient.enrollCourse(anyString(), eq(DOCKER_COURSE))).thenReturn("{}");
        mockMvc.perform(
                        post("/api/v1/me/enrollments")
                                .with(asCandidate())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"lmsCourseId\":\"LMS-C-DOCKER-01\",\"skillId\":9}"))
                .andExpect(status().isCreated());

        when(externalApiClient.getEnrollments(anyString()))
                .thenReturn(
                        "[{\"lmsUserId\":\"lms-sv-001\",\"courseId\":\"LMS-C-DOCKER-01\","
                                + "\"progress\":40,\"score\":null,\"status\":\"IN_PROGRESS\"}]");

        mockMvc.perform(post("/api/v1/me/enrollments/refresh").with(asCandidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.updated").value(1));

        Long versionBefore =
                jdbcTemplate.queryForObject(
                        "SELECT version FROM enrollments WHERE user_id = ? AND lms_course_id = ?",
                        Long.class,
                        CANDIDATE_USER_ID,
                        DOCKER_COURSE);
        OffsetDateTime updatedAtBefore =
                jdbcTemplate.queryForObject(
                        "SELECT updated_at FROM enrollments WHERE user_id = ? AND lms_course_id = ?",
                        OffsetDateTime.class,
                        CANDIDATE_USER_ID,
                        DOCKER_COURSE);

        mockMvc.perform(post("/api/v1/me/enrollments/refresh").with(asCandidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.checked").value(1))
                .andExpect(jsonPath("$.updated").value(0));

        Long versionAfter =
                jdbcTemplate.queryForObject(
                        "SELECT version FROM enrollments WHERE user_id = ? AND lms_course_id = ?",
                        Long.class,
                        CANDIDATE_USER_ID,
                        DOCKER_COURSE);
        OffsetDateTime updatedAtAfter =
                jdbcTemplate.queryForObject(
                        "SELECT updated_at FROM enrollments WHERE user_id = ? AND lms_course_id = ?",
                        OffsetDateTime.class,
                        CANDIDATE_USER_ID,
                        DOCKER_COURSE);

        assertEquals(versionBefore, versionAfter, "no-op refresh must not increment @Version");
        assertEquals(updatedAtBefore, updatedAtAfter, "no-op refresh must not change updated_at");
    }

    @Test
    @DisplayName(
            "Completion evidence failure rolls back Enrollment status so COMPLETED is never orphaned")
    void completionFailureRollsBackEnrollmentUpdate() throws Exception {
        when(externalApiClient.enrollCourse(anyString(), eq(DOCKER_COURSE))).thenReturn("{}");
        mockMvc.perform(
                        post("/api/v1/me/enrollments")
                                .with(asCandidate())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"lmsCourseId\":\"LMS-C-DOCKER-01\",\"skillId\":9}"))
                .andExpect(status().isCreated());

        when(externalApiClient.getEnrollments(anyString()))
                .thenReturn(
                        "[{\"lmsUserId\":\"lms-sv-001\",\"courseId\":\"LMS-C-DOCKER-01\","
                                + "\"progress\":100,\"score\":9.2,\"status\":\"COMPLETED\"}]");
        doThrow(new IllegalStateException("simulated evidence write failure"))
                .when(candidatePublicService)
                .recordLmsCourseCompletion(anyLong(), eq(DOCKER_COURSE), any(), any(), any());

        mockMvc.perform(post("/api/v1/me/enrollments/refresh").with(asCandidate()))
                .andExpect(status().isInternalServerError());

        var row =
                jdbcTemplate.queryForMap(
                        "SELECT status, progress, score FROM enrollments WHERE user_id = ? AND lms_course_id = ?",
                        CANDIDATE_USER_ID,
                        DOCKER_COURSE);
        assertEquals("ENROLLED", row.get("status"), "Enrollment must roll back to ENROLLED");
        assertEquals(0, ((Number) row.get("progress")).intValue());
        assertNull(row.get("score"));
    }

    @Test
    @DisplayName(
            "Concurrent refresh requests serialize under per-user advisory lock without 409 optimistic lock failure")
    void concurrentRefreshRequestsSerializeCleanly() throws Exception {
        when(externalApiClient.enrollCourse(anyString(), eq(DOCKER_COURSE))).thenReturn("{}");
        mockMvc.perform(
                        post("/api/v1/me/enrollments")
                                .with(asCandidate())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"lmsCourseId\":\"LMS-C-DOCKER-01\",\"skillId\":9}"))
                .andExpect(status().isCreated());

        when(externalApiClient.getEnrollments(anyString()))
                .thenReturn(
                        "[{\"lmsUserId\":\"lms-sv-001\",\"courseId\":\"LMS-C-DOCKER-01\","
                                + "\"progress\":100,\"score\":9.2,\"status\":\"COMPLETED\"}]");

        CountDownLatch startGate = new CountDownLatch(1);
        List<Future<Integer>> statuses = new ArrayList<>();
        try (var executor = Executors.newFixedThreadPool(2)) {
            for (int i = 0; i < 2; i++) {
                statuses.add(
                        executor.submit(
                                () -> {
                                    startGate.await();
                                    return mockMvc.perform(
                                                    post("/api/v1/me/enrollments/refresh")
                                                            .with(asCandidate()))
                                            .andReturn()
                                            .getResponse()
                                            .getStatus();
                                }));
            }
            startGate.countDown();
            for (Future<Integer> future : statuses) {
                assertEquals(
                        200, future.get(), "Concurrent refresh must serialize cleanly without 409");
            }
        }

        BigDecimal docker = verifiedScore("DOCKER");
        assertNotNull(docker);
        assertEquals(0, new BigDecimal("92.00").compareTo(docker));
    }

    @Test
    @DisplayName(
            "DT-03 generated path orders mapped courses, returns radarSkills & history, and archives previous ACTIVE path")
    void generatedPathReflectsGapAndEnrollments() throws Exception {
        when(externalApiClient.getCourses(null))
                .thenReturn(
                        "[{\"courseId\":\"LMS-C-DOCKER-01\",\"skills\":[\"DOCKER\",\"LINUX\"]}]");

        mockMvc.perform(post("/api/v1/me/learning-path").with(asCandidate()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").exists())
                .andExpect(jsonPath("$.targetType").value("POSITION"))
                .andExpect(jsonPath("$.targetId").value(1))
                .andExpect(jsonPath("$.targetCode").value("JAVA_BACKEND_FRESHER"))
                .andExpect(jsonPath("$.targetName").value("Java Backend Fresher"))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.readinessAtStart").value(71))
                .andExpect(jsonPath("$.currentReadiness").value(71))
                .andExpect(jsonPath("$.completionPercent").value(0))
                .andExpect(jsonPath("$.steps[0].skillCode").value("DOCKER"))
                .andExpect(jsonPath("$.steps[0].lmsCourseId").value(DOCKER_COURSE))
                .andExpect(jsonPath("$.steps[0].status").value("PENDING"))
                .andExpect(jsonPath("$.radarSkills.length()").value(7))
                .andExpect(jsonPath("$.history.length()").value(2))
                .andExpect(jsonPath("$.history[0].status").value("ARCHIVED"));

        Integer active =
                jdbcTemplate.queryForObject(
                        "SELECT COUNT(*) FROM learning_paths WHERE user_id = ? AND status = 'ACTIVE'",
                        Integer.class,
                        CANDIDATE_USER_ID);
        assertEquals(1, active);

        mockMvc.perform(get("/api/v1/me/learning-path").with(asCandidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.steps[0].skillCode").value("DOCKER"))
                .andExpect(jsonPath("$.radarSkills.length()").value(7))
                .andExpect(jsonPath("$.history.length()").value(2));
    }

    @Test
    @DisplayName(
            "DT-03 enrollment & completion syncs step status PENDING -> DOING -> DONE with done_at and raises readiness")
    void pathStepsTransitionThroughEnrollmentAndCompletion() throws Exception {
        when(externalApiClient.enrollCourse(anyString(), eq(DOCKER_COURSE))).thenReturn("{}");
        mockMvc.perform(
                        post("/api/v1/me/enrollments")
                                .with(asCandidate())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"lmsCourseId\":\"LMS-C-DOCKER-01\",\"skillId\":9}"))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/v1/me/learning-path").with(asCandidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.steps[0].status").value("DOING"))
                .andExpect(jsonPath("$.completionPercent").value(0));

        when(externalApiClient.getEnrollments(anyString()))
                .thenReturn(
                        "[{\"courseId\":\"LMS-C-DOCKER-01\",\"progress\":100,\"score\":9.2,\"status\":\"COMPLETED\"}]");
        mockMvc.perform(post("/api/v1/me/enrollments/refresh").with(asCandidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completed").value(1));

        mockMvc.perform(get("/api/v1/me/learning-path").with(asCandidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.steps[0].status").value("DONE"))
                .andExpect(jsonPath("$.steps[0].doneAt").isNotEmpty())
                .andExpect(jsonPath("$.steps[0].gapAtStart").value(0))
                .andExpect(jsonPath("$.completionPercent").value(100))
                .andExpect(jsonPath("$.readinessAtStart").value(71))
                .andExpect(jsonPath("$.currentReadiness").value(86));

        // Seeded candidate2 also reads DONE from V60 without needing candidate_targets.
        mockMvc.perform(get("/api/v1/me/learning-path").with(asUser(CANDIDATE_TWO_USER_ID)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetType").value("POSITION"))
                .andExpect(jsonPath("$.targetId").value(1))
                .andExpect(jsonPath("$.readinessAtStart").value(14))
                .andExpect(jsonPath("$.completionPercent").value(100))
                .andExpect(jsonPath("$.steps[0].status").value("DONE"))
                .andExpect(jsonPath("$.radarSkills.length()").value(7));
    }

    @Test
    @DisplayName(
            "DT-03 GET /me/learning-path returns 200 with radarSkills and history even when candidate_targets is absent")
    void getLearningPathSucceedsWithoutSavedCandidateTarget() throws Exception {
        jdbcTemplate.update("DELETE FROM candidate_targets WHERE user_id = ?", CANDIDATE_USER_ID);

        mockMvc.perform(get("/api/v1/me/learning-path").with(asCandidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetType").value("POSITION"))
                .andExpect(jsonPath("$.targetId").value(1))
                .andExpect(jsonPath("$.targetCode").value("JAVA_BACKEND_FRESHER"))
                .andExpect(jsonPath("$.targetName").value("Java Backend Fresher"))
                .andExpect(jsonPath("$.currentReadiness").value(71))
                .andExpect(jsonPath("$.radarSkills.length()").value(7))
                .andExpect(jsonPath("$.history.length()").value(1))
                .andExpect(jsonPath("$.history[0].targetCode").value("FRONTEND_REACTJS_FRESHER"));
    }

    @Test
    @DisplayName(
            "DT-03 switching target via PUT /me/target auto-archives previous ACTIVE path and creates new ACTIVE path")
    void changingTargetArchivesPreviousPathAndGeneratesNew() throws Exception {
        mockMvc.perform(
                        put("/api/v1/me/target")
                                .with(asCandidate())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"positionId\":2}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("FRONTEND_REACTJS_FRESHER"));

        mockMvc.perform(get("/api/v1/me/learning-path").with(asCandidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetId").value(2))
                .andExpect(jsonPath("$.targetCode").value("FRONTEND_REACTJS_FRESHER"))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.radarSkills.length()").value(5))
                .andExpect(jsonPath("$.history.length()").value(2))
                .andExpect(jsonPath("$.history[0].targetId").value(1))
                .andExpect(jsonPath("$.history[0].status").value("ARCHIVED"));
    }

    @Test
    @DisplayName("DT-03 without active path GET returns 404, and POST without target returns 404")
    void learningPathWithoutGenerationOrTargetAnswers404() throws Exception {
        mockMvc.perform(get("/api/v1/me/learning-path").with(asUser(CANDIDATE_THREE_USER_ID)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        mockMvc.perform(post("/api/v1/me/learning-path").with(asUser(CANDIDATE_THREE_USER_ID)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    @DisplayName("DT-03 concurrent POST /me/learning-path serializes cleanly keeping 1 ACTIVE path")
    void concurrentGenerateLearningPathSerializesCleanly() throws Exception {
        when(externalApiClient.getCourses(null))
                .thenReturn(
                        "[{\"courseId\":\"LMS-C-DOCKER-01\",\"skills\":[\"DOCKER\",\"LINUX\"]}]");

        CountDownLatch startGate = new CountDownLatch(1);
        List<Future<Integer>> statuses = new ArrayList<>();
        try (var executor = Executors.newFixedThreadPool(2)) {
            for (int i = 0; i < 2; i++) {
                statuses.add(
                        executor.submit(
                                () -> {
                                    startGate.await();
                                    return mockMvc.perform(
                                                    post("/api/v1/me/learning-path")
                                                            .with(asCandidate()))
                                            .andReturn()
                                            .getResponse()
                                            .getStatus();
                                }));
            }
            startGate.countDown();
            for (Future<Integer> future : statuses) {
                assertEquals(
                        201,
                        future.get(),
                        "Concurrent POST /me/learning-path must serialize cleanly without 409");
            }
        }

        Integer active =
                jdbcTemplate.queryForObject(
                        "SELECT COUNT(*) FROM learning_paths WHERE user_id = ? AND status = 'ACTIVE'",
                        Integer.class,
                        CANDIDATE_USER_ID);
        assertEquals(1, active);
    }

    @Test
    @DisplayName("DT-03 100% readiness target generates empty steps with 100% completion and radar")
    void hundredPercentReadinessPathReturnsEmptyStepsAndFullCompletion() throws Exception {
        // Satisfy all 7 skills of JAVA_BACKEND_FRESHER for candidate3
        for (Object[] skillScore :
                new Object[][] {
                    {"JAVA", 85},
                    {"SPRING_BOOT", 80},
                    {"SQL", 75},
                    {"REST_API", 75},
                    {"DOCKER", 70},
                    {"GIT", 65},
                    {"CLEAN_CODE", 70}
                }) {
            jdbcTemplate.update(
                    "INSERT INTO skill_scores (user_id, skill_id, verified_score, level, updated_at)"
                            + " SELECT ?, id, ?, 'ADVANCED', NOW() FROM skills WHERE code = ?"
                            + " ON CONFLICT (user_id, skill_id) DO UPDATE SET verified_score = EXCLUDED.verified_score",
                    CANDIDATE_THREE_USER_ID,
                    skillScore[1],
                    skillScore[0]);
        }
        try {
            jdbcTemplate.update(
                    "INSERT INTO candidate_targets (user_id, position_id, chosen_at) VALUES (?, 1, NOW())"
                            + " ON CONFLICT (user_id) DO UPDATE SET position_id = 1, job_id = NULL",
                    CANDIDATE_THREE_USER_ID);

            mockMvc.perform(post("/api/v1/me/learning-path").with(asUser(CANDIDATE_THREE_USER_ID)))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.readinessAtStart").value(100))
                    .andExpect(jsonPath("$.currentReadiness").value(100))
                    .andExpect(jsonPath("$.completionPercent").value(100))
                    .andExpect(jsonPath("$.steps").isEmpty())
                    .andExpect(jsonPath("$.radarSkills.length()").value(7));
        } finally {
            jdbcTemplate.update(
                    "DELETE FROM skill_scores WHERE user_id = ?", CANDIDATE_THREE_USER_ID);
        }
    }
}
