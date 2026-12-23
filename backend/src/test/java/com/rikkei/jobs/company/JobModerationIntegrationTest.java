package com.rikkei.jobs.company;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rikkei.jobs.company.service.JobExpiryJob;
import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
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
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest(properties = {"app.sync.on-open-enabled=false", "app.sync.nightly-cron=-"})
@Testcontainers
@ActiveProfiles("dev")
@DisplayName("DN-07 JD moderation and company lock integration tests")
class JobModerationIntegrationTest {

    private static final long CANDIDATE = 1L;
    private static final long STAFF = 7L;
    private static final long COMPANY = 1L;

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
    @Autowired private JobExpiryJob jobExpiryJob;

    private MockMvc mockMvc;
    private long jobId;
    private long hrId;
    private Boolean mustChangePassword;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        hrId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM users WHERE email = 'hr1@rikkeijobs.test'", Long.class);
        // The dev seed forces hr1 to change the password first, which would mask the outcomes.
        mustChangePassword =
                jdbcTemplate.queryForObject(
                        "SELECT must_change_password FROM users WHERE id = ?", Boolean.class, hrId);
        jdbcTemplate.update("UPDATE users SET must_change_password = FALSE WHERE id = ?", hrId);
        jobId = insertJob("PENDING", "45 days");
    }

    @AfterEach
    void tearDown() {
        jdbcTemplate.update("DELETE FROM company_actions");
        jdbcTemplate.update(
                "DELETE FROM job_skills WHERE job_id IN (SELECT id FROM jobs WHERE title LIKE"
                        + " 'DN07-T %')");
        jdbcTemplate.update("DELETE FROM jobs WHERE title LIKE 'DN07-T %'");
        jdbcTemplate.update("UPDATE companies SET status = 'ACTIVE' WHERE id = ?", COMPANY);
        jdbcTemplate.update(
                "UPDATE users SET must_change_password = ? WHERE id = ?", mustChangePassword, hrId);
    }

    private long insertJob(String status, String deadlineFromNow) {
        long id =
                jdbcTemplate.queryForObject(
                        "INSERT INTO jobs (title, company_id, company_name, location, status,"
                                + " deadline, description, type, quantity, created_by, created_at,"
                                + " updated_at) VALUES ('DN07-T ' || ?, ?, 'Công ty A', 'Hà Nội',"
                                + " ?, NOW() + CAST(? AS INTERVAL), 'Mô tả', 'FULLTIME', 1, ?,"
                                + " NOW(), NOW()) RETURNING id",
                        Long.class,
                        status,
                        COMPANY,
                        status,
                        deadlineFromNow,
                        hrId);
        jdbcTemplate.update(
                "INSERT INTO job_skills (job_id, skill_id, skill_code, required_level, mandatory)"
                        + " SELECT ?, id, code, 60, TRUE FROM skills WHERE code = 'JAVA'",
                id);
        return id;
    }

    private String bearer(long userId) {
        User user = userRepository.findById(userId).orElseThrow();
        return "Bearer " + jwtService.generateToken(user);
    }

    private String statusOf(long id) {
        return jdbcTemplate.queryForObject(
                "SELECT status FROM jobs WHERE id = ?", String.class, id);
    }

    private void expectPublicStatus(long id, int expected) throws Exception {
        mockMvc.perform(get("/api/v1/public/jobs/{id}", id)).andExpect(status().is(expected));
    }

    private void reject(long id, String body, int expected) throws Exception {
        mockMvc.perform(
                        post("/api/v1/staff/jobs/{id}/reject", id)
                                .header("Authorization", bearer(STAFF))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(body))
                .andExpect(status().is(expected));
    }

    private void lock(int expected) throws Exception {
        mockMvc.perform(
                        post("/api/v1/staff/companies/{id}/lock", COMPANY)
                                .header("Authorization", bearer(STAFF))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"reason\":\"Vi phạm quy định\"}"))
                .andExpect(status().is(expected));
    }

    @Test
    @DisplayName("A pending JD is hidden until approval and visible afterwards")
    void approvalPublishesJob() throws Exception {
        expectPublicStatus(jobId, 404);
        mockMvc.perform(
                        get("/api/v1/staff/jobs?companyId=1&size=100")
                                .header("Authorization", bearer(STAFF)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[?(@.id == " + jobId + ")]").exists());

        mockMvc.perform(
                        post("/api/v1/staff/jobs/{id}/approve", jobId)
                                .header("Authorization", bearer(STAFF)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));

        expectPublicStatus(jobId, 200);
        assertNotNull(
                jdbcTemplate.queryForObject(
                        "SELECT reviewed_at FROM jobs WHERE id = ?", Object.class, jobId));
    }

    @Test
    @DisplayName("Rejection needs a reason, HR sees it and can resubmit")
    void rejectionRequiresReasonAndCanBeResubmitted() throws Exception {
        reject(jobId, "{}", 400);
        reject(jobId, "{\"reason\":\"   \"}", 400);
        assertEquals("PENDING", statusOf(jobId));

        reject(jobId, "{\"reason\":\"Thiếu mô tả quyền lợi\"}", 200);
        mockMvc.perform(get("/api/v1/jobs/{id}", jobId).header("Authorization", bearer(hrId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REJECTED"))
                .andExpect(jsonPath("$.rejectionReason").value("Thiếu mô tả quyền lợi"));

        mockMvc.perform(
                        post("/api/v1/jobs/{id}/submit", jobId)
                                .header("Authorization", bearer(hrId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"));
    }

    @Test
    @DisplayName("Approving a JD that is not pending is a conflict")
    void approvingDraftConflicts() throws Exception {
        long draft = insertJob("DRAFT", "45 days");
        mockMvc.perform(
                        post("/api/v1/staff/jobs/{id}/approve", draft)
                                .header("Authorization", bearer(STAFF)))
                .andExpect(status().isConflict());
        assertEquals("DRAFT", statusOf(draft));
    }

    @Test
    @DisplayName("Locking hides approved JDs and blocks HR; unlocking restores both")
    void lockAndUnlockCompany() throws Exception {
        long approved = insertJob("APPROVED", "45 days");
        String hrToken = bearer(hrId);
        expectPublicStatus(approved, 200);

        lock(204);
        expectPublicStatus(approved, 404);
        mockMvc.perform(
                        get("/api/v1/jobs/{id}", approved)
                                .header("Authorization", bearer(CANDIDATE)))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/companies/me").header("Authorization", hrToken))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("ACCOUNT_LOCKED"));
        assertEquals("APPROVED", statusOf(approved));
        lock(409);

        mockMvc.perform(
                        post("/api/v1/staff/companies/{id}/unlock", COMPANY)
                                .header("Authorization", bearer(STAFF)))
                .andExpect(status().isNoContent());
        expectPublicStatus(approved, 200);
        mockMvc.perform(get("/api/v1/companies/me").header("Authorization", hrToken))
                .andExpect(status().isOk());

        mockMvc.perform(
                        get("/api/v1/staff/companies/{id}/history", COMPANY)
                                .header("Authorization", bearer(STAFF)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].action").value("UNLOCK"))
                .andExpect(jsonPath("$.items[1].action").value("LOCK"))
                .andExpect(jsonPath("$.items[1].reason").value("Vi phạm quy định"))
                .andExpect(jsonPath("$.items[1].staffId").value((int) STAFF))
                .andExpect(jsonPath("$.items[1].staffName").isNotEmpty())
                .andExpect(jsonPath("$.items[1].createdAt").isNotEmpty());
    }

    @Test
    @DisplayName("Only STAFF may moderate")
    void nonStaffForbidden() throws Exception {
        mockMvc.perform(get("/api/v1/staff/jobs").header("Authorization", bearer(hrId)))
                .andExpect(status().isForbidden());
        mockMvc.perform(
                        post("/api/v1/staff/jobs/{id}/approve", jobId)
                                .header("Authorization", bearer(CANDIDATE)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("The daily job closes only approved JDs past their deadline")
    void expiryJobClosesExpiredApprovedJobs() {
        long expired = insertJob("APPROVED", "-1 day");
        long open = insertJob("APPROVED", "10 days");
        jobExpiryJob.closeExpiredJobs();
        assertEquals("CLOSED", statusOf(expired));
        assertEquals("APPROVED", statusOf(open));
        assertEquals("PENDING", statusOf(jobId));
    }
}
