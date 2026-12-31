package com.rikkei.jobs.ai;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.ai.service.AiConfigService;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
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
 * AI-04 End-to-End Integration Tests against PostgreSQL + AI_PROVIDER=mock: CAREER conversation,
 * Markdown output, off-topic refusal, shared AI-05 quota (31st message -> 429 with reset time),
 * AI-03 INTERVIEW delegation, ownership isolation (404), SSE streaming, and RBAC.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@ActiveProfiles("dev")
class AiChatIntegrationTest {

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
    @Autowired private AiConfigService configService;
    @Autowired private ObjectMapper objectMapper;

    @LocalServerPort private int port;

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        jdbc.update("UPDATE companies SET status = 'ACTIVE' WHERE id IN (1, 2)");
        jdbc.update("DELETE FROM chat_messages");
        jdbc.update("DELETE FROM chat_conversations");
        jdbc.update("DELETE FROM practice_questions");
        jdbc.update("DELETE FROM interview_practices");
        jdbc.update("DELETE FROM ai_usage");
        jdbc.update("DELETE FROM ai_logs");
        jdbc.update(
                """
                INSERT INTO ai_config (id, provider, model, temperature, max_tokens, daily_limit_per_user, enabled)
                VALUES (1, 'MOCK', 'mock', 0.30, 1024, 30, TRUE)
                ON CONFLICT (id) DO UPDATE SET
                    provider = 'MOCK', model = 'mock', daily_limit_per_user = 30, enabled = TRUE
                """);
        configService.evictCache();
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
    @DisplayName(
            "CAREER chat persists Markdown, refuses off-topic, enforces 31st-message 429, and isolates ownership (404)")
    void careerChatQuotaOwnershipAndOffTopicRefusal() throws Exception {
        String createBody =
                mvc.perform(
                                post("/api/v1/me/conversations")
                                        .with(bearer("candidate1"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"mode\":\"CAREER\"}"))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.mode").value("CAREER"))
                        .andExpect(jsonPath("$.quota.dailyLimit").value(30))
                        .andExpect(jsonPath("$.quota.remainingToday").value(30))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        long conversationId = objectMapper.readTree(createBody).get("id").asLong();

        // Career question returns rich Markdown & decrements remaining quota
        mvc.perform(
                        post("/api/v1/me/conversations/" + conversationId + "/messages")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"content\":\"Mình nên học gì để làm Java Backend Developer?\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assistantMessage.role").value("ASSISTANT"))
                .andExpect(
                        jsonPath("$.assistantMessage.content")
                                .value(containsString("Java Backend")))
                .andExpect(jsonPath("$.quota.usedToday").value(1))
                .andExpect(jsonPath("$.quota.remainingToday").value(29));

        // Reloading conversation messages persists history and keeps email/phone out of ai_logs
        mvc.perform(
                        get("/api/v1/me/conversations/" + conversationId + "/messages")
                                .with(bearer("candidate1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.messages.length()").value(2));

        String loggedPrompt =
                jdbc.queryForObject(
                        "SELECT prompt_masked FROM ai_logs ORDER BY id DESC LIMIT 1", String.class);
        assertFalse(loggedPrompt.contains("candidate1@rikkeijobs.test"));

        // Off-topic question receives polite refusal
        mvc.perform(
                        post("/api/v1/me/conversations/" + conversationId + "/messages")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"content\":\"Chỉ mình công thức nấu phở bò hôm nay\"}"))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.assistantMessage.content")
                                .value(containsString("không thể hỗ trợ")));

        // Gibberish / nonsense input also receives the same polite refusal
        mvc.perform(
                        post("/api/v1/me/conversations/" + conversationId + "/messages")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                // cspell:disable-next-line
                                .content("{\"content\":\"kwbvkw\"}"))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.assistantMessage.content")
                                .value(
                                        containsString(
                                                "không thể hỗ trợ chủ đề ngoài phạm vi hướng nghiệp")));

        // Another candidate accessing candidate1's conversation must receive 404
        mvc.perform(
                        get("/api/v1/me/conversations/" + conversationId + "/messages")
                                .with(bearer("candidate2")))
                .andExpect(status().isNotFound());

        // Fast-forward ai_usage to 30 messages today -> 31st request returns 429 with reset time
        jdbc.update(
                """
                INSERT INTO ai_usage (user_id, date, count)
                VALUES (1, (NOW() AT TIME ZONE 'UTC')::date, 30)
                ON CONFLICT (user_id, date) DO UPDATE SET count = 30
                """);

        mvc.perform(
                        post("/api/v1/me/conversations/" + conversationId + "/messages")
                                .with(bearer("candidate1"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"content\":\"Tin nhắn thứ 31\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("RATE_LIMITED"))
                .andExpect(jsonPath("$.message").value(containsString("30/30")));
    }

    @Test
    @DisplayName(
            "INTERVIEW mode delegates to AI-03, grades answer, and SSE stream emits delta/done")
    void interviewModeDelegatesToAi03AndStreamsSse() throws Exception {
        String createRes =
                mvc.perform(
                                post("/api/v1/me/conversations")
                                        .with(bearer("candidate1"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"mode\":\"INTERVIEW\",\"jobId\":1}"))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.mode").value("INTERVIEW"))
                        .andExpect(jsonPath("$.jobId").value(1))
                        .andExpect(jsonPath("$.practiceStatus").value("IN_PROGRESS"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();

        JsonNode created = objectMapper.readTree(createRes);
        long conversationId = created.get("id").asLong();
        long practiceId = created.get("practiceId").asLong();
        assertTrue(practiceId > 0);
        assertEquals(1, created.get("quota").get("usedToday").asInt());

        // Answer Question 1 via SSE stream endpoint
        MvcResult sseResult =
                mvc.perform(
                                post("/api/v1/me/conversations/"
                                                + conversationId
                                                + "/messages/stream")
                                        .with(bearer("candidate1"))
                                        .accept(MediaType.TEXT_EVENT_STREAM)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                "{\"content\":\"Tôi sử dụng JWT, RBAC, Validation và tối ưu SQL tránh N+1.\"}"))
                        .andExpect(status().isOk())
                        .andReturn();

        // Wait briefly for CompletableFuture inside SseEmitter
        if (sseResult.getRequest().isAsyncStarted()) {
            sseResult.getAsyncResult(5000);
        }
        String sseBody = sseResult.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertTrue(sseBody.contains("event:delta"));
        assertTrue(sseBody.contains("event:done"));
        assertTrue(sseBody.contains("Câu hỏi tiếp theo (2/5"));

        // RBAC check: HR cannot access /api/v1/me/conversations
        mvc.perform(get("/api/v1/me/conversations").with(bearer("hr1")))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("SSE stream completes over a real container, including the ASYNC re-dispatch")
    void sseStreamCompletesOnARealServer() throws Exception {
        String token =
                jwt.generateToken(users.findByEmail("candidate1@rikkeijobs.test").orElseThrow());
        try (HttpClient client = HttpClient.newHttpClient()) {
            HttpResponse<String> created =
                    client.send(
                            jsonPost("/api/v1/me/conversations", token, "{\"mode\":\"CAREER\"}"),
                            HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            long conversationId = objectMapper.readTree(created.body()).get("id").asLong();

            // A denied ASYNC dispatch aborts the chunked response, which makes send() throw.
            HttpResponse<String> stream =
                    client.send(
                            jsonPost(
                                    "/api/v1/me/conversations/"
                                            + conversationId
                                            + "/messages/stream",
                                    token,
                                    "{\"content\":\"Mình nên học gì để làm Java Backend?\"}"),
                            HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));

            assertEquals(200, stream.statusCode());
            assertEquals("no", stream.headers().firstValue("X-Accel-Buffering").orElse(""));
            assertTrue(stream.body().contains("event:done"));
        }
    }

    private HttpRequest jsonPost(String path, String token, String body) {
        return HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("Authorization", "Bearer " + token)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body, StandardCharsets.UTF_8))
                .build();
    }
}
