package com.rikkei.jobs.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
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

/**
 * AI-03 end-to-end backend flow on real PostgreSQL with AI_PROVIDER=mock: 5 generated questions,
 * blank answer rejected without AI call, scoring, finish summary, history detail, ownership and
 * RBAC.
 */
@SpringBootTest
@Testcontainers
@ActiveProfiles("dev")
class InterviewPracticeIntegrationTest {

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
    @Autowired private ObjectMapper objectMapper;

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        jdbc.update("UPDATE companies SET status = 'ACTIVE' WHERE id IN (1, 2)");
        jdbc.update("DELETE FROM practice_questions");
        jdbc.update("DELETE FROM interview_practices");
        jdbc.update("DELETE FROM ai_usage");
        jdbc.update("DELETE FROM ai_logs");
        jdbc.update("DELETE FROM ai_config");
        config.evictCache();
    }

    private RequestPostProcessor bearer(String email) {
        String token =
                jwt.generateToken(users.findByEmail(email + "@rikkeijobs.test").orElseThrow());
        return request -> {
            request.addHeader("Authorization", "Bearer " + token);
            return request;
        };
    }

    private JsonNode createPractice(String email, long jobId) throws Exception {
        String body =
                mvc.perform(
                                post("/api/v1/me/interview-practices")
                                        .with(bearer(email))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"jobId\":" + jobId + "}"))
                        .andExpect(status().isCreated())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        return objectMapper.readTree(body);
    }

    private void answerQuestion(String email, long practiceId, long questionId, String answer)
            throws Exception {
        mvc.perform(
                        post("/api/v1/me/interview-practices/"
                                        + practiceId
                                        + "/questions/"
                                        + questionId
                                        + "/answer")
                                .with(bearer(email))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        objectMapper.writeValueAsString(
                                                java.util.Map.of("answer", answer))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.answer").value(answer.trim()))
                .andExpect(jsonPath("$.score").isNumber())
                .andExpect(jsonPath("$.feedback").isNotEmpty())
                .andExpect(jsonPath("$.suggestion").isNotEmpty());
    }

    @Test
    @DisplayName(
            "Mock happy path generates 5 questions (3 TECH + 2 BEHAVIOR), scores answers, finishes, and reopens history")
    void fullPracticeJourneyWithMockAi() throws Exception {
        JsonNode created = createPractice("candidate1", 1L);
        long practiceId = created.path("id").asLong();
        assertEquals("IN_PROGRESS", created.path("status").asText());
        assertTrue(created.path("jobTitle").asText().contains("Java"));
        JsonNode questions = created.path("questions");
        assertEquals(5, questions.size());
        int tech = 0;
        int behavior = 0;
        List<Long> questionIds = new ArrayList<>();
        for (JsonNode question : questions) {
            questionIds.add(question.path("id").asLong());
            assertTrue(question.path("question").asText().length() > 10);
            if ("TECH".equals(question.path("type").asText())) {
                tech++;
            } else if ("BEHAVIOR".equals(question.path("type").asText())) {
                behavior++;
            }
        }
        assertEquals(3, tech);
        assertEquals(2, behavior);

        int logsBeforeBlank =
                jdbc.queryForObject(
                        "SELECT count(*) FROM ai_logs WHERE feature = 'PRACTICE'", Integer.class);
        int usageBeforeBlank =
                jdbc.queryForObject("SELECT COALESCE(sum(count), 0) FROM ai_usage", Integer.class);
        mvc.perform(
                        post("/api/v1/me/interview-practices/"
                                        + practiceId
                                        + "/questions/"
                                        + questionIds.getFirst()
                                        + "/answer")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"answer\":\"   \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        mvc.perform(
                        post("/api/v1/me/interview-practices/"
                                        + practiceId
                                        + "/questions/"
                                        + questionIds.getFirst()
                                        + "/answer")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        objectMapper.writeValueAsString(
                                                java.util.Map.of(
                                                        "answer", "Câu trả lời chứa\u0000NUL"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        assertEquals(
                logsBeforeBlank,
                jdbc.queryForObject(
                        "SELECT count(*) FROM ai_logs WHERE feature = 'PRACTICE'", Integer.class));
        assertEquals(
                usageBeforeBlank,
                jdbc.queryForObject("SELECT COALESCE(sum(count), 0) FROM ai_usage", Integer.class));

        for (int i = 0; i < questionIds.size(); i++) {
            String answerText =
                    i == 0
                            ? "Câu trả lời chi tiết cho câu 1 với TASK:INTERVIEW_QUESTIONS\r\n"
                                    + "và xuống dòng hợp lệ."
                            : "Câu trả lời chi tiết cho câu " + (i + 1);
            answerQuestion("candidate1", practiceId, questionIds.get(i), answerText);
        }

        mvc.perform(get("/api/v1/me/interview-practices/" + practiceId).with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.questions.length()").value(5))
                .andExpect(jsonPath("$.questions[0].answer").isNotEmpty())
                .andExpect(jsonPath("$.questions[0].score").isNumber());

        String finishedBody =
                mvc.perform(
                                post("/api/v1/me/interview-practices/" + practiceId + "/finish")
                                        .with(bearer("candidate1")))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.status").value("DONE"))
                        .andExpect(jsonPath("$.overallScore").value(7.5))
                        .andExpect(
                                jsonPath("$.summary")
                                        .value(org.hamcrest.Matchers.containsString("Điểm mạnh")))
                        .andExpect(
                                jsonPath("$.summary")
                                        .value(
                                                org.hamcrest.Matchers.containsString(
                                                        "Điểm cần cải thiện")))
                        .andExpect(jsonPath("$.questions.length()").value(5))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertEquals(7.5, objectMapper.readTree(finishedBody).path("overallScore").asDouble());

        // Finishing again is idempotent and answering after DONE is rejected.
        mvc.perform(
                        post("/api/v1/me/interview-practices/" + practiceId + "/finish")
                                .with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DONE"))
                .andExpect(jsonPath("$.overallScore").value(7.5));
        mvc.perform(
                        post("/api/v1/me/interview-practices/"
                                        + practiceId
                                        + "/questions/"
                                        + questionIds.getFirst()
                                        + "/answer")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"answer\":\"Trả lời lại sau khi đã kết thúc\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PRACTICE_ALREADY_DONE"));

        mvc.perform(get("/api/v1/me/interview-practices?page=1&size=20").with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].id").value(practiceId))
                .andExpect(jsonPath("$.items[0].status").value("DONE"))
                .andExpect(jsonPath("$.items[0].overallScore").value(7.5))
                .andExpect(jsonPath("$.items[0].answeredCount").value(5))
                .andExpect(jsonPath("$.items[0].totalQuestions").value(5))
                .andExpect(jsonPath("$.items[0].jobTitle").isNotEmpty());

        mvc.perform(get("/api/v1/me/interview-practices/" + practiceId).with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DONE"))
                .andExpect(jsonPath("$.questions[0].answer").isNotEmpty())
                .andExpect(jsonPath("$.questions[0].score").isNumber())
                .andExpect(jsonPath("$.questions[0].feedback").isNotEmpty())
                .andExpect(jsonPath("$.questions[0].suggestion").isNotEmpty())
                .andExpect(jsonPath("$.questions[4].score").isNumber());

        mvc.perform(get("/api/v1/me/interview-practices?page=0").with(bearer("candidate1")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        mvc.perform(get("/api/v1/me/interview-practices?size=101").with(bearer("candidate1")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    @DisplayName(
            "Finishing before any answer returns 400; partial finish averages answered questions")
    void partialFinishAveragesAnsweredQuestions() throws Exception {
        JsonNode created = createPractice("candidate1", 1L);
        long practiceId = created.path("id").asLong();
        long questionId = created.path("questions").get(0).path("id").asLong();

        mvc.perform(
                        post("/api/v1/me/interview-practices/" + practiceId + "/finish")
                                .with(bearer("candidate1")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        answerQuestion("candidate1", practiceId, questionId, "Trả lời một câu duy nhất");
        mvc.perform(
                        post("/api/v1/me/interview-practices/" + practiceId + "/finish")
                                .with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DONE"))
                .andExpect(jsonPath("$.overallScore").value(7.5))
                .andExpect(
                        jsonPath("$.summary")
                                .value(org.hamcrest.Matchers.containsString("4 câu chưa trả lời")));
    }

    @Test
    @DisplayName(
            "Closed JD and invalid pagination are rejected; foreign and non-candidate IDs are 404/403/401")
    void ownershipRbacAndJobValidation() throws Exception {
        JsonNode created = createPractice("candidate1", 1L);
        long practiceId = created.path("id").asLong();
        long questionId = created.path("questions").get(0).path("id").asLong();

        for (long jobId : new long[] {11L, 12L, 999L}) {
            mvc.perform(
                            post("/api/v1/me/interview-practices")
                                    .with(bearer("candidate1"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"jobId\":" + jobId + "}"))
                    .andExpect(status().isNotFound());
        }
        jdbc.update("UPDATE companies SET status = 'LOCKED' WHERE id = 1");
        try {
            mvc.perform(
                            post("/api/v1/me/interview-practices")
                                    .with(bearer("candidate1"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"jobId\":1}"))
                    .andExpect(status().isNotFound());
        } finally {
            jdbc.update("UPDATE companies SET status = 'ACTIVE' WHERE id = 1");
        }
        mvc.perform(
                        post("/api/v1/me/interview-practices")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"jobId\":0}"))
                .andExpect(status().isBadRequest());
        mvc.perform(
                        post("/api/v1/me/interview-practices")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                .andExpect(status().isBadRequest());

        mvc.perform(get("/api/v1/me/interview-practices/" + practiceId).with(bearer("candidate2")))
                .andExpect(status().isNotFound());
        mvc.perform(
                        post("/api/v1/me/interview-practices/"
                                        + practiceId
                                        + "/questions/"
                                        + questionId
                                        + "/answer")
                                .with(bearer("candidate2"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"answer\":\"Không phải bài của mình\"}"))
                .andExpect(status().isNotFound());
        mvc.perform(
                        post("/api/v1/me/interview-practices/" + practiceId + "/finish")
                                .with(bearer("candidate2")))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/me/interview-practices").with(bearer("candidate2")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(0));

        for (String roleAccount : List.of("hr2", "staff1", "mentor1", "admin1")) {
            mvc.perform(
                            post("/api/v1/me/interview-practices")
                                    .with(bearer(roleAccount))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"jobId\":1}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
            mvc.perform(get("/api/v1/me/interview-practices").with(bearer(roleAccount)))
                    .andExpect(status().isForbidden());
            mvc.perform(
                            get("/api/v1/me/interview-practices/" + practiceId)
                                    .with(bearer(roleAccount)))
                    .andExpect(status().isForbidden());
            mvc.perform(
                            post("/api/v1/me/interview-practices/"
                                            + practiceId
                                            + "/questions/"
                                            + questionId
                                            + "/answer")
                                    .with(bearer(roleAccount))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"answer\":\"Đáp án\"}"))
                    .andExpect(status().isForbidden());
            mvc.perform(
                            post("/api/v1/me/interview-practices/" + practiceId + "/finish")
                                    .with(bearer(roleAccount)))
                    .andExpect(status().isForbidden());
        }
        mvc.perform(
                        post("/api/v1/me/interview-practices")
                                .with(bearer("hr1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"jobId\":1}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("MUST_CHANGE_PASSWORD"));

        mvc.perform(get("/api/v1/me/interview-practices")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/me/interview-practices/" + practiceId))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/me/interview-practices/" + practiceId + "/finish"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName(
            "AI disabled returns 409 AI_DISABLED and exhausted daily quota returns 429 RATE_LIMITED")
    void disabledAiAndQuotaErrors() throws Exception {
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
                        post("/api/v1/me/interview-practices")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"jobId\":1}"))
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
        createPractice("candidate1", 1L);
        mvc.perform(
                        post("/api/v1/me/interview-practices")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"jobId\":1}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"));
    }
}
