package com.rikkei.jobs.company;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.company.dto.CompanyJobItemDto;
import com.rikkei.jobs.company.service.HrJobManagementService;
import com.rikkei.jobs.identity.MutableClock;
import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.model.Role;
import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.model.UserStatus;
import com.rikkei.jobs.identity.repository.RoleRepository;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import jakarta.persistence.EntityManagerFactory;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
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
@DisplayName(
        "DN-02 HR Job Description Management, Skills, Anti-IDOR, Concurrency & O(1) Query Integration Tests")
class HrJobManagementControllerIntegrationTest {

    // 2026-11-25T17:30:00Z = 2026-11-26T00:30:00+07:00
    private static final Instant BASE_INSTANT = Instant.parse("2026-11-25T17:30:00Z");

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
    @Autowired private RoleRepository roleRepository;
    @Autowired private JwtService jwtService;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private EntityManagerFactory entityManagerFactory;
    @Autowired private HrJobManagementService hrJobManagementService;
    @Autowired private Clock clock;

    private MockMvc mockMvc;
    private Statistics statistics;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        ((MutableClock) clock).setInstant(BASE_INSTANT);
        SessionFactory sf = entityManagerFactory.unwrap(SessionFactory.class);
        statistics = sf.getStatistics();
        statistics.setStatisticsEnabled(true);
    }

    @AfterEach
    void tearDown() {
        ((MutableClock) clock).setInstant(BASE_INSTANT);
        jdbcTemplate.update("DELETE FROM job_skills WHERE job_id > 14");
        jdbcTemplate.update("DELETE FROM jobs WHERE id > 14");
        jdbcTemplate.update("DELETE FROM users WHERE email LIKE 'dn02-test-%'");
    }

    private RequestPostProcessor asEmail(String email) {
        User user = userRepository.findByEmail(email).orElseThrow();
        return asUser(user);
    }

    private RequestPostProcessor asUser(User user) {
        String token = jwtService.generateToken(user);
        return request -> {
            request.addHeader("Authorization", "Bearer " + token);
            return request;
        };
    }

    @Test
    @DisplayName(
            "V74 seed enriches jobs 1..14 and job_skills.skill_id while preserving Company 2 [2,8,12] and totalOpenJobs")
    void v74SeedPreservesCountsAndBackfillsSkillIds() {
        assertEquals(
                0,
                jdbcTemplate.queryForObject(
                        "SELECT count(*) FROM jobs WHERE id > 14", Integer.class));
        assertEquals(
                List.of(2L, 8L, 12L),
                jdbcTemplate.queryForList(
                        "SELECT id FROM jobs WHERE company_id = 2 ORDER BY id", Long.class));
        assertEquals(
                0,
                jdbcTemplate.queryForObject(
                        "SELECT count(*) FROM job_skills WHERE skill_id IS NULL", Integer.class));
        assertEquals(
                14,
                jdbcTemplate.queryForObject(
                        "SELECT count(*) FROM jobs WHERE city IS NOT NULL AND position IS NOT NULL",
                        Integer.class));
    }

    @Test
    @DisplayName(
            "GET /api/v1/skills enforces authentication and returns 20 skills sorted by id ASC")
    void skillsCatalogueEndpointWorksForAuthenticatedUsers() throws Exception {
        mockMvc.perform(get("/api/v1/skills"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(get("/api/v1/skills").with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("MUST_CHANGE_PASSWORD"));

        mockMvc.perform(get("/api/v1/skills").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(20)))
                .andExpect(jsonPath("$[0].id").value(1))
                .andExpect(jsonPath("$[0].code").isString())
                .andExpect(jsonPath("$[0].name").isString())
                .andExpect(jsonPath("$[0].group").isString());
    }

    @Test
    @DisplayName(
            "Full HR JD lifecycle: create DRAFT -> edit -> set skills -> submit -> block PENDING edit -> REJECTED edit preserves reason -> APPROVED edit returns to PENDING -> close")
    void fullHrJobLifecycleAndStatusMachine() throws Exception {
        String createPayload =
                """
                {
                  "title": "Kỹ sư Backend Java Senior",
                  "position": "Java Backend Developer",
                  "level": "SENIOR",
                  "type": "FULLTIME",
                  "preferredBatch": "SHOULD-BE-CLEARED",
                  "durationWeeks": 12,
                  "quantity": 3,
                  "city": "Đà Nẵng",
                  "address": "FPT Complex, Ngũ Hành Sơn",
                  "workMode": "HYBRID",
                  "salaryMin": 25000000,
                  "salaryMax": 40000000,
                  "salaryRange": "25 - 40 triệu",
                  "deadline": "2026-12-31T23:59:59+07:00",
                  "description": "Phát triển microservices.",
                  "requirements": "Java 25, Spring Boot.",
                  "benefits": "Thưởng tháng 13."
                }
                """;

        MvcResult createResult =
                mockMvc.perform(
                                post("/api/v1/jobs")
                                        .with(asEmail("hr2@rikkeijobs.test"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(createPayload))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.status").value("DRAFT"))
                        .andExpect(jsonPath("$.effectiveStatus").value("DRAFT"))
                        .andExpect(jsonPath("$.expired").value(false))
                        .andExpect(jsonPath("$.companyId").value(2))
                        .andExpect(
                                jsonPath("$.companyName")
                                        .value("Công ty Cổ phần Giải pháp Số Đông Dương"))
                        .andExpect(jsonPath("$.preferredBatch").doesNotExist())
                        .andExpect(jsonPath("$.durationWeeks").doesNotExist())
                        .andExpect(jsonPath("$.createdBy").value(5))
                        .andReturn();

        Long jobId =
                objectMapper
                        .readTree(createResult.getResponse().getContentAsString())
                        .path("id")
                        .asLong();

        // Submit without required=true skill fails 400
        mockMvc.perform(
                        post("/api/v1/jobs/" + jobId + "/submit")
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Optional-only skill still fails submit 400
        mockMvc.perform(
                        put("/api/v1/jobs/" + jobId + "/skills")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "[{\"skillId\": 1, \"required\": false, \"minScore\": 60}]"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.skills", hasSize(1)))
                .andExpect(jsonPath("$.skills[0].required").value(false));

        mockMvc.perform(
                        post("/api/v1/jobs/" + jobId + "/submit")
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Replace with 1 required + 1 optional skill -> submit succeeds (PENDING)
        mockMvc.perform(
                        put("/api/v1/jobs/" + jobId + "/skills")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "[{\"skillId\": 1, \"required\": true, \"minScore\": 80},"
                                                + "{\"skillId\": 2, \"required\": false, \"minScore\": 60}]"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.skills", hasSize(2)))
                .andExpect(jsonPath("$.skills[0].skillId").value(1))
                .andExpect(jsonPath("$.skills[0].required").value(true))
                .andExpect(jsonPath("$.skills[0].minScore").value(80));

        mockMvc.perform(
                        post("/api/v1/jobs/" + jobId + "/submit")
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.rejectionReason").doesNotExist());

        // PENDING blocks PUT job, PUT skills, and re-submit with 409 CONFLICT
        mockMvc.perform(
                        put("/api/v1/jobs/" + jobId)
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(createPayload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));

        mockMvc.perform(
                        put("/api/v1/jobs/" + jobId + "/skills")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "[{\"skillId\": 1, \"required\": true, \"minScore\": 75}]"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));

        // Owning HR can read PENDING JD via GET /api/v1/jobs/{jobId}; candidate gets 404
        mockMvc.perform(get("/api/v1/jobs/" + jobId).with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.createdBy").value(5));
        mockMvc.perform(get("/api/v1/jobs/" + jobId).with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        // Simulate Staff REJECTED with rejectionReason -> PUT preserves REJECTED & rejectionReason
        jdbcTemplate.update(
                "UPDATE jobs SET status = 'REJECTED', rejection_reason = 'Thiếu mô tả quyền lợi chi tiết' WHERE id = ?",
                jobId);

        mockMvc.perform(
                        put("/api/v1/jobs/" + jobId)
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(createPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REJECTED"))
                .andExpect(jsonPath("$.rejectionReason").value("Thiếu mô tả quyền lợi chi tiết"));

        // Re-submit clears rejectionReason and moves back to PENDING
        mockMvc.perform(
                        post("/api/v1/jobs/" + jobId + "/submit")
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.rejectionReason").doesNotExist());

        // Simulate Staff APPROVED -> Candidate sees it with createdBy=null, rejectionReason=null
        jdbcTemplate.update(
                "UPDATE jobs SET status = 'APPROVED', rejection_reason = 'Lý do nội bộ cũ' WHERE id = ?",
                jobId);
        mockMvc.perform(get("/api/v1/jobs/" + jobId).with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(jobId))
                .andExpect(jsonPath("$.createdBy").doesNotExist())
                .andExpect(jsonPath("$.rejectionReason").doesNotExist());

        // Editing APPROVED skills with NO required=true fails 400 and leaves job APPROVED
        mockMvc.perform(
                        put("/api/v1/jobs/" + jobId + "/skills")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "[{\"skillId\": 1, \"required\": false, \"minScore\": 70}]"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        assertEquals(
                "APPROVED",
                jdbcTemplate.queryForObject(
                        "SELECT status FROM jobs WHERE id = ?", String.class, jobId));

        // Valid PUT /jobs/{jobId} on APPROVED transitions to PENDING & clears rejectionReason
        mockMvc.perform(
                        put("/api/v1/jobs/" + jobId)
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(createPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.rejectionReason").doesNotExist());

        // Close succeeds, second close returns 409 CONFLICT
        mockMvc.perform(
                        post("/api/v1/jobs/" + jobId + "/close")
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CLOSED"));
        mockMvc.perform(
                        post("/api/v1/jobs/" + jobId + "/close")
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));
    }

    @Test
    @DisplayName(
            "INTERNSHIP JD requires preferredBatch & durationWeeks > 0 and validates VN deadline")
    void internshipValidationAndVietnamDeadlineBoundary() throws Exception {
        String missingBatch =
                """
                {
                  "title": "Thực tập sinh Java IOC",
                  "type": "INTERNSHIP",
                  "durationWeeks": 12,
                  "quantity": 5,
                  "deadline": "2026-12-10T23:59:59+07:00"
                }
                """;
        mockMvc.perform(
                        post("/api/v1/jobs")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(missingBatch))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // BASE_INSTANT is 2026-11-26T00:30:00+07:00; 2026-11-25T23:59:59+07:00 is past VN date ->
        // 400
        String pastVnDeadline =
                """
                {
                  "title": "Thực tập sinh Java IOC",
                  "type": "INTERNSHIP",
                  "preferredBatch": "IOC-JB-2026-12",
                  "durationWeeks": 12,
                  "quantity": 5,
                  "deadline": "2026-11-25T23:59:59+07:00"
                }
                """;
        mockMvc.perform(
                        post("/api/v1/jobs")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(pastVnDeadline))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Same VN date 2026-11-26 later than 00:30+07 succeeds -> 201
        String validTodayVnDeadline =
                """
                {
                  "title": "Thực tập sinh Java IOC",
                  "type": "INTERNSHIP",
                  "preferredBatch": "IOC-JB-2026-12",
                  "durationWeeks": 12,
                  "quantity": 5,
                  "deadline": "2026-11-26T17:00:00+07:00"
                }
                """;
        mockMvc.perform(
                        post("/api/v1/jobs")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(validTodayVnDeadline))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("INTERNSHIP"))
                .andExpect(jsonPath("$.preferredBatch").value("IOC-JB-2026-12"))
                .andExpect(jsonPath("$.durationWeeks").value(12));
    }

    @Test
    @DisplayName(
            "RBAC & Anti-IDOR: non-HR gets 403, unassigned HR gets 404, cross-company HR gets byte-identical 404, jobId <= 0 returns 400 on mutations and 404 on GET")
    void rbacAntiIdorAndInvalidIds() throws Exception {
        for (String nonHr :
                new String[] {
                    "candidate1@rikkeijobs.test",
                    "mentor1@rikkeijobs.test",
                    "staff1@rikkeijobs.test",
                    "admin1@rikkeijobs.test"
                }) {
            mockMvc.perform(get("/api/v1/companies/me/jobs").with(asEmail(nonHr)))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
            mockMvc.perform(
                            post("/api/v1/jobs")
                                    .with(asEmail(nonHr))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        }

        // Unassigned HR -> 404
        User orphanHr = insertTempHr("dn02-test-orphan-hr@rikkeijobs.test", null);
        mockMvc.perform(get("/api/v1/companies/me/jobs").with(asUser(orphanHr)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        // hr2 (company 2) accessing Company 1 job (11) vs missing (999999) -> byte-identical 404
        String unownedCloseBody =
                mockMvc.perform(post("/api/v1/jobs/11/close").with(asEmail("hr2@rikkeijobs.test")))
                        .andExpect(status().isNotFound())
                        .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        String missingCloseBody =
                mockMvc.perform(
                                post("/api/v1/jobs/999999/close")
                                        .with(asEmail("hr2@rikkeijobs.test")))
                        .andExpect(status().isNotFound())
                        .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertEquals(unownedCloseBody, missingCloseBody);

        // jobId <= 0 -> 400 on HR mutations, 404 on GET /api/v1/jobs/{jobId}
        mockMvc.perform(post("/api/v1/jobs/0/submit").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        mockMvc.perform(get("/api/v1/jobs/0").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    @DisplayName(
            "GET /api/v1/companies/me/jobs filters by EXPIRED/APPROVED/status and runs O(1) <= 4 SQL statements")
    void companyJobsListingFiltersAndIsO1Queries() throws Exception {
        // hr2 starts with [2 (APPROVED), 8 (APPROVED), 12 (EXPIRED)]
        mockMvc.perform(
                        get("/api/v1/companies/me/jobs")
                                .param("status", "EXPIRED")
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].id").value(12))
                .andExpect(jsonPath("$.items[0].status").value("APPROVED"))
                .andExpect(jsonPath("$.items[0].effectiveStatus").value("EXPIRED"))
                .andExpect(jsonPath("$.items[0].expired").value(true));

        mockMvc.perform(
                        get("/api/v1/companies/me/jobs")
                                .param("status", "APPROVED")
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)));

        mockMvc.perform(
                        get("/api/v1/companies/me/jobs")
                                .param("status", "BOGUS")
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Create 15 more DRAFT JDs with 3 skills each to verify O(1) statement count (<= 4 SQL)
        for (int i = 0; i < 15; i++) {
            jdbcTemplate.update(
                    "INSERT INTO jobs (id, title, company_id, company_name, location, status, deadline, type, quantity, created_at, updated_at) "
                            + "VALUES (?, ?, 2, 'FPT Software', 'Đà Nẵng', 'DRAFT', NOW() + INTERVAL '30 days', 'FULLTIME', 1, NOW(), NOW())",
                    100L + i,
                    "O1 Batch Job " + i);
            jdbcTemplate.update(
                    "INSERT INTO job_skills (job_id, skill_id, skill_code, required_level, mandatory) VALUES (?, 1, 'JAVA', 70, TRUE), (?, 2, 'OOP', 60, TRUE), (?, 5, 'SQL', 60, FALSE)",
                    100L + i,
                    100L + i,
                    100L + i);
        }

        statistics.clear();
        long beforeService = statistics.getPrepareStatementCount();
        PageResponse<CompanyJobItemDto> servicePage =
                hrJobManagementService.listCompanyJobs(
                        new UserPrincipal(5L, "hr2@rikkeijobs.test", "HR", 2L, false), null, 1, 20);
        long serviceStatements = statistics.getPrepareStatementCount() - beforeService;
        assertEquals(18, servicePage.items().size());
        assertTrue(
                serviceStatements <= 4,
                "Expected O(1) <= 4 service SQL statements for 18 jobs with skills, got "
                        + serviceStatements);

        statistics.clear();
        long before = statistics.getPrepareStatementCount();
        MvcResult pageRes =
                mockMvc.perform(
                                get("/api/v1/companies/me/jobs")
                                        .param("page", "1")
                                        .param("size", "20")
                                        .with(asEmail("hr2@rikkeijobs.test")))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.items", hasSize(18)))
                        .andExpect(jsonPath("$.totalItems").value(18))
                        .andReturn();
        long statements = statistics.getPrepareStatementCount() - before;
        assertTrue(
                statements <= 7,
                "Expected O(1) <= 7 HTTP SQL statements (auth incl. company lock check + service) for 18 jobs with skills, got "
                        + statements);

        JsonNode firstSkills =
                objectMapper
                        .readTree(pageRes.getResponse().getContentAsString())
                        .path("items")
                        .get(0)
                        .path("skills");
        assertEquals(3, firstSkills.size());
    }

    @Test
    @DisplayName(
            "Concurrent PESSIMISTIC_WRITE updates on same job serialize cleanly without lost invariants")
    void concurrentUpdateAndSubmitSerializeUnderPessimisticLock() throws Exception {
        String createPayload =
                """
                {
                  "title": "Concurrent JD",
                  "type": "FULLTIME",
                  "quantity": 1,
                  "deadline": "2026-12-31T23:59:59+07:00"
                }
                """;
        MvcResult created =
                mockMvc.perform(
                                post("/api/v1/jobs")
                                        .with(asEmail("hr2@rikkeijobs.test"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(createPayload))
                        .andExpect(status().isCreated())
                        .andReturn();
        long jobId =
                objectMapper
                        .readTree(created.getResponse().getContentAsString())
                        .path("id")
                        .asLong();

        mockMvc.perform(
                        put("/api/v1/jobs/" + jobId + "/skills")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "[{\"skillId\": 1, \"required\": true, \"minScore\": 70}]"))
                .andExpect(status().isOk());

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch startGate = new CountDownLatch(1);
        try {
            Callable<Integer> submitTask =
                    () -> {
                        startGate.await(5, TimeUnit.SECONDS);
                        return mockMvc.perform(
                                        post("/api/v1/jobs/" + jobId + "/submit")
                                                .with(asEmail("hr2@rikkeijobs.test")))
                                .andReturn()
                                .getResponse()
                                .getStatus();
                    };
            List<Future<Integer>> futures = new ArrayList<>();
            futures.add(pool.submit(submitTask));
            futures.add(pool.submit(submitTask));
            startGate.countDown();

            List<Integer> statuses = new ArrayList<>();
            for (Future<Integer> f : futures) {
                statuses.add(f.get(15, TimeUnit.SECONDS));
            }
            assertTrue(statuses.contains(200), "Exactly one submit must succeed: " + statuses);
            assertTrue(
                    statuses.contains(409), "Concurrent second submit must get 409: " + statuses);
            assertFalse(statuses.contains(500));
            assertEquals(
                    "PENDING",
                    jdbcTemplate.queryForObject(
                            "SELECT status FROM jobs WHERE id = ?", String.class, jobId));
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    @DisplayName(
            "PUT /api/v1/jobs/{id} with skills atomically updates APPROVED JD and job_skills to PENDING in 1 call")
    void atomicUpdateJobWithSkillsTransitionsApprovedToPendingInSingleCall() throws Exception {
        String createPayload =
                """
                {
                  "title": "Atomic Approved JD",
                  "position": "Backend Engineer",
                  "level": "MIDDLE",
                  "type": "FULLTIME",
                  "quantity": 2,
                  "city": "Đà Nẵng",
                  "workMode": "HYBRID",
                  "salaryMin": 18000000,
                  "salaryMax": 30000000,
                  "deadline": "2026-12-31T23:59:59+07:00"
                }
                """;
        MvcResult created =
                mockMvc.perform(
                                post("/api/v1/jobs")
                                        .with(asEmail("hr2@rikkeijobs.test"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(createPayload))
                        .andExpect(status().isCreated())
                        .andReturn();
        long jobId =
                objectMapper
                        .readTree(created.getResponse().getContentAsString())
                        .path("id")
                        .asLong();

        mockMvc.perform(
                        put("/api/v1/jobs/" + jobId + "/skills")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "[{\"skillId\": 1, \"required\": true, \"minScore\": 70}]"))
                .andExpect(status().isOk());

        jdbcTemplate.update(
                "UPDATE jobs SET status = 'APPROVED', rejection_reason = 'Lý do cũ' WHERE id = ?",
                jobId);

        // Sending 0 required=true skills inside atomic PUT must return 400 and leave APPROVED +
        // existing skill intact
        String invalidAtomicPayload =
                """
                {
                  "title": "Atomic Approved JD Updated",
                  "type": "FULLTIME",
                  "quantity": 3,
                  "deadline": "2026-12-31T23:59:59+07:00",
                  "skills": [{"skillId": 2, "required": false, "minScore": 65}]
                }
                """;
        mockMvc.perform(
                        put("/api/v1/jobs/" + jobId)
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(invalidAtomicPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        assertEquals(
                "APPROVED",
                jdbcTemplate.queryForObject(
                        "SELECT status FROM jobs WHERE id = ?", String.class, jobId));
        assertEquals(
                1,
                jdbcTemplate.queryForObject(
                        "SELECT skill_id FROM job_skills WHERE job_id = ?", Integer.class, jobId));

        // Atomic PUT with valid required skill updates both job & skills, flips APPROVED -> PENDING
        String validAtomicPayload =
                """
                {
                  "title": "Atomic Approved JD Updated",
                  "position": "Lead Backend Engineer",
                  "level": "SENIOR",
                  "type": "FULLTIME",
                  "quantity": 4,
                  "city": "Đà Nẵng",
                  "workMode": "REMOTE",
                  "salaryMin": 25000000,
                  "salaryMax": 45000000,
                  "deadline": "2026-12-31T23:59:59+07:00",
                  "skills": [
                    {"skillId": 5, "required": true, "minScore": 85},
                    {"skillId": 2, "required": false, "minScore": 60}
                  ]
                }
                """;
        mockMvc.perform(
                        put("/api/v1/jobs/" + jobId)
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(validAtomicPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Atomic Approved JD Updated"))
                .andExpect(jsonPath("$.quantity").value(4))
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.rejectionReason").doesNotExist())
                .andExpect(jsonPath("$.skills", hasSize(2)))
                .andExpect(jsonPath("$.skills[0].skillId").value(5))
                .andExpect(jsonPath("$.skills[0].minScore").value(85));

        // Subsequent PUT immediately returns 409 CONFLICT since JD is now PENDING
        mockMvc.perform(
                        put("/api/v1/jobs/" + jobId)
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(validAtomicPayload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));
    }

    private User insertTempHr(String email, Long companyId) {
        Role hrRole = roleRepository.findByName("HR").orElseThrow();
        User user = new User();
        user.setEmail(email);
        user.setFullName("DN02 Temp HR");
        user.setPasswordHash("$2a$10$dummyHashForIntegrationTest000000000000000000000000");
        user.setRole(hrRole);
        user.setCompanyId(companyId);
        user.setStatus(UserStatus.ACTIVE);
        user.setMustChangePassword(false);
        user.setLmsUserId("dn02-" + UUID.randomUUID());
        user.setCreatedAt(OffsetDateTime.now(clock));
        user.setUpdatedAt(OffsetDateTime.now(clock));
        User saved = userRepository.saveAndFlush(user);
        assertNotNull(saved.getId());
        return saved;
    }
}
