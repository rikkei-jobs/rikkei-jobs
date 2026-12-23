package com.rikkei.jobs.recruitment;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import com.rikkei.jobs.recruitment.dto.RejectContactRequestPayload;
import com.rikkei.jobs.recruitment.model.ContactAccessLog;
import com.rikkei.jobs.recruitment.model.ContactAccessVia;
import com.rikkei.jobs.recruitment.repository.ContactAccessLogRepository;
import com.rikkei.jobs.recruitment.repository.ContactRequestRepository;
import com.rikkei.jobs.recruitment.service.ContactAccessService;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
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

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@ActiveProfiles("dev")
@DisplayName(
        "UT-03 End-to-End Contact Protection, Unlock Request Approval & Access Audit Log Tests")
class ContactProtectionIntegrationTest {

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
    @Autowired private ContactAccessService contactAccessService;
    @Autowired private ContactRequestRepository contactRequestRepository;
    @Autowired private ContactAccessLogRepository contactAccessLogRepository;
    @Autowired private JdbcTemplate jdbcTemplate;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @AfterEach
    void tearDown() {
        jdbcTemplate.update(
                "UPDATE users SET must_change_password = true WHERE email = 'hr1@rikkeijobs.test'");
        jdbcTemplate.update("DELETE FROM contact_access_logs WHERE id > 1");
        jdbcTemplate.update("DELETE FROM contact_requests WHERE id > 1");
        jdbcTemplate.update(
                "UPDATE contact_requests SET status = 'PENDING', reject_reason = NULL,"
                        + " reviewed_by = NULL, reviewed_at = NULL WHERE id = 1");
        jdbcTemplate.update("DELETE FROM applications WHERE id > 9");
        jdbcTemplate.update("DELETE FROM users WHERE id = 9301");
        jdbcTemplate.update("DELETE FROM candidate_profiles WHERE user_id = 9301");
        jdbcTemplate.update("UPDATE users SET status = 'ACTIVE' WHERE id IN (1, 2, 3)");
        jdbcTemplate.update("UPDATE companies SET status = 'ACTIVE' WHERE id IN (1, 2)");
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
            "Enforces search PII masking, 403 CONTACT_LOCKED, STAFF reject/approve, cross-company isolation, and access logging")
    void fullContactProtectionAndAuditFlow() throws Exception {
        jdbcTemplate.update(
                "UPDATE users SET must_change_password = false WHERE email = 'hr1@rikkeijobs.test'");

        // 1. HR search returns candidate2 (PUBLIC profile) with strictly masked email/phone = null
        mockMvc.perform(
                        get("/api/v1/candidates")
                                .param("q", "Trần Thị Bình")
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].userId").value(2))
                .andExpect(jsonPath("$.items[0].email").value(nullValue()))
                .andExpect(jsonPath("$.items[0].phone").value(nullValue()))
                .andExpect(jsonPath("$.items[0].canSeeContact").value(false));

        // 2. Unauthorized HR calling /contact receives 403 CONTACT_LOCKED without adding audit logs
        long logsBeforeLocked = contactAccessLogRepository.count();
        mockMvc.perform(get("/api/v1/candidates/2/contact").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("CONTACT_LOCKED"));
        assertEquals(logsBeforeLocked, contactAccessLogRepository.count());

        // 3. Candidate applied to company A (hr1) only -> hr1 sees contact (logs APPLICATION),
        // hr2 (company B) still gets 403 CONTACT_LOCKED!
        jdbcTemplate.update(
                """
                INSERT INTO users (id, email, password_hash, full_name, role_id, status, must_change_password)
                VALUES (9301, 'candidate9301@rikkeijobs.test', '$2a$10$iF1sNO/MFRBek.CSybegFe9uF2cIZyQYJhMJRRwVqpNrstfVjjS9a', 'Phạm Duy Khánh', 1, 'ACTIVE', false)
                ON CONFLICT (id) DO NOTHING
                """);
        jdbcTemplate.update(
                """
                INSERT INTO candidate_profiles (user_id, full_name, email, phone, is_public, visibility)
                VALUES (9301, 'Phạm Duy Khánh', 'candidate9301@rikkeijobs.test', '0988776655', true, 'PUBLIC')
                ON CONFLICT (user_id) DO NOTHING
                """);
        jdbcTemplate.update(
                """
                INSERT INTO applications (id, job_id, user_id, cv_id, cv_snapshot_url, cover_letter, status, version, created_at, updated_at)
                VALUES (9301, 1, 9301, 1, '/api/v1/me/applications/9301/cv-snapshot', 'Applied co 1', 'SUBMITTED', 0, NOW(), NOW())
                ON CONFLICT (id) DO NOTHING
                """);

        assertTrue(contactAccessService.canSeeContact(1L, 9301L));
        assertFalse(contactAccessService.canSeeContact(2L, 9301L));

        mockMvc.perform(get("/api/v1/candidates/9301/contact").with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("candidate9301@rikkeijobs.test"))
                .andExpect(jsonPath("$.phone").value("0988776655"))
                .andExpect(jsonPath("$.via").value("APPLICATION"));
        mockMvc.perform(get("/api/v1/candidates/9301/contact").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("CONTACT_LOCKED"));

        // 4. HR2 submits contact request on foreign job (jobId=1 owned by company 1) -> 404
        // anti-IDOR
        mockMvc.perform(
                        post("/api/v1/candidates/2/contact-requests")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"jobId\":1,\"reason\":\"Cần liên hệ trao đổi.\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        // Blank reason -> 400 VALIDATION_ERROR
        mockMvc.perform(
                        post("/api/v1/candidates/2/contact-requests")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"jobId\":2,\"reason\":\"   \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Valid request from HR2 for candidate2 on company 2's jobId=2 -> 201 PENDING
        String createdJson =
                mockMvc.perform(
                                post("/api/v1/candidates/2/contact-requests")
                                        .with(asEmail("hr2@rikkeijobs.test"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                "{\"jobId\":2,\"reason\":\"Cần trao đổi về vị trí Fresher Java tại Đà Nẵng.\"}"))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.status").value("PENDING"))
                        .andExpect(jsonPath("$.companyId").value(2))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        Long hr2RequestId =
                new com.fasterxml.jackson.databind.ObjectMapper()
                        .readTree(createdJson)
                        .path("id")
                        .asLong();

        // Duplicate PENDING request -> 409 CONFLICT
        mockMvc.perform(
                        post("/api/v1/candidates/2/contact-requests")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"jobId\":2,\"reason\":\"Gửi lại lần 2.\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));

        // 5. STAFF rejects hr2RequestId without reason -> 400, with valid reason -> REJECTED
        mockMvc.perform(
                        post("/api/v1/staff/contact-requests/{id}/reject", hr2RequestId)
                                .with(asEmail("staff1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"reason\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(
                        post("/api/v1/staff/contact-requests/{id}/reject", hr2RequestId)
                                .with(asEmail("staff1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"reason\":\"Vui lòng bổ sung chi tiết lịch trình tuyển dụng.\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REJECTED"))
                .andExpect(
                        jsonPath("$.rejectReason")
                                .value("Vui lòng bổ sung chi tiết lịch trình tuyển dụng."));

        // Re-reject or approve already-processed request -> 409 CONFLICT
        mockMvc.perform(
                        post("/api/v1/staff/contact-requests/{id}/approve", hr2RequestId)
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isConflict());

        // HR2 still cannot reveal candidate2 contact after REJECTED -> 403 CONTACT_LOCKED
        mockMvc.perform(get("/api/v1/candidates/2/contact").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("CONTACT_LOCKED"));

        // 6. HR2 re-submits after rejection & STAFF approves -> HR2 unlocks candidate2 contact
        String retryJson =
                mockMvc.perform(
                                post("/api/v1/candidates/2/contact-requests")
                                        .with(asEmail("hr2@rikkeijobs.test"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                "{\"jobId\":2,\"reason\":\"Đã cập nhật kế hoạch phỏng vấn tuần này cho dự án Java.\"}"))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.status").value("PENDING"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        Long approvedRequestId =
                new com.fasterxml.jackson.databind.ObjectMapper()
                        .readTree(retryJson)
                        .path("id")
                        .asLong();

        mockMvc.perform(
                        post("/api/v1/staff/contact-requests/{id}/approve", approvedRequestId)
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));

        // Approve does not unlock HR1's company automatically if request #1 is still PENDING
        assertFalse(contactAccessService.canSeeContact(1L, 2L));
        assertTrue(contactAccessService.canSeeContact(2L, 2L));

        // Every /contact reveal call generates 1 audit log row
        mockMvc.perform(get("/api/v1/candidates/2/contact").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("candidate2@rikkeijobs.test"))
                .andExpect(jsonPath("$.phone").value("0912345678"))
                .andExpect(jsonPath("$.via").value("APPROVED_REQUEST"));
        mockMvc.perform(get("/api/v1/candidates/2/contact").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk());

        List<ContactAccessLog> candidate2Logs =
                contactAccessLogRepository.findAll().stream()
                        .filter(log -> Long.valueOf(2L).equals(log.getUserId()))
                        .toList();
        assertEquals(2, candidate2Logs.size());
        assertTrue(
                candidate2Logs.stream()
                        .allMatch(log -> log.getVia() == ContactAccessVia.APPROVED_REQUEST));

        // 7. STAFF audits access logs with filters & CANDIDATE views own transparency logs
        mockMvc.perform(
                        get("/api/v1/staff/contact-access-logs")
                                .param("companyId", "2")
                                .param("userId", "2")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(
                        jsonPath("$.items[0].companyName")
                                .value("Công ty Cổ phần Giải pháp Số Đông Dương"));

        mockMvc.perform(
                        get("/api/v1/me/contact-access-logs")
                                .with(asEmail("candidate2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(
                        jsonPath("$.items[0].companyName")
                                .value("Công ty Cổ phần Giải pháp Số Đông Dương"));

        // Candidate1 cannot see Candidate2's contact access logs (sees only own logs from company
        // 1)
        mockMvc.perform(
                        get("/api/v1/me/contact-access-logs")
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].companyId").value(1));

        // 8. RBAC negative boundary checks
        mockMvc.perform(
                        get("/api/v1/staff/contact-requests")
                                .with(asEmail("candidate2@rikkeijobs.test")))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/me/contact-access-logs").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/candidates/2/contact").with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName(
            "Hardening: PRIVATE/REJECTED/LOCKED guards, LOCKED company 409, control chars 400, V82 CHECKs, and PESSIMISTIC_WRITE race")
    void enforcesHardeningChecksAndConcurrencyLock() throws Exception {
        // 1. V82 schema CHECK constraints reject invalid status / blank reject_reason / invalid via
        assertThrows(
                DataIntegrityViolationException.class,
                () ->
                        jdbcTemplate.update(
                                "INSERT INTO contact_requests (company_id, user_id, job_id, requested_by, reason, status) "
                                        + "VALUES (2, 2, 2, 5, 'Valid', 'INVALID')"));
        assertThrows(
                DataIntegrityViolationException.class,
                () ->
                        jdbcTemplate.update(
                                "INSERT INTO contact_requests (company_id, user_id, job_id, requested_by, reason, status, reject_reason) "
                                        + "VALUES (2, 2, 2, 5, 'Valid', 'REJECTED', '   ')"));
        assertThrows(
                DataIntegrityViolationException.class,
                () ->
                        jdbcTemplate.update(
                                "INSERT INTO contact_access_logs (company_id, hr_id, user_id, via) "
                                        + "VALUES (2, 5, 2, 'UNKNOWN')"));

        // 2. PRIVATE / REJECTED without prior application -> 404; already applied -> 409
        mockMvc.perform(
                        post("/api/v1/candidates/3/contact-requests")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"jobId\":2,\"reason\":\"Xin mở liên hệ.\"}"))
                .andExpect(status().isNotFound());
        jdbcTemplate.update(
                "UPDATE users SET must_change_password = false WHERE email = 'hr1@rikkeijobs.test'");
        // candidate1 (PRIVATE) already applied to company 1's job 1 -> 409
        mockMvc.perform(
                        post("/api/v1/candidates/1/contact-requests")
                                .with(asEmail("hr1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"jobId\":1,\"reason\":\"Xin mở liên hệ.\"}"))
                .andExpect(status().isConflict());

        // 3. LOCKED candidate -> excluded from search and 404 on detail / create / reveal
        jdbcTemplate.update("UPDATE users SET status = 'LOCKED' WHERE id = 2");
        mockMvc.perform(
                        get("/api/v1/candidates")
                                .param("q", "Trần Thị Bình")
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(0)));
        mockMvc.perform(get("/api/v1/candidates/2").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isNotFound());
        mockMvc.perform(
                        post("/api/v1/candidates/2/contact-requests")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"jobId\":2,\"reason\":\"Xin mở liên hệ.\"}"))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/candidates/2/contact").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isNotFound());
        jdbcTemplate.update("UPDATE users SET status = 'ACTIVE' WHERE id = 2");

        // 4. LOCKED company -> its HR is rejected with 401 ACCOUNT_LOCKED (DN-07)
        jdbcTemplate.update("UPDATE companies SET status = 'LOCKED' WHERE id = 2");
        mockMvc.perform(
                        post("/api/v1/candidates/2/contact-requests")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"jobId\":2,\"reason\":\"Xin mở liên hệ.\"}"))
                .andExpect(status().isUnauthorized());
        jdbcTemplate.update("UPDATE companies SET status = 'ACTIVE' WHERE id = 2");

        // 5. Control chars \u0000 rejected with 400 + negative staff log IDs rejected with 400
        mockMvc.perform(
                        get("/api/v1/candidates")
                                .param("q", "Java\u0000")
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        mockMvc.perform(
                        post("/api/v1/candidates/2/contact-requests")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"jobId\":2,\"reason\":\"Xin mở\\u0000liên hệ.\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        mockMvc.perform(
                        post("/api/v1/staff/contact-requests/1/reject")
                                .with(asEmail("staff1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"reason\":\"Từ chối\\u0000không hợp lệ.\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        mockMvc.perform(
                        get("/api/v1/staff/contact-access-logs")
                                .param("companyId", "0")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        mockMvc.perform(
                        get("/api/v1/staff/contact-access-logs")
                                .param("userId", "-5")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // 6. Concurrent approve vs reject on PENDING request #1 using PESSIMISTIC_WRITE
        User staffUser = userRepository.findByEmail("staff1@rikkeijobs.test").orElseThrow();
        var staffPrincipal =
                new com.rikkei.jobs.identity.UserPrincipal(
                        staffUser.getId(), staffUser.getEmail(), "STAFF", null, false);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);
        Callable<String> approveTask =
                () -> {
                    ready.countDown();
                    go.await(5, TimeUnit.SECONDS);
                    try {
                        contactAccessService.approveContactRequest(1L, staffPrincipal);
                        return "APPROVED";
                    } catch (com.rikkei.jobs.common.exception.ConflictException ex) {
                        return "CONFLICT";
                    }
                };
        Callable<String> rejectTask =
                () -> {
                    ready.countDown();
                    go.await(5, TimeUnit.SECONDS);
                    try {
                        contactAccessService.rejectContactRequest(
                                1L,
                                staffPrincipal,
                                new RejectContactRequestPayload("Lý do cạnh tranh"));
                        return "REJECTED";
                    } catch (com.rikkei.jobs.common.exception.ConflictException ex) {
                        return "CONFLICT";
                    }
                };
        Future<String> f1 = executor.submit(approveTask);
        Future<String> f2 = executor.submit(rejectTask);
        assertTrue(ready.await(5, TimeUnit.SECONDS));
        go.countDown();
        String r1 = f1.get(10, TimeUnit.SECONDS);
        String r2 = f2.get(10, TimeUnit.SECONDS);
        executor.shutdown();
        executor.awaitTermination(5, TimeUnit.SECONDS);
        assertTrue(
                ("APPROVED".equals(r1) && "CONFLICT".equals(r2))
                        || ("CONFLICT".equals(r1) && "REJECTED".equals(r2)),
                "Exactly one concurrent review must win while the other hits 409 CONFLICT: "
                        + r1
                        + ", "
                        + r2);
    }

    private static void assertThrows(
            Class<? extends Throwable> expectedType,
            org.junit.jupiter.api.function.Executable executable) {
        org.junit.jupiter.api.Assertions.assertThrows(expectedType, executable);
    }
}
