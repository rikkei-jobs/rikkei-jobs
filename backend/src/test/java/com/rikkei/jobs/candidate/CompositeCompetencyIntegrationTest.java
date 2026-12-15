package com.rikkei.jobs.candidate;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.identity.MutableClock;
import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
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
@DisplayName("DG-03 Composite Competency, Score Adjustments & Verified Badges Integration Tests")
class CompositeCompetencyIntegrationTest {

    private static final Instant BASE_INSTANT = Instant.parse("2026-12-10T08:00:00Z");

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
    @Autowired private UserRepository userRepository;
    @Autowired private JwtService jwtService;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private Clock clock;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        ((MutableClock) clock).setInstant(BASE_INSTANT);
    }

    @AfterEach
    void tearDown() throws Exception {
        ((MutableClock) clock).setInstant(BASE_INSTANT);
        jdbcTemplate.update("UPDATE score_weights SET weight = 30 WHERE source = 'LMS'");
        jdbcTemplate.update("UPDATE score_weights SET weight = 20 WHERE source = 'EXAM'");
        jdbcTemplate.update("UPDATE score_weights SET weight = 25 WHERE source = 'INTERNSHIP'");
        jdbcTemplate.update("UPDATE score_weights SET weight = 25 WHERE source = 'MENTOR'");
        jdbcTemplate.update("DELETE FROM score_adjustments WHERE id > 1");
        jdbcTemplate.update("DELETE FROM user_badges WHERE user_id = 1");
        jdbcTemplate.update("DELETE FROM candidate_targets WHERE user_id = 1");
        jdbcTemplate.update(
                "UPDATE candidate_profiles SET is_public = FALSE, visibility = 'PRIVATE' WHERE user_id = 1");
        mockMvc.perform(
                        post("/api/v1/profiles/me/skills/recompute")
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isOk());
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
            "3-source hand-calculated JAVA (80.33) & sourceContributions match API, overall competency reflects DT-01 target, and changing weights updates score")
    void threeSourceCompositeAndWeightChangesMatchApi() throws Exception {
        // Without DT-01 target -> (null, null)
        mockMvc.perform(
                        get("/api/v1/profiles/me/competency")
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.score").isEmpty())
                .andExpect(jsonPath("$.level").isEmpty());

        // Check hand-calculated 3-source JAVA contributions on candidate1
        MvcResult skillsRes =
                mockMvc.perform(
                                get("/api/v1/profiles/me/skills")
                                        .with(asEmail("candidate1@rikkeijobs.test")))
                        .andExpect(status().isOk())
                        .andExpect(
                                jsonPath("$[?(@.skill.code == 'JAVA')].verifiedScore").value(80.33))
                        .andExpect(
                                jsonPath("$[?(@.skill.code == 'JAVA')].manuallyAdjusted")
                                        .value(false))
                        .andReturn();
        JsonNode skillsArr = objectMapper.readTree(skillsRes.getResponse().getContentAsString());
        JsonNode javaNode = null;
        for (JsonNode item : skillsArr) {
            if ("JAVA".equals(item.path("skill").path("code").asText())) {
                javaNode = item;
                break;
            }
        }
        assertNotNull(javaNode);
        JsonNode contributions = javaNode.path("sourceContributions");
        assertEquals(3, contributions.size());
        assertEquals("LMS", contributions.get(0).path("source").asText());
        assertEquals(
                0,
                new BigDecimal("76.67")
                        .compareTo(contributions.get(0).path("score").decimalValue()));
        assertEquals(
                0,
                new BigDecimal("30.67")
                        .compareTo(contributions.get(0).path("contribution").decimalValue()));
        assertEquals("EXAM", contributions.get(1).path("source").asText());
        assertEquals(
                0,
                new BigDecimal("80.00")
                        .compareTo(contributions.get(1).path("score").decimalValue()));
        assertEquals(
                0,
                new BigDecimal("21.33")
                        .compareTo(contributions.get(1).path("contribution").decimalValue()));
        assertEquals("INTERNSHIP", contributions.get(2).path("source").asText());
        assertEquals(
                0,
                new BigDecimal("85.00")
                        .compareTo(contributions.get(2).path("score").decimalValue()));
        assertEquals(
                0,
                new BigDecimal("28.33")
                        .compareTo(contributions.get(2).path("contribution").decimalValue()));

        // Select DT-01 target position 1 (JAVA_BACKEND_FRESHER) -> overall competency becomes
        // non-null
        mockMvc.perform(
                        put("/api/v1/me/target")
                                .with(asEmail("candidate1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"positionId\":1}"))
                .andExpect(status().isOk());

        mockMvc.perform(
                        get("/api/v1/profiles/me/competency")
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.score").isNumber())
                .andExpect(jsonPath("$.level").isString());

        // Change weights: LMS=50, EXAM=50, INTERNSHIP=0, MENTOR=0 => (76.67*50 + 80.00*50)/100 =
        // 78.34
        jdbcTemplate.update("UPDATE score_weights SET weight = 50 WHERE source IN ('LMS', 'EXAM')");
        jdbcTemplate.update(
                "UPDATE score_weights SET weight = 0 WHERE source IN ('INTERNSHIP', 'MENTOR')");

        mockMvc.perform(
                        post("/api/v1/profiles/me/skills/recompute")
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.skill.code == 'JAVA')].verifiedScore").value(78.34));
    }

    @Test
    @DisplayName(
            "Admin PUT (including 2nd override), badge grant/revoke history, DELETE cleanup on 0-evidence skill, and 400/404 boundaries")
    void adminAdjustmentsAndBadgeHistoryLifecycle() throws Exception {
        // Initial IOC_COMPLETED badge must already be granted from V34 final_score = 8.5 >= 7
        mockMvc.perform(
                        get("/api/v1/profiles/1/badges")
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.code == 'IOC_COMPLETED')].active").value(true))
                .andExpect(jsonPath("$[?(@.code == 'JAVA_MASTER')]").isEmpty());

        // 1st PUT: raise JAVA to 88.00 -> grants JAVA_MASTER
        mockMvc.perform(
                        put("/api/v1/admin/users/1/skills/1/score")
                                .with(asEmail("admin1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"score\":88.00,\"reason\":\"Hiệu chỉnh lần 1\"}"))
                .andExpect(status().isNoContent());

        mockMvc.perform(
                        get("/api/v1/profiles/me/skills")
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.skill.code == 'JAVA')].verifiedScore").value(88.0))
                .andExpect(jsonPath("$[?(@.skill.code == 'JAVA')].manuallyAdjusted").value(true));

        // 2nd PUT on same (user, skill) must NOT 500 on uq_score_adjustments_active
        ((MutableClock) clock).fastForward(Duration.ofMinutes(5));
        mockMvc.perform(
                        put("/api/v1/admin/users/1/skills/1/score")
                                .with(asEmail("admin1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"score\":89.00,\"reason\":\"Hiệu chỉnh lần 2\"}"))
                .andExpect(status().isNoContent());

        mockMvc.perform(
                        get("/api/v1/profiles/me/skills")
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.skill.code == 'JAVA')].verifiedScore").value(89.0));

        // Recompute must preserve manual override
        mockMvc.perform(
                        post("/api/v1/profiles/me/skills/recompute")
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.skill.code == 'JAVA')].verifiedScore").value(89.0));

        // 3rd PUT: lower JAVA below 85 -> revokes JAVA_MASTER (history preserved)
        ((MutableClock) clock).fastForward(Duration.ofMinutes(5));
        mockMvc.perform(
                        put("/api/v1/admin/users/1/skills/1/score")
                                .with(asEmail("admin1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"score\":72.00,\"reason\":\"Hạ điểm kiểm tra\"}"))
                .andExpect(status().isNoContent());

        // 4th PUT: raise back >= 85 -> grants new active JAVA_MASTER while keeping revoked history
        ((MutableClock) clock).fastForward(Duration.ofMinutes(5));
        mockMvc.perform(
                        put("/api/v1/admin/users/1/skills/1/score")
                                .with(asEmail("admin1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"score\":91.00,\"reason\":\"Khôi phục điểm cao\"}"))
                .andExpect(status().isNoContent());

        MvcResult badgesRes =
                mockMvc.perform(
                                get("/api/v1/profiles/1/badges")
                                        .with(asEmail("candidate1@rikkeijobs.test")))
                        .andExpect(status().isOk())
                        .andReturn();
        JsonNode badgesArr = objectMapper.readTree(badgesRes.getResponse().getContentAsString());
        List<JsonNode> javaMasterEntries = new ArrayList<>();
        for (JsonNode b : badgesArr) {
            if ("JAVA_MASTER".equals(b.path("code").asText())) {
                javaMasterEntries.add(b);
            }
        }
        assertEquals(2, javaMasterEntries.size());
        assertTrue(javaMasterEntries.get(0).path("active").asBoolean());
        assertFalse(javaMasterEntries.get(1).path("active").asBoolean());
        assertFalse(javaMasterEntries.get(1).path("revokedAt").isNull());

        // DELETE adjustment on JAVA -> returns to 80.33, manuallyAdjusted=false, revokes
        // JAVA_MASTER
        mockMvc.perform(
                        delete("/api/v1/admin/users/1/skills/1/score")
                                .with(asEmail("admin1@rikkeijobs.test")))
                .andExpect(status().isNoContent());

        mockMvc.perform(
                        get("/api/v1/profiles/me/skills")
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.skill.code == 'JAVA')].verifiedScore").value(80.33))
                .andExpect(jsonPath("$[?(@.skill.code == 'JAVA')].manuallyAdjusted").value(false));

        // 0-evidence skill DOCKER (skillId = 9): PUT creates skill_scores, DELETE cleans up orphan
        Integer dockerSkillId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM skills WHERE code = 'DOCKER'", Integer.class);
        assertNotNull(dockerSkillId);
        assertEquals(
                0,
                jdbcTemplate.queryForObject(
                        "SELECT count(*) FROM skill_scores WHERE user_id = 1 AND skill_id = ?",
                        Integer.class,
                        dockerSkillId));

        mockMvc.perform(
                        put("/api/v1/admin/users/1/skills/" + dockerSkillId + "/score")
                                .with(asEmail("admin1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"score\":80.00,\"reason\":\"Bổ sung kỹ năng Docker\"}"))
                .andExpect(status().isNoContent());
        assertEquals(
                1,
                jdbcTemplate.queryForObject(
                        "SELECT count(*) FROM skill_scores WHERE user_id = 1 AND skill_id = ?",
                        Integer.class,
                        dockerSkillId));

        mockMvc.perform(
                        delete("/api/v1/admin/users/1/skills/" + dockerSkillId + "/score")
                                .with(asEmail("admin1@rikkeijobs.test")))
                .andExpect(status().isNoContent());
        assertEquals(
                0,
                jdbcTemplate.queryForObject(
                        "SELECT count(*) FROM skill_scores WHERE user_id = 1 AND skill_id = ?",
                        Integer.class,
                        dockerSkillId));
        mockMvc.perform(
                        delete("/api/v1/admin/users/1/skills/" + dockerSkillId + "/score")
                                .with(asEmail("admin1@rikkeijobs.test")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        // 400 and 404 boundary checks
        mockMvc.perform(
                        put("/api/v1/admin/users/1/skills/1/score")
                                .with(asEmail("admin1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"score\":85.00,\"reason\":\"   \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(
                        put("/api/v1/admin/users/1/skills/1/score")
                                .with(asEmail("admin1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"score\":101.00,\"reason\":\"Invalid\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(
                        put("/api/v1/admin/users/1/skills/0/score")
                                .with(asEmail("admin1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"score\":85.00,\"reason\":\"Invalid skill\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(
                        put("/api/v1/admin/users/1/skills/9999999999/score")
                                .with(asEmail("admin1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"score\":85.00,\"reason\":\"Overflow skill\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(
                        put("/api/v1/admin/users/999999/skills/1/score")
                                .with(asEmail("admin1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"score\":85.00,\"reason\":\"Missing user\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        mockMvc.perform(
                        put("/api/v1/admin/users/1/skills/999/score")
                                .with(asEmail("admin1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"score\":85.00,\"reason\":\"Missing skill\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    @DisplayName(
            "HS-05 two-key privacy: HR gets 404 for PRIVATE, PENDING, REJECTED profiles and 200 only for PUBLIC")
    void hs05TwoKeyPrivacyEnforcedOnCompetencyAndBadges() throws Exception {
        // candidate1 is PRIVATE -> HR 404
        mockMvc.perform(get("/api/v1/profiles/1/competency").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        mockMvc.perform(get("/api/v1/profiles/1/badges").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        // candidate1 set to is_public = true + visibility = PENDING -> HR still 404!
        jdbcTemplate.update(
                "UPDATE candidate_profiles SET is_public = TRUE, visibility = 'PENDING' WHERE user_id = 1");
        mockMvc.perform(get("/api/v1/profiles/1/competency").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        mockMvc.perform(get("/api/v1/profiles/1/badges").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        // candidate3 is REJECTED -> HR 404
        mockMvc.perform(get("/api/v1/profiles/3/competency").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        mockMvc.perform(get("/api/v1/profiles/3/badges").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        // candidate2 is is_public = true + visibility = PUBLIC -> HR 200
        mockMvc.perform(get("/api/v1/profiles/2/competency").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/profiles/2/badges").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));

        // Cross-candidate: candidate1 -> candidate2 (even PUBLIC) => 404
        mockMvc.perform(
                        get("/api/v1/profiles/2/competency")
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isNotFound());
        mockMvc.perform(
                        get("/api/v1/profiles/2/badges")
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isNotFound());
    }
}
