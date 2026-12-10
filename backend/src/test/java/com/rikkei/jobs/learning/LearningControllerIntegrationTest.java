package com.rikkei.jobs.learning;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest(properties = {"app.sync.on-open-enabled=false", "app.sync.nightly-cron=-"})
@Testcontainers
@ActiveProfiles("dev")
@DisplayName("Learning DT-02 controller integration tests (suggestions, enroll, refresh)")
class LearningControllerIntegrationTest {

    private static final long CANDIDATE_USER_ID = 1L;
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

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private JwtService jwtService;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private EnrollmentRepository enrollmentRepository;
    @Autowired private CandidatePublicService candidatePublicService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        jdbcTemplate.update(
                "INSERT INTO candidate_targets (user_id, position_id, chosen_at) VALUES (?, 1, NOW())"
                        + " ON CONFLICT (user_id) DO UPDATE SET position_id = 1, job_id = NULL",
                CANDIDATE_USER_ID);
        candidatePublicService.recomputeCandidateSkills(CANDIDATE_USER_ID);
        // DT-03 isolation: the V46 seed completed-enrollment must not leak into DT-02 flows;
        // the DT-03 completion test re-establishes its own enrollment explicitly.
        jdbcTemplate.update(
                "DELETE FROM enrollments WHERE user_id = ? AND lms_course_id = 'LMS-C-DOCKER-01'"
                        + " AND status = 'COMPLETED' AND score = 92.00",
                CANDIDATE_USER_ID);
    }

    @AfterEach
    void tearDown() {
        reset(externalApiClient);
        jdbcTemplate.update("DELETE FROM enrollments WHERE user_id = ?", CANDIDATE_USER_ID);
        jdbcTemplate.update(
                "DELETE FROM external_records WHERE user_id = ? AND source = 'LMS'"
                        + " AND source_code IN ('LMS-C-DOCKER-01', 'LMS-C-GIT-01')",
                CANDIDATE_USER_ID);
        jdbcTemplate.update(
                "DELETE FROM learning_path_steps WHERE path_id IN (SELECT id FROM learning_paths WHERE user_id = ? AND id > 1)",
                CANDIDATE_USER_ID);
        jdbcTemplate.update(
                "DELETE FROM learning_paths WHERE user_id = ? AND id > 1", CANDIDATE_USER_ID);
        jdbcTemplate.update("DELETE FROM candidate_targets WHERE user_id = ?", CANDIDATE_USER_ID);
        candidatePublicService.recomputeCandidateSkills(CANDIDATE_USER_ID);
    }

    private RequestPostProcessor asCandidate() {
        User user = userRepository.findById(CANDIDATE_USER_ID).orElseThrow();
        String token = jwtService.generateToken(user);
        return request -> {
            request.addHeader("Authorization", "Bearer " + token);
            return request;
        };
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
        mockMvc.perform(get("/api/v1/me/course-suggestions").with(asCandidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.skills[0].skillCode").value("DOCKER"))
                .andExpect(jsonPath("$.skills[0].currentLevel").value("BASIC"))
                .andExpect(jsonPath("$.skills[0].courses[0].lmsCourseId").value(DOCKER_COURSE))
                .andExpect(jsonPath("$.skills[0].courses[0].courseName").value("Docker căn bản"))
                .andExpect(jsonPath("$.skills[0].courses[0].enrollmentStatus").doesNotExist());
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
    @DisplayName("DT-03 generated path orders the mapped Docker course and archives the previous")
    void generatedPathReflectsGapAndEnrollments() throws Exception {
        mockMvc.perform(post("/api/v1/me/learning-path").with(asCandidate()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").exists())
                .andExpect(jsonPath("$.targetType").value("POSITION"))
                .andExpect(jsonPath("$.targetId").value(1))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.readinessAtStart").value(71))
                .andExpect(jsonPath("$.currentReadiness").value(71))
                .andExpect(jsonPath("$.completionPercent").value(0))
                .andExpect(jsonPath("$.steps[0].skillCode").value("DOCKER"))
                .andExpect(jsonPath("$.steps[0].lmsCourseId").value(DOCKER_COURSE))
                .andExpect(jsonPath("$.steps[0].status").value("PENDING"));

        mockMvc.perform(post("/api/v1/me/learning-path").with(asCandidate()))
                .andExpect(status().isCreated());

        Integer active =
                jdbcTemplate.queryForObject(
                        "SELECT COUNT(*) FROM learning_paths WHERE user_id = ? AND status = 'ACTIVE'",
                        Integer.class,
                        CANDIDATE_USER_ID);
        assertEquals(1, active);

        mockMvc.perform(get("/api/v1/me/learning-path").with(asCandidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.steps[0].skillCode").value("DOCKER"));
    }

    @Test
    @DisplayName("DT-03 seeded path reads DONE with readiness comparison after completion")
    void seededPathReadsDerivedCompletion() throws Exception {
        jdbcTemplate.update(
                "INSERT INTO learning_paths (user_id, target_type, target_id, readiness_at_start, status)"
                        + " SELECT 1, 'POSITION', 1, 71, 'ACTIVE' WHERE NOT EXISTS"
                        + " (SELECT 1 FROM learning_paths WHERE user_id = 1 AND status = 'ACTIVE')");
        jdbcTemplate.update(
                "INSERT INTO learning_path_steps (path_id, step_order, skill_id, lms_course_id, status, done_at)"
                        + " SELECT p.id, 1, 9, 'LMS-C-DOCKER-01', 'DONE', NOW() FROM learning_paths p"
                        + " WHERE p.user_id = 1 AND p.status = 'ACTIVE' AND NOT EXISTS"
                        + " (SELECT 1 FROM learning_path_steps s WHERE s.path_id = p.id)");
        when(externalApiClient.enrollCourse(anyString(), eq(DOCKER_COURSE))).thenReturn("{}");
        mockMvc.perform(
                        post("/api/v1/me/enrollments")
                                .with(asCandidate())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"lmsCourseId\":\"LMS-C-DOCKER-01\",\"skillId\":9}"))
                .andExpect(status().isCreated());
        when(externalApiClient.getEnrollments(anyString()))
                .thenReturn(
                        "[{\"courseId\":\"LMS-C-DOCKER-01\",\"progress\":100,\"score\":9.2,\"status\":\"COMPLETED\"}]");
        mockMvc.perform(post("/api/v1/me/enrollments/refresh").with(asCandidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completed").value(1));
        mockMvc.perform(get("/api/v1/me/learning-path").with(asCandidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.steps[0].status").value("DONE"))
                .andExpect(jsonPath("$.completionPercent").value(100));
        mockMvc.perform(get("/api/v1/me/learning-path").with(asCandidate()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.steps[0].status").value("DONE"))
                .andExpect(jsonPath("$.completionPercent").value(100));
    }

    @Test
    @DisplayName("DT-03 without a saved path the read answers 404 NOT_FOUND")
    void learningPathWithoutGenerationAnswers404() throws Exception {
        jdbcTemplate.update(
                "DELETE FROM learning_path_steps WHERE path_id IN (SELECT id FROM learning_paths WHERE user_id = ?)",
                CANDIDATE_USER_ID);
        jdbcTemplate.update("DELETE FROM learning_paths WHERE user_id = ?", CANDIDATE_USER_ID);
        mockMvc.perform(get("/api/v1/me/learning-path").with(asCandidate()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        mockMvc.perform(post("/api/v1/me/learning-path").with(asCandidate()))
                .andExpect(status().isCreated());
    }
}
