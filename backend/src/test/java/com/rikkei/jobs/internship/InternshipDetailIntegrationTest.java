package com.rikkei.jobs.internship;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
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

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"app.sync.on-open-enabled=false", "app.sync.nightly-cron=-"})
@Testcontainers
@ActiveProfiles("dev")
@DisplayName("TT-03 Profile Internship Detail & Public Profile HS-04 Integration Tests")
class InternshipDetailIntegrationTest {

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
    @Autowired private JwtService jwtService;
    @Autowired private JdbcTemplate jdbcTemplate;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @AfterEach
    void restoreProfileVisibilityAndSeededInternships() {
        jdbcTemplate.update(
                "UPDATE candidate_profiles SET is_public = FALSE, visibility = 'PRIVATE'"
                        + " WHERE user_id = 1");
        jdbcTemplate.update(
                "UPDATE candidate_profiles SET is_public = FALSE, visibility = 'REJECTED'"
                        + " WHERE user_id = 3");
        jdbcTemplate.update("DELETE FROM cvs WHERE id > 3");
        jdbcTemplate.update("DELETE FROM internship_tasks WHERE internship_id > 2");
        jdbcTemplate.update("DELETE FROM internships WHERE id > 2");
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
            "GET /profiles/{userId}/internships/{id}: RBAC, 400 validation, IDOR/private 404, V72 seed & DRAFT exclusion")
    void profileInternshipDetailRbacValidationAndV72Data() throws Exception {
        mockMvc.perform(get("/api/v1/profiles/1/internships/1"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        for (String roleEmail :
                new String[] {
                    "mentor1@rikkeijobs.test", "staff1@rikkeijobs.test", "admin1@rikkeijobs.test"
                }) {
            mockMvc.perform(get("/api/v1/profiles/1/internships/1").with(asEmail(roleEmail)))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        }

        mockMvc.perform(
                        get("/api/v1/profiles/1/internships/1")
                                .with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("MUST_CHANGE_PASSWORD"));

        for (String badUrl :
                new String[] {
                    "/api/v1/profiles/0/internships/1",
                    "/api/v1/profiles/1/internships/0",
                    "/api/v1/profiles/-1/internships/1",
                    "/api/v1/profiles/abc/internships/1",
                    "/api/v1/profiles/1/internships/xyz"
                }) {
            mockMvc.perform(get(badUrl).with(asEmail("candidate1@rikkeijobs.test")))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        }

        // Cross-candidate IDOR & HR on private/missing profile -> identical 404 body
        String candidateIdor =
                mockMvc.perform(
                                get("/api/v1/profiles/3/internships/2")
                                        .with(asEmail("candidate1@rikkeijobs.test")))
                        .andExpect(status().isNotFound())
                        .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString(StandardCharsets.UTF_8);

        String hrPrivate =
                mockMvc.perform(
                                get("/api/v1/profiles/1/internships/1")
                                        .with(asEmail("hr2@rikkeijobs.test")))
                        .andExpect(status().isNotFound())
                        .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString(StandardCharsets.UTF_8);

        String missingBody =
                mockMvc.perform(
                                get("/api/v1/profiles/999999/internships/1")
                                        .with(asEmail("hr2@rikkeijobs.test")))
                        .andExpect(status().isNotFound())
                        .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString(StandardCharsets.UTF_8);
        assertEquals(missingBody, candidateIdor);
        assertEquals(missingBody, hrPrivate);

        // Candidate 1 reads own V34/V72 internship (private profile allowed for owner)
        mockMvc.perform(
                        get("/api/v1/profiles/1/internships/1")
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(1))
                .andExpect(jsonPath("$.userId").value(1))
                .andExpect(jsonPath("$.batchId").value("IOC-JB-2026-09"))
                .andExpect(jsonPath("$.inProgress").value(false))
                .andExpect(jsonPath("$.finalScore").value(8.5))
                .andExpect(jsonPath("$.acceptedTaskCount").value(3))
                .andExpect(jsonPath("$.averageAcceptedScore").value(8.5))
                .andExpect(jsonPath("$.tasks", hasSize(3)))
                .andExpect(jsonPath("$.weeklyAcceptedTasks", hasSize(3)))
                .andExpect(jsonPath("$.weeklyAcceptedTasks[0].weekStart").value("2026-09-21"))
                .andExpect(jsonPath("$.weeklyAcceptedTasks[0].weekLabel").value("21/09"))
                .andExpect(jsonPath("$.weeklyAcceptedTasks[0].acceptedCount").value(1))
                .andExpect(jsonPath("$.weeklyAcceptedTasks[1].weekStart").value("2026-10-05"))
                .andExpect(jsonPath("$.weeklyAcceptedTasks[2].weekStart").value("2026-10-19"))
                .andExpect(jsonPath("$.mentorComments", hasSize(1)))
                .andExpect(jsonPath("$.mentorComments[0].evaluationId").value(1))
                .andExpect(jsonPath("$.mentorComments[0].mentorName").value("Phạm Quốc Dũng"));

        // Candidate 3 reads own V72 in-progress internship -> DRAFT evaluation MUST NOT appear
        mockMvc.perform(
                        get("/api/v1/profiles/3/internships/2")
                                .with(asEmail("candidate3@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(2))
                .andExpect(jsonPath("$.userId").value(3))
                .andExpect(jsonPath("$.inProgress").value(true))
                .andExpect(jsonPath("$.finalScore").doesNotExist())
                .andExpect(jsonPath("$.acceptedTaskCount").value(3))
                .andExpect(jsonPath("$.averageAcceptedScore").value(8.5))
                .andExpect(jsonPath("$.weeklyAcceptedTasks", hasSize(2)))
                .andExpect(jsonPath("$.weeklyAcceptedTasks[0].weekStart").value("2026-10-12"))
                .andExpect(jsonPath("$.weeklyAcceptedTasks[0].acceptedCount").value(2))
                .andExpect(jsonPath("$.weeklyAcceptedTasks[1].weekStart").value("2026-10-19"))
                .andExpect(jsonPath("$.weeklyAcceptedTasks[1].acceptedCount").value(1))
                .andExpect(jsonPath("$.mentorComments", hasSize(0)));

        // HR reads public candidate2 internship
        Long cand2InternshipId =
                jdbcTemplate.queryForObject(
                        "INSERT INTO internships (user_id, batch_id, batch_name, group_name,"
                                + " topic_name, mentor_email, final_score, synced_at)"
                                + " VALUES (2, 'IOC-FE-2026-10', 'IOC React', 'Nhóm 1',"
                                + " 'Cổng tuyển dụng', 'mentor2@rikkeijobs.test', NULL, NOW())"
                                + " RETURNING id",
                        Long.class);
        mockMvc.perform(
                        get("/api/v1/profiles/2/internships/" + cand2InternshipId)
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(cand2InternshipId))
                .andExpect(jsonPath("$.inProgress").value(true))
                .andExpect(jsonPath("$.acceptedTaskCount").value(0));
    }

    @Test
    @DisplayName("GET /public/profiles/{token} exposes TT-03 internship detail with zero email PII")
    void publicProfileExposesSanitizedInternshipDetailWithZeroEmailPii() throws Exception {
        // 1. Candidate 1 made public temporarily -> has SUBMITTED mentor comment (Phạm Quốc Dũng)
        jdbcTemplate.update(
                "UPDATE candidate_profiles SET is_public = TRUE, visibility = 'PUBLIC'"
                        + " WHERE user_id = 1");
        String cand1Token =
                jdbcTemplate.queryForObject(
                        "SELECT public_token FROM cvs WHERE user_id = 1 ORDER BY id LIMIT 1",
                        String.class);

        String cand1Raw =
                mockMvc.perform(get("/api/v1/public/profiles/" + cand1Token))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.publicVisible").value(true))
                        .andExpect(jsonPath("$.internships", hasSize(1)))
                        .andExpect(jsonPath("$.internships[0].id").value(1))
                        .andExpect(jsonPath("$.internships[0].batchId").value("IOC-JB-2026-09"))
                        .andExpect(
                                jsonPath("$.internships[0].mentorDisplay").value("Phạm Quốc Dũng"))
                        .andExpect(jsonPath("$.internships[0].inProgress").value(false))
                        .andExpect(jsonPath("$.internships[0].finalScore").value(8.5))
                        .andExpect(jsonPath("$.internships[0].averageAcceptedScore").value(8.5))
                        .andExpect(jsonPath("$.internships[0].acceptedTaskCount").value(3))
                        .andExpect(jsonPath("$.internships[0].tasks", hasSize(3)))
                        .andExpect(jsonPath("$.internships[0].weeklyAcceptedTasks", hasSize(3)))
                        .andExpect(jsonPath("$.internships[0].mentorComments", hasSize(1)))
                        .andReturn()
                        .getResponse()
                        .getContentAsString(StandardCharsets.UTF_8);

        assertFalse(cand1Raw.contains("\"email\""), "Public profile must never expose email key");
        assertFalse(
                cand1Raw.contains("mentorEmail"),
                "Public profile must never expose mentorEmail key");
        assertFalse(cand1Raw.contains("@"), "Public profile must never leak raw email address");

        // 2. Candidate 3 made public temporarily -> mentorDisplay falls back to "Mentor IOC"
        //    and DRAFT evaluation is excluded
        jdbcTemplate.update(
                "UPDATE candidate_profiles SET is_public = TRUE, visibility = 'PUBLIC'"
                        + " WHERE user_id = 3");
        String cand3Token = "tt03-cand3-public-token-01";
        jdbcTemplate.update(
                "INSERT INTO cvs (user_id, name, target_position, template, public_token)"
                        + " VALUES (3, 'CV Candidate 3', 'Java Backend', 'RIKKEI', ?)",
                cand3Token);

        String cand3Raw =
                mockMvc.perform(get("/api/v1/public/profiles/" + cand3Token))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.publicVisible").value(true))
                        .andExpect(jsonPath("$.internships", hasSize(1)))
                        .andExpect(jsonPath("$.internships[0].mentorDisplay").value("Mentor IOC"))
                        .andExpect(jsonPath("$.internships[0].inProgress").value(true))
                        .andExpect(jsonPath("$.internships[0].finalScore").doesNotExist())
                        .andExpect(jsonPath("$.internships[0].weeklyAcceptedTasks", hasSize(2)))
                        .andExpect(jsonPath("$.internships[0].mentorComments", hasSize(0)))
                        .andReturn()
                        .getResponse()
                        .getContentAsString(StandardCharsets.UTF_8);

        assertFalse(cand3Raw.contains("\"email\""));
        assertFalse(cand3Raw.contains("mentorEmail"));
        assertFalse(cand3Raw.contains("@"));
    }
}
