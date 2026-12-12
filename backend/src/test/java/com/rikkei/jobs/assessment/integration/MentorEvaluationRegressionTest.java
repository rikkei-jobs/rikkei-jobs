package com.rikkei.jobs.assessment.integration;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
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
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest
@Testcontainers
@ActiveProfiles("dev")
@DisplayName("Mentor Evaluation SELF_ASSESSMENT Isolation & BatchId Regression Tests (B8)")
class MentorEvaluationRegressionTest {

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("jwt.secret", () -> "mentor-regression-test-secret-min-32-chars-long!");
    }

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private JwtService jwtService;
    @Autowired private JdbcTemplate jdbcTemplate;

    private MockMvc mockMvc;
    private User mentor1;
    private User candidate1;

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
        candidate1 = userRepository.findByEmail("candidate1@rikkeijobs.test").orElseThrow();
    }

    @Test
    @DisplayName(
            "GET /api/v1/evaluation-templates excludes SELF_ASSESSMENT and rejects context=SELF_ASSESSMENT")
    void evaluationTemplatesExcludeAndRejectSelfAssessment() throws Exception {
        mockMvc.perform(get("/api/v1/evaluation-templates").with(asUser(mentor1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[?(@.context == 'SELF_ASSESSMENT')]", hasSize(0)));

        mockMvc.perform(
                        get("/api/v1/evaluation-templates")
                                .param("context", "SELF_ASSESSMENT")
                                .with(asUser(mentor1)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    @DisplayName(
            "Mentor task & candidate-summary endpoints reject SELF_ASSESSMENT with 400 VALIDATION_ERROR")
    void mentorTaskAndSummaryRejectSelfAssessment() throws Exception {
        mockMvc.perform(
                        get("/api/v1/mentor/evaluation-tasks")
                                .param("context", "SELF_ASSESSMENT")
                                .with(asUser(mentor1)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(
                        get("/api/v1/mentor/evaluation-tasks/candidate-summary")
                                .param("context", "SELF_ASSESSMENT")
                                .param("userId", candidate1.getId().toString())
                                .param("interviewRoundId", "1")
                                .with(asUser(mentor1)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    @DisplayName("Mentor INTERNSHIP tasks normalize whitespace in batchId")
    void mentorInternshipTasksNormalizeBatchId() throws Exception {
        mockMvc.perform(
                        get("/api/v1/mentor/evaluation-tasks")
                                .param("context", "INTERNSHIP")
                                .param("batchId", "  1  ")
                                .with(asUser(mentor1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.batchId").value("1"));
    }

    @Test
    @DisplayName(
            "POST /api/v1/evaluations rejects context=SELF_ASSESSMENT with 400 VALIDATION_ERROR")
    void createEvaluationRejectsSelfAssessmentContext() throws Exception {
        Long selfTemplateId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM evaluation_templates WHERE context = 'SELF_ASSESSMENT' LIMIT 1",
                        Long.class);
        String body =
                """
                {
                  "templateId": %d,
                  "userId": %d,
                  "context": "SELF_ASSESSMENT",
                  "scores": []
                }
                """
                        .formatted(selfTemplateId, candidate1.getId());

        mockMvc.perform(
                        post("/api/v1/evaluations")
                                .with(asUser(mentor1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }
}
