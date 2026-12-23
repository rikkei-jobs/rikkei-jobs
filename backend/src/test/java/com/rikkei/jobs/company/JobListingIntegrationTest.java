package com.rikkei.jobs.company;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import java.util.ArrayList;
import java.util.List;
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
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest(properties = {"app.public-api.rate-limit.max-requests-per-ip=10000"})
@Testcontainers
@ActiveProfiles("dev")
@DisplayName("DN-04 job listing: filters, match sort and job views")
class JobListingIntegrationTest {

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @Autowired private WebApplicationContext context;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private JwtService jwtService;
    @Autowired private JdbcTemplate jdbcTemplate;

    private MockMvc mockMvc;
    private long candidateId;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        candidateId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM users WHERE email = 'candidate1@rikkeijobs.test'",
                        Long.class);
    }

    @AfterEach
    void tearDown() {
        jdbcTemplate.update("DELETE FROM job_views");
    }

    private String bearer() {
        User user = userRepository.findById(candidateId).orElseThrow();
        return "Bearer " + jwtService.generateToken(user);
    }

    private JsonNode list(String query, boolean asCandidate) throws Exception {
        var request = get("/api/v1/public/jobs?size=50" + query);
        if (asCandidate) {
            request.header("Authorization", bearer());
        }
        String body =
                mockMvc.perform(request)
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        return objectMapper.readTree(body);
    }

    private static List<Integer> scoresOf(JsonNode page) {
        List<Integer> scores = new ArrayList<>();
        page.get("items").forEach(item -> scores.add(item.get("matchScore").asInt()));
        return scores;
    }

    private int viewsOf(long jobId, String viewer) {
        return jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM job_views WHERE job_id = ? AND " + viewer,
                Integer.class,
                jobId);
    }

    @Test
    @DisplayName("Guests get no score and match sort falls back to newest")
    void guestSeesNoScore() throws Exception {
        JsonNode newest = list("", false);
        JsonNode byMatch = list("&sort=match", false);
        assertEquals(newest.get("items"), byMatch.get("items"));
        newest.get("items").forEach(item -> assertTrue(item.get("matchScore").isNull()));
    }

    @Test
    @DisplayName("Sorting by match orders a candidate's jobs by score, across pages")
    void matchSortOrdersByScore() throws Exception {
        List<Integer> scores = scoresOf(list("&sort=match", true));
        assertEquals(scores.stream().sorted((a, b) -> b - a).toList(), scores);
        assertEquals(list("", true).get("totalItems").asInt(), scores.size());

        String body =
                mockMvc.perform(
                                get("/api/v1/public/jobs?sort=match&size=3&page=2")
                                        .header("Authorization", bearer()))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.totalItems").value(scores.size()))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertEquals(scores.subList(3, 6), scoresOf(objectMapper.readTree(body)));
    }

    @Test
    @DisplayName("Combined filters intersect; unknown values are rejected")
    void combinedFilters() throws Exception {
        int javaId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM skills WHERE code = 'JAVA'", Integer.class);
        JsonNode result =
                list("&city=Hà Nội&level=JUNIOR&skillIds=" + javaId + "&type=RECRUITMENT", false);
        assertTrue(result.get("totalItems").asInt() > 0);
        result.get("items")
                .forEach(
                        item -> {
                            assertEquals("JUNIOR", item.get("level").asText());
                            assertEquals("RECRUITMENT", item.get("type").asText());
                            assertEquals("Hà Nội", item.get("city").asText());
                        });
        assertEquals(0, list("&level=JUNIOR&position=Không có", false).get("totalItems").asInt());
        for (String bad : new String[] {"level=BOSS", "type=X", "skillIds=999999", "sort=salary"}) {
            mockMvc.perform(get("/api/v1/public/jobs?" + bad)).andExpect(status().isBadRequest());
        }
        mockMvc.perform(get("/api/v1/public/jobs/facets"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.levels[0].value").exists())
                .andExpect(jsonPath("$.positions[0].value").exists())
                .andExpect(jsonPath("$.types[0].value").exists());
    }

    @Test
    @DisplayName("Opening a JD records a view, with the viewer when signed in")
    void openingDetailRecordsViews() throws Exception {
        mockMvc.perform(get("/api/v1/public/jobs/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.match").isEmpty());
        assertEquals(1, viewsOf(1, "viewer_user_id IS NULL"));

        String body =
                mockMvc.perform(get("/api/v1/public/jobs/1").header("Authorization", bearer()))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertNotNull(objectMapper.readTree(body).get("match").get("score"));
        mockMvc.perform(get("/api/v1/jobs/1").header("Authorization", bearer()))
                .andExpect(status().isOk());
        assertEquals(2, viewsOf(1, "viewer_user_id = " + candidateId));

        mockMvc.perform(get("/api/v1/public/jobs/999999")).andExpect(status().isNotFound());
        assertEquals(
                3, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM job_views", Integer.class));
    }
}
