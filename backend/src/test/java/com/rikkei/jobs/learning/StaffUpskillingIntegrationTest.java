package com.rikkei.jobs.learning;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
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
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * DT-04: STAFF monitors supplementary upskilling by class/course. Setup rebuilds a deterministic
 * cohort: users 1+2 target JAVA_BACKEND_FRESHER (position 1) with no verified scores (every
 * requirement missing), user 3 has no target. Profiles come from V32: user1+user3 are
 * KS25-CNTT1/K25, user2 is KS25-CNTT2/K25.
 */
@SpringBootTest(properties = {"app.sync.on-open-enabled=false", "app.sync.nightly-cron=-"})
@Testcontainers
@ActiveProfiles("dev")
@DisplayName("Staff upskilling DT-04 integration tests")
class StaffUpskillingIntegrationTest {

    private static final long CANDIDATE_ONE = 1L;
    private static final long CANDIDATE_TWO = 2L;
    private static final long CANDIDATE_THREE = 3L;
    private static final long STAFF_USER = 7L;
    // hr2 (id 5): hr1 is seeded with must_change_password=true and is stopped by the
    // forced-password-change filter before role authorization runs.
    private static final long HR_USER = 5L;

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
    private int sqlSkillId;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        sqlSkillId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM skills WHERE code = 'SQL'", Integer.class);

        for (long userId : new long[] {CANDIDATE_ONE, CANDIDATE_TWO, CANDIDATE_THREE}) {
            jdbcTemplate.update("DELETE FROM enrollments WHERE user_id = ?", userId);
            jdbcTemplate.update("DELETE FROM candidate_targets WHERE user_id = ?", userId);
            jdbcTemplate.update("DELETE FROM skill_scores WHERE user_id = ?", userId);
        }
        jdbcTemplate.update(
                "INSERT INTO candidate_targets (user_id, position_id, chosen_at) VALUES "
                        + "(1, 1, NOW()), (2, 1, NOW())");
        insertEnrollment(1L, "LMS-C-SQL-01", "SQL", "IN_PROGRESS", 45, null);
        insertEnrollment(1L, "LMS-C-DOCKER-01", "DOCKER", "ENROLLED", 0, null);
        insertEnrollment(2L, "LMS-C-JAVA-02", "JAVA", "IN_PROGRESS", 60, 75.00);
        insertEnrollment(2L, "LMS-C-DOCKER-01", "DOCKER", "COMPLETED", 100, 92.00);
    }

    private void insertEnrollment(
            long userId,
            String courseId,
            String skillCode,
            String status,
            int progress,
            Object score) {
        Integer skillId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM skills WHERE code = ?", Integer.class, skillCode);
        jdbcTemplate.update(
                "INSERT INTO enrollments (user_id, lms_course_id, skill_id, status, progress, score,"
                        + " enrolled_at, completed_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, NOW(),"
                        + " CASE WHEN ? = 'COMPLETED' THEN NOW() ELSE NULL END, NOW())",
                userId,
                courseId,
                skillId,
                status,
                progress,
                score,
                status);
    }

    private String bearer(long userId) {
        User user = userRepository.findById(userId).orElseThrow();
        return "Bearer " + jwtService.generateToken(user);
    }

    @Test
    @DisplayName("DT-04 STAFF lists cohort with target, missing skills, enrollments and readiness")
    void staffListsUpskillingCohort() throws Exception {
        mockMvc.perform(get("/api/v1/staff/upskilling").header("Authorization", bearer(STAFF_USER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(3))
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.items[0].candidateId").value(1))
                .andExpect(jsonPath("$.items[0].candidateName").value("Nguyễn Văn An"))
                .andExpect(jsonPath("$.items[0].classCode").value("KS25-CNTT1"))
                .andExpect(jsonPath("$.items[0].courseName").value("K25"))
                .andExpect(jsonPath("$.items[0].target.code").value("JAVA_BACKEND_FRESHER"))
                .andExpect(jsonPath("$.items[0].readiness").value(0))
                .andExpect(jsonPath("$.items[0].missingSkills.length()").value(7))
                .andExpect(jsonPath("$.items[0].enrollments.length()").value(2))
                .andExpect(jsonPath("$.items[2].candidateId").value(3))
                .andExpect(jsonPath("$.items[2].target").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(
                        jsonPath("$.items[2].readiness").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.items[2].enrollments.length()").value(0));
    }

    @Test
    @DisplayName("DT-04 a target JD that is no longer open must not break the cohort list")
    void staffListSurvivesClosedJobTarget() throws Exception {
        jdbcTemplate.update(
                "INSERT INTO candidate_targets (user_id, job_id, chosen_at) VALUES (3, 999999,"
                        + " NOW())");

        mockMvc.perform(get("/api/v1/staff/upskilling").header("Authorization", bearer(STAFF_USER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(3))
                .andExpect(jsonPath("$.items[2].target").value(org.hamcrest.Matchers.nullValue()));
    }

    @Test
    @DisplayName("DT-04 filter by classCode returns exactly the candidates of that class")
    void staffFiltersByClassCode() throws Exception {
        mockMvc.perform(
                        get("/api/v1/staff/upskilling?classCode=KS25-CNTT1")
                                .header("Authorization", bearer(STAFF_USER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(2))
                .andExpect(jsonPath("$.items[0].candidateId").value(1))
                .andExpect(jsonPath("$.items[1].candidateId").value(3));
    }

    @Test
    @DisplayName("DT-04 filter by enrollment status and missing skillId")
    void staffFiltersByStatusAndSkill() throws Exception {
        mockMvc.perform(
                        get("/api/v1/staff/upskilling?status=COMPLETED")
                                .header("Authorization", bearer(STAFF_USER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].candidateId").value(2));

        mockMvc.perform(
                        get("/api/v1/staff/upskilling?skillId=" + sqlSkillId)
                                .header("Authorization", bearer(STAFF_USER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(2))
                .andExpect(jsonPath("$.items[0].candidateId").value(1))
                .andExpect(jsonPath("$.items[1].candidateId").value(2));
    }

    @Test
    @DisplayName(
            "DT-04 STAFF summary counts in-progress/completed candidates and top missing skills")
    void staffSummaryMatchesSeed() throws Exception {
        mockMvc.perform(
                        get("/api/v1/staff/upskilling/summary")
                                .header("Authorization", bearer(STAFF_USER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCandidates").value(3))
                .andExpect(jsonPath("$.inProgressCandidates").value(2))
                .andExpect(jsonPath("$.completedCandidates").value(1))
                .andExpect(jsonPath("$.totalEnrollments").value(4))
                .andExpect(jsonPath("$.topMissingSkills.length()").value(5))
                .andExpect(jsonPath("$.topMissingSkills[0].skillCode").value("CLEAN_CODE"))
                .andExpect(jsonPath("$.topMissingSkills[0].candidateCount").value(2))
                .andExpect(jsonPath("$.topMissingSkills[3].skillCode").value("JAVA"));
    }

    @Test
    @DisplayName("DT-04 pagination is 1-based")
    void staffUpskillingPagination() throws Exception {
        mockMvc.perform(
                        get("/api/v1/staff/upskilling?page=2&size=2")
                                .header("Authorization", bearer(STAFF_USER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(2))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].candidateId").value(3));
    }

    @Test
    @DisplayName("DT-04 export returns XLSX rows matching the active filters")
    void staffExportMatchesFilters() throws Exception {
        MvcResult result =
                mockMvc.perform(
                                get("/api/v1/staff/upskilling/export?classCode=KS25-CNTT2")
                                        .header("Authorization", bearer(STAFF_USER)))
                        .andExpect(status().isOk())
                        .andExpect(
                                content()
                                        .contentType(
                                                MediaType.parseMediaType(
                                                        "application/vnd.openxmlformats-officedocument"
                                                                + ".spreadsheetml.sheet")))
                        .andExpect(
                                header().string(
                                                "Content-Disposition",
                                                org.hamcrest.Matchers.containsString(".xlsx")))
                        .andReturn();

        byte[] body = result.getResponse().getContentAsByteArray();
        assertTrue(
                body.length > 2 && body[0] == 'P' && body[1] == 'K', "XLSX must be a ZIP package");
        StringBuilder xml = new StringBuilder();
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(body))) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                xml.append(new String(zip.readAllBytes(), StandardCharsets.UTF_8));
            }
        }
        String content = xml.toString();
        assertTrue(
                content.contains("Trần Thị Bình"),
                "export must contain class KS25-CNTT2 candidate");
        assertTrue(!content.contains("Nguyễn Văn An"), "export must exclude other classes");
    }

    @Test
    @DisplayName("DT-04 HR and CANDIDATE are forbidden, anonymous is unauthorized")
    void staffUpskillingRbac() throws Exception {
        mockMvc.perform(get("/api/v1/staff/upskilling").header("Authorization", bearer(HR_USER)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mockMvc.perform(
                        get("/api/v1/staff/upskilling")
                                .header("Authorization", bearer(CANDIDATE_ONE)))
                .andExpect(status().isForbidden());
        mockMvc.perform(
                        get("/api/v1/staff/upskilling/summary")
                                .header("Authorization", bearer(HR_USER)))
                .andExpect(status().isForbidden());
        mockMvc.perform(
                        get("/api/v1/staff/upskilling/export")
                                .header("Authorization", bearer(HR_USER)))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/staff/upskilling")).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("DT-04 STAFF reads candidate learning path detail; missing path answers 404")
    void staffReadsLearningPathDetail() throws Exception {
        mockMvc.perform(
                        get("/api/v1/staff/upskilling/2/learning-path")
                                .header("Authorization", bearer(STAFF_USER)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.steps[0].status").value("DONE"));

        mockMvc.perform(
                        get("/api/v1/staff/upskilling/3/learning-path")
                                .header("Authorization", bearer(STAFF_USER)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }
}
