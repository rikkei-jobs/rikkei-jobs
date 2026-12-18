package com.rikkei.jobs.recruitment;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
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
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@ActiveProfiles("dev")
@DisplayName(
        "UT-05 Recruitment Report SQL GROUP BY Aggregation, HR/STAFF Scoping & Excel Export"
                + " Integration Tests")
class RecruitmentReportIntegrationTest {

    private static final ZoneId REPORT_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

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
        jdbcTemplate.update(
                "UPDATE users SET must_change_password = false WHERE email = 'hr1@rikkeijobs.test'");
    }

    @AfterEach
    void tearDown() {
        jdbcTemplate.update(
                "UPDATE users SET must_change_password = true WHERE email = 'hr1@rikkeijobs.test'");
        jdbcTemplate.update(
                "DELETE FROM application_status_history WHERE application_id BETWEEN 9501 AND 9506");
        jdbcTemplate.update("DELETE FROM applications WHERE id BETWEEN 9501 AND 9506");
        jdbcTemplate.update("DELETE FROM job_views WHERE job_id IN (9501, 9502, 9503)");
        jdbcTemplate.update("DELETE FROM jobs WHERE id IN (9501, 9502, 9503)");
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
            "Seeded counts (10 views, 5 applied, 3 interview, 1 offer, 1 hired) produce exact metrics"
                    + " and valid .xlsx")
    void knownCountsProduceExactReportAndExcel() throws Exception {
        OffsetDateTime t0 = OffsetDateTime.now(REPORT_ZONE).minusDays(3);
        jdbcTemplate.update(
                """
                INSERT INTO jobs (id, title, company_id, company_name, location, salary_range, status, deadline, description)
                VALUES (9501, 'UT-05 Accuracy JD', 1, 'Nam Phuong Tech', 'Hà Nội', '20-30tr', 'APPROVED', NOW() + INTERVAL '30 days', 'Desc')
                ON CONFLICT (id) DO NOTHING
                """);

        for (int i = 0; i < 10; i++) {
            jdbcTemplate.update(
                    "INSERT INTO job_views (job_id, viewer_user_id, viewed_at) VALUES (9501, NULL,"
                            + " ?)",
                    t0.plusHours(i));
        }

        // Insert 5 distinct applications (IDs 9501..9505 for unique candidate user ids / cv ids)
        for (int i = 0; i < 5; i++) {
            long appId = 9501L + i;
            long candId = i == 0 ? 1L : (i == 1 ? 2L : (i == 2 ? 3L : (1000L + i)));
            jdbcTemplate.update(
                    """
                    INSERT INTO applications (id, job_id, user_id, cv_id, cv_snapshot_url, cover_letter, status, version, created_at, updated_at)
                    VALUES (?, 9501, ?, 1, '/snap', 'Letter', 'SUBMITTED', 0, ?, ?)
                    """,
                    appId,
                    candId,
                    t0.plusDays(1),
                    t0.plusDays(1));
        }

        // 3 applications reach INTERVIEW (add duplicate INTERVIEW row on 9501 to verify DISTINCT)
        for (long appId : new long[] {9501L, 9502L, 9503L}) {
            jdbcTemplate.update(
                    """
                    INSERT INTO application_status_history (application_id, from_status, to_status, actor_id, note, created_at)
                    VALUES (?, 'SCREENING', 'INTERVIEW', 4, 'Invite', ?)
                    """,
                    appId,
                    t0.plusDays(2));
        }
        jdbcTemplate.update(
                """
                INSERT INTO application_status_history (application_id, from_status, to_status, actor_id, note, created_at)
                VALUES (9501, 'SCREENING', 'INTERVIEW', 4, 'Rescheduled round', ?)
                """,
                t0.plusDays(2).plusHours(2));

        // 1 application reaches OFFER and HIRED
        jdbcTemplate.update(
                """
                INSERT INTO application_status_history (application_id, from_status, to_status, actor_id, note, created_at)
                VALUES (9501, 'INTERVIEW', 'OFFER', 4, 'Send offer', ?)
                """,
                t0.plusDays(2).plusHours(3));
        jdbcTemplate.update(
                """
                INSERT INTO application_status_history (application_id, from_status, to_status, actor_id, note, created_at)
                VALUES (9501, 'OFFER', 'HIRED', 4, 'Accepted', ?)
                """,
                t0.plusDays(2).plusHours(4));

        LocalDate from = LocalDate.now(REPORT_ZONE).minusDays(7);
        LocalDate to = LocalDate.now(REPORT_ZONE);

        mockMvc.perform(
                        get("/api/v1/reports/recruitment")
                                .param("from", from.toString())
                                .param("to", to.toString())
                                .param("jobId", "9501")
                                .with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totals.views").value(10))
                .andExpect(jsonPath("$.totals.applied").value(5))
                .andExpect(jsonPath("$.totals.interview").value(3))
                .andExpect(jsonPath("$.totals.offer").value(1))
                .andExpect(jsonPath("$.totals.hired").value(1))
                .andExpect(jsonPath("$.totals.viewToApplyRate").value(50.0))
                .andExpect(jsonPath("$.totals.applyToInterviewRate").value(60.0))
                .andExpect(jsonPath("$.funnel[0].step").value("VIEWS"))
                .andExpect(jsonPath("$.funnel[2].count").value(3))
                .andExpect(jsonPath("$.byJob[0].jobId").value(9501))
                .andExpect(jsonPath("$.byJob[0].interview").value(3));

        MvcResult exportResult =
                mockMvc.perform(
                                get("/api/v1/reports/recruitment/export")
                                        .param("from", from.toString())
                                        .param("to", to.toString())
                                        .param("jobId", "9501")
                                        .with(asEmail("hr1@rikkeijobs.test")))
                        .andExpect(status().isOk())
                        .andExpect(
                                header().string(
                                                "Content-Type",
                                                org.hamcrest.Matchers.containsString(
                                                        "spreadsheetml.sheet")))
                        .andExpect(
                                header().string(
                                                "Content-Disposition",
                                                org.hamcrest.Matchers.containsString(
                                                        "bao-cao-tuyen-dung-")))
                        .andReturn();

        byte[] xlsxBytes = exportResult.getResponse().getContentAsByteArray();
        Map<String, String> zipEntries = unzip(xlsxBytes);
        assertEquals(8, zipEntries.size(), "Expected valid minimal .xlsx zip package");
        String workbook = zipEntries.get("xl/workbook.xml");
        assertTrue(workbook.contains("Tổng quan"));
        assertTrue(workbook.contains("Theo JD"));
        assertTrue(workbook.contains("Theo doanh nghiệp"));
        assertTrue(zipEntries.get("xl/worksheets/sheet2.xml").contains("UT-05 Accuracy JD"));
    }

    @Test
    @DisplayName("HR1 cannot see company 2 metrics even when passing companyId=2")
    void hrCannotAccessOtherCompanyByQueryParam() throws Exception {
        mockMvc.perform(
                        get("/api/v1/reports/recruitment")
                                .param("companyId", "2")
                                .with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.byCompany[*].companyId", hasItem(1)))
                .andExpect(jsonPath("$.byCompany[*].companyId", not(hasItem(2))))
                .andExpect(jsonPath("$.byJob[*].companyId", not(hasItem(2))));
    }

    @Test
    @DisplayName("STAFF sees multi-company data and can filter by courseName")
    void staffCanFilterByCourseAndViewAllCompanies() throws Exception {
        // V22 seeded 7 applications (candidate1) + V70 seeded 2 HIRED applications (id=8,9 for
        // candidate3), both with course_name = 'K25' -> 9 applied total and 45 V85 views.
        mockMvc.perform(
                        get("/api/v1/reports/recruitment")
                                .param("courseName", "K25")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.availableCourses", hasItem("K25")))
                .andExpect(jsonPath("$.totals.applied").value(9))
                .andExpect(jsonPath("$.totals.views").value(45));

        mockMvc.perform(
                        get("/api/v1/reports/recruitment")
                                .param("courseName", "K99_NON_EXISTENT")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totals.applied").value(0))
                .andExpect(jsonPath("$.totals.interview").value(0));
    }

    @Test
    @DisplayName(
            "Empty date range returns 0 metrics cleanly; invalid range returns 400; non-HR/STAFF get 403")
    void handlesEmptyDateRangeValidationAndRbac() throws Exception {
        mockMvc.perform(
                        get("/api/v1/reports/recruitment")
                                .param("from", "2099-01-01")
                                .param("to", "2099-01-05")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totals.views").value(0))
                .andExpect(jsonPath("$.totals.applied").value(0))
                .andExpect(jsonPath("$.byDay.length()").value(5))
                .andExpect(jsonPath("$.byJob.length()").value(0));

        mockMvc.perform(
                        get("/api/v1/reports/recruitment")
                                .param("from", "2026-12-20")
                                .param("to", "2026-12-10")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(
                        get("/api/v1/reports/recruitment")
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isForbidden());

        // Control chars or > 120 chars in courseName -> 400 VALIDATION_ERROR before DB/AI
        mockMvc.perform(
                        get("/api/v1/reports/recruitment")
                                .param("courseName", "K25\u0000")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        mockMvc.perform(
                        get("/api/v1/reports/recruitment")
                                .param("courseName", "K".repeat(121))
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // HR1 querying foreign Company 2 jobId=2 gets zero metrics and zero Company 2 leakage
        mockMvc.perform(
                        get("/api/v1/reports/recruitment")
                                .param("jobId", "2")
                                .with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totals.views").value(0))
                .andExpect(jsonPath("$.totals.applied").value(0))
                .andExpect(jsonPath("$.byJob.length()").value(0))
                .andExpect(jsonPath("$.byCompany.length()").value(0));

        // Leading-whitespace formula JD title is neutralized in exported .xlsx
        jdbcTemplate.update(
                """
                INSERT INTO jobs (id, title, company_id, company_name, location, salary_range, status, deadline, description)
                VALUES (9502, ' =CMD(\"calc\")', 1, 'Nam Phuong Tech', 'Hà Nội', '20-30tr', 'APPROVED', NOW() + INTERVAL '30 days', 'Desc')
                ON CONFLICT (id) DO NOTHING
                """);
        jdbcTemplate.update(
                "INSERT INTO job_views (job_id, viewer_user_id, viewed_at) VALUES (9502, NULL, NOW())");
        MvcResult formulaExport =
                mockMvc.perform(
                                get("/api/v1/reports/recruitment/export")
                                        .param("jobId", "9502")
                                        .with(asEmail("hr1@rikkeijobs.test")))
                        .andExpect(status().isOk())
                        .andReturn();
        Map<String, String> formulaZip = unzip(formulaExport.getResponse().getContentAsByteArray());
        assertTrue(formulaZip.get("xl/worksheets/sheet2.xml").contains("&apos; =CMD"));
    }

    @Test
    @DisplayName(
            "Half-open [from, to+1) boundary includes 23:59:59.999+07 on day to and excludes"
                    + " 00:00:00+07 on day to+1 across views, applications, and history")
    void enforcesHalfOpenMidnightBoundaryOnRealPostgresTimestamptz() throws Exception {
        jdbcTemplate.update(
                """
                INSERT INTO jobs (id, title, company_id, company_name, location, salary_range, status, deadline, description)
                VALUES (9503, 'UT-05 Midnight Boundary JD', 1, 'Nam Phuong Tech', 'Hà Nội', '20-30tr', 'APPROVED', NOW() + INTERVAL '30 days', 'Desc')
                ON CONFLICT (id) DO NOTHING
                """);

        OffsetDateTime insideToEnd = OffsetDateTime.parse("2026-12-10T23:59:59.999+07:00");
        OffsetDateTime outsideNextStart = OffsetDateTime.parse("2026-12-11T00:00:00+07:00");

        jdbcTemplate.update(
                "INSERT INTO job_views (job_id, viewer_user_id, viewed_at) VALUES (9503, NULL, ?)",
                insideToEnd);
        jdbcTemplate.update(
                "INSERT INTO job_views (job_id, viewer_user_id, viewed_at) VALUES (9503, NULL, ?)",
                outsideNextStart);

        jdbcTemplate.update(
                """
                INSERT INTO applications (id, job_id, user_id, cv_id, cv_snapshot_url, cover_letter, status, version, created_at, updated_at)
                VALUES (9505, 9503, 1, 1, '/snap', 'In day to', 'SUBMITTED', 0, ?, ?)
                """,
                insideToEnd,
                insideToEnd);
        jdbcTemplate.update(
                """
                INSERT INTO applications (id, job_id, user_id, cv_id, cv_snapshot_url, cover_letter, status, version, created_at, updated_at)
                VALUES (9506, 9503, 2, 1, '/snap', 'Next day start', 'SUBMITTED', 0, ?, ?)
                """,
                outsideNextStart,
                outsideNextStart);

        for (String stage : new String[] {"INTERVIEW", "OFFER", "HIRED"}) {
            jdbcTemplate.update(
                    """
                    INSERT INTO application_status_history (application_id, from_status, to_status, actor_id, note, created_at)
                    VALUES (9505, 'SUBMITTED', ?, 4, 'Inside boundary', ?)
                    """,
                    stage,
                    insideToEnd);
            jdbcTemplate.update(
                    """
                    INSERT INTO application_status_history (application_id, from_status, to_status, actor_id, note, created_at)
                    VALUES (9506, 'SUBMITTED', ?, 4, 'Outside boundary', ?)
                    """,
                    stage,
                    outsideNextStart);
        }

        // Day 2026-12-10 must include 23:59:59.999+07:00 and strictly exclude 00:00:00+07:00 on
        // 2026-12-11
        mockMvc.perform(
                        get("/api/v1/reports/recruitment")
                                .param("from", "2026-12-10")
                                .param("to", "2026-12-10")
                                .param("jobId", "9503")
                                .with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totals.views").value(1))
                .andExpect(jsonPath("$.totals.applied").value(1))
                .andExpect(jsonPath("$.totals.interview").value(1))
                .andExpect(jsonPath("$.totals.offer").value(1))
                .andExpect(jsonPath("$.totals.hired").value(1))
                .andExpect(jsonPath("$.byDay[0].views").value(1))
                .andExpect(jsonPath("$.byDay[0].applied").value(1))
                .andExpect(jsonPath("$.byDay[0].interview").value(1))
                .andExpect(jsonPath("$.byDay[0].offer").value(1))
                .andExpect(jsonPath("$.byDay[0].hired").value(1));

        // Day 2026-12-11 must include the 00:00:00+07:00 record cleanly
        mockMvc.perform(
                        get("/api/v1/reports/recruitment")
                                .param("from", "2026-12-11")
                                .param("to", "2026-12-11")
                                .param("jobId", "9503")
                                .with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totals.views").value(1))
                .andExpect(jsonPath("$.totals.applied").value(1))
                .andExpect(jsonPath("$.totals.interview").value(1))
                .andExpect(jsonPath("$.totals.offer").value(1))
                .andExpect(jsonPath("$.totals.hired").value(1));
    }

    private static Map<String, String> unzip(byte[] bytes) throws Exception {
        Map<String, String> map = new HashMap<>();
        try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(bytes))) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                map.put(entry.getName(), new String(zis.readAllBytes(), StandardCharsets.UTF_8));
            }
        }
        return map;
    }
}
