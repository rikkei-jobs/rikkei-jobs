package com.rikkei.jobs.company;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.common.dto.PageResponse;
import com.rikkei.jobs.company.dto.response.CompanyResponse;
import com.rikkei.jobs.company.service.CompanyService;
import com.rikkei.jobs.identity.MutableClock;
import com.rikkei.jobs.identity.model.PasswordResetToken;
import com.rikkei.jobs.identity.model.Role;
import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.model.UserStatus;
import com.rikkei.jobs.identity.repository.PasswordResetTokenRepository;
import com.rikkei.jobs.identity.repository.RoleRepository;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import jakarta.persistence.EntityManagerFactory;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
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
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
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
@DisplayName(
        "DN-05 Staff Company Search, Company Detail, HR Lock/Unlock & Immediate JWT Rejection Integration Tests")
class StaffCompanyHrLifecycleIntegrationTest {

    private static final Instant BASE_INSTANT = Instant.parse("2026-11-26T08:00:00Z");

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
    @Autowired private PasswordResetTokenRepository passwordResetTokenRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtService jwtService;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private CompanyService companyService;
    @Autowired private EntityManagerFactory entityManagerFactory;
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
        jdbcTemplate.update("DELETE FROM password_reset_tokens WHERE user_id > 9");
        jdbcTemplate.update("DELETE FROM users WHERE email LIKE 'dn05-test-%'");
        jdbcTemplate.update("DELETE FROM companies WHERE id > 2");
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
            "V75 schema adds locked_reason, locked_at, chk_users_locked_reason_not_blank, and idx_users_company_role_id")
    void v75SchemaColumnsConstraintsAndIndexExist() {
        Integer colCount =
                jdbcTemplate.queryForObject(
                        "SELECT count(*) FROM information_schema.columns "
                                + "WHERE table_schema = 'public' AND table_name = 'users' "
                                + "AND column_name IN ('locked_reason', 'locked_at')",
                        Integer.class);
        assertEquals(2, colCount);

        List<String> indexes =
                jdbcTemplate.queryForList(
                        "SELECT indexname FROM pg_indexes WHERE tablename = 'users'", String.class);
        assertTrue(indexes.contains("idx_users_company_role_id"));

        assertThrows(
                DataIntegrityViolationException.class,
                () -> jdbcTemplate.update("UPDATE users SET locked_reason = '   ' WHERE id = 5"));
    }

    @Test
    @DisplayName(
            "GET /api/v1/staff/companies supports name/taxCode search, status filter, O(1) hrCount & jobCount, and input validation")
    void staffCompaniesSearchFiltersAndO1BatchCounts() throws Exception {
        // Search by company name (case-insensitive)
        mockMvc.perform(
                        get("/api/v1/staff/companies")
                                .param("q", "đông dương")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].id").value(2))
                .andExpect(jsonPath("$.items[0].hrCount").value(1))
                .andExpect(jsonPath("$.items[0].jobCount").value(3));

        // Search by tax code
        mockMvc.perform(
                        get("/api/v1/staff/companies")
                                .param("q", "0109283746")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].id").value(1))
                .andExpect(jsonPath("$.items[0].hrCount").value(1))
                .andExpect(jsonPath("$.items[0].jobCount").value(5));

        // Status filter ACTIVE / LOCKED / invalid
        mockMvc.perform(
                        get("/api/v1/staff/companies")
                                .param("status", "LOCKED")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(0)));

        mockMvc.perform(
                        get("/api/v1/staff/companies")
                                .param("status", "INVALID_STATUS")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Control char \0 in q rejected with 400 instead of SQL 500
        mockMvc.perform(
                        get("/api/v1/staff/companies")
                                .param("q", "test\u0000term")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Wildcard % in q does not match arbitrary companies
        mockMvc.perform(
                        get("/api/v1/staff/companies")
                                .param("q", "%")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(0)));

        // Insert 10 extra companies and verify O(1) SQL statement count (<= 5 statements)
        for (int i = 0; i < 10; i++) {
            jdbcTemplate.update(
                    "INSERT INTO companies (name, tax_code, status, created_by, created_at, updated_at, version) "
                            + "VALUES (?, ?, 'ACTIVE', 7, NOW(), NOW(), 0)",
                    "DN05 Batch Co " + i,
                    String.format("09990000%02d", i));
        }

        statistics.clear();
        long before = statistics.getPrepareStatementCount();
        PageResponse<CompanyResponse> page =
                companyService.listCompaniesForStaff(null, null, 1, 20);
        long statements = statistics.getPrepareStatementCount() - before;
        assertEquals(12, page.items().size());
        assertTrue(
                statements <= 5,
                "Expected O(1) <= 5 SQL statements for 12 companies with batched counts, got "
                        + statements);
    }

    @Test
    @DisplayName(
            "GET /api/v1/staff/companies/{id} validates id, enforces 404/RBAC, and returns HR accounts list")
    void staffCompanyDetailReturnsHrAccountsAndEnforcesRbac() throws Exception {
        mockMvc.perform(get("/api/v1/staff/companies/0").with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(
                        get("/api/v1/staff/companies/999999")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        mockMvc.perform(get("/api/v1/staff/companies/2").with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.company.id").value(2))
                .andExpect(jsonPath("$.company.hrCount").value(1))
                .andExpect(jsonPath("$.company.jobCount").value(3))
                .andExpect(jsonPath("$.hrAccounts", hasSize(1)))
                .andExpect(jsonPath("$.hrAccounts[0].email").value("hr2@rikkeijobs.test"))
                .andExpect(jsonPath("$.hrAccounts[0].status").value("ACTIVE"));

        for (String nonStaff :
                new String[] {
                    "hr2@rikkeijobs.test",
                    "candidate1@rikkeijobs.test",
                    "mentor1@rikkeijobs.test",
                    "admin1@rikkeijobs.test"
                }) {
            mockMvc.perform(get("/api/v1/staff/companies/2").with(asEmail(nonStaff)))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
            mockMvc.perform(
                            post("/api/v1/staff/hr-accounts/5/lock")
                                    .with(asEmail(nonStaff))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"reason\": \"Test\"}"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
            mockMvc.perform(post("/api/v1/staff/hr-accounts/5/unlock").with(asEmail(nonStaff)))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        }
    }

    @Test
    @DisplayName(
            "Full lock/unlock lifecycle: blank reason 400, non-HR 404, lock rejects next JWT + login + reset-password with 401 ACCOUNT_LOCKED, unlock restores login")
    void fullHrLockAndUnlockEnforcesImmediateJwtAndAuthRejection() throws Exception {
        String disposableEmail = "dn05-test-hr@rikkeijobs.test";
        User disposableHr = insertDisposableHr(disposableEmail, "HrSecret123", 2L);
        Long hrId = disposableHr.getId();

        // Login before lock to get a real live JWT and verify /api/v1/companies/me works
        String loginBody =
                """
                {
                  "email": "dn05-test-hr@rikkeijobs.test",
                  "password": "HrSecret123"
                }
                """;
        String loginResJson =
                mockMvc.perform(
                                post("/api/v1/auth/login")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(loginBody))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        String existingJwt = objectMapper.readTree(loginResJson).path("accessToken").asText();
        assertNotNull(existingJwt);

        mockMvc.perform(
                        get("/api/v1/companies/me")
                                .header("Authorization", "Bearer " + existingJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(2));

        // Blank reason -> 400
        mockMvc.perform(
                        post("/api/v1/staff/hr-accounts/" + hrId + "/lock")
                                .with(asEmail("staff1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"reason\": \"   \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Non-HR targets (candidate 1, staff 7, admin 9) -> 404 NOT_FOUND
        for (long nonHrId : new long[] {1L, 7L, 9L, 999999L}) {
            mockMvc.perform(
                            post("/api/v1/staff/hr-accounts/" + nonHrId + "/lock")
                                    .with(asEmail("staff1@rikkeijobs.test"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"reason\": \"Không hợp lệ\"}"))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        }

        // Valid lock -> 200
        mockMvc.perform(
                        post("/api/v1/staff/hr-accounts/" + hrId + "/lock")
                                .with(asEmail("staff1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"reason\": \"Nhân sự ngừng phụ trách tuyển dụng\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(hrId))
                .andExpect(jsonPath("$.status").value("LOCKED"))
                .andExpect(jsonPath("$.lockedReason").value("Nhân sự ngừng phụ trách tuyển dụng"))
                .andExpect(jsonPath("$.lockedAt").isNotEmpty());

        // Double lock -> 409 HR_ACCOUNT_ALREADY_LOCKED
        mockMvc.perform(
                        post("/api/v1/staff/hr-accounts/" + hrId + "/lock")
                                .with(asEmail("staff1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"reason\": \"Khóa lần 2\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("HR_ACCOUNT_ALREADY_LOCKED"));

        // Immediate rejection on the very next request using the old JWT!
        mockMvc.perform(
                        get("/api/v1/companies/me")
                                .header("Authorization", "Bearer " + existingJwt))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("ACCOUNT_LOCKED"))
                .andExpect(jsonPath("$.message").value("Tài khoản đã bị khóa bởi quản trị viên."));

        // Login attempt also reports locked
        mockMvc.perform(
                        post("/api/v1/auth/login")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(loginBody))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("ACCOUNT_LOCKED"))
                .andExpect(jsonPath("$.message").value("Tài khoản đã bị khóa bởi quản trị viên."));

        // Reset password cannot bypass staff lock
        String rawResetToken = "dn05-reset-token-" + UUID.randomUUID();
        String tokenHash = sha256Hex(rawResetToken);
        PasswordResetToken resetToken =
                new PasswordResetToken(
                        disposableHr, tokenHash, OffsetDateTime.now(clock).plusHours(1));
        passwordResetTokenRepository.saveAndFlush(resetToken);

        mockMvc.perform(
                        post("/api/v1/auth/reset-password")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        """
                                        {
                                          "token": "%s",
                                          "newPassword": "NewSecret123"
                                        }
                                        """
                                                .formatted(rawResetToken)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("ACCOUNT_LOCKED"))
                .andExpect(jsonPath("$.message").value("Tài khoản đã bị khóa bởi quản trị viên."));

        // Staff company detail reflects LOCKED HR account
        mockMvc.perform(get("/api/v1/staff/companies/2").with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hrAccounts[*].email", hasItem(disposableEmail)))
                .andExpect(
                        jsonPath(
                                        "$.hrAccounts[?(@.email == '"
                                                + disposableEmail
                                                + "')].lockedReason")
                                .value(hasItem("Nhân sự ngừng phụ trách tuyển dụng")));

        // Unlock -> 200 and clears audit columns
        mockMvc.perform(
                        post("/api/v1/staff/hr-accounts/" + hrId + "/unlock")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.lockedReason").doesNotExist())
                .andExpect(jsonPath("$.lockedAt").doesNotExist());

        // Double unlock -> 409 HR_ACCOUNT_ALREADY_ACTIVE
        mockMvc.perform(
                        post("/api/v1/staff/hr-accounts/" + hrId + "/unlock")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("HR_ACCOUNT_ALREADY_ACTIVE"));

        // Re-login succeeds with 200 and token works on /api/v1/companies/me
        String reLoginJson =
                mockMvc.perform(
                                post("/api/v1/auth/login")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(loginBody))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        String newJwt = objectMapper.readTree(reLoginJson).path("accessToken").asText();
        mockMvc.perform(get("/api/v1/companies/me").header("Authorization", "Bearer " + newJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(2));
    }

    private User insertDisposableHr(String email, String rawPassword, Long companyId) {
        Role hrRole = roleRepository.findByName(Role.HR).orElseThrow();
        User hr = new User();
        hr.setEmail(email);
        hr.setFullName("DN05 Disposable HR");
        hr.setPasswordHash(passwordEncoder.encode(rawPassword));
        hr.setRole(hrRole);
        hr.setCompanyId(companyId);
        hr.setStatus(UserStatus.ACTIVE);
        hr.setMustChangePassword(false);
        hr.setCreatedAt(OffsetDateTime.now(clock));
        hr.setUpdatedAt(OffsetDateTime.now(clock));
        return userRepository.saveAndFlush(hr);
    }

    private static String sha256Hex(String rawToken) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] hash = digest.digest(rawToken.getBytes(StandardCharsets.UTF_8));
        return HexFormat.of().formatHex(hash);
    }
}
