package com.rikkei.jobs.recruitment.controller;

import static org.awaitility.Awaitility.await;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rikkei.jobs.company.dto.JobSkillsChangedEvent;
import com.rikkei.jobs.identity.model.Role;
import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.model.UserStatus;
import com.rikkei.jobs.identity.repository.RoleRepository;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import com.rikkei.jobs.recruitment.model.JobInvitationStatus;
import com.rikkei.jobs.recruitment.repository.JobInvitationRepository;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.Properties;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@ActiveProfiles("dev")
@DisplayName(
        "DN-03 HR JD Pipeline Summary, Candidate Sourcing, Shortlist, Invitations & Hs04CvPort Integration Tests")
class HrJobSourcingControllerIntegrationTest {

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @MockitoBean private JavaMailSender javaMailSender;

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private RoleRepository roleRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtService jwtService;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private ApplicationEventPublisher eventPublisher;
    @Autowired private TransactionTemplate transactionTemplate;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JobInvitationRepository jobInvitationRepository;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        reset(javaMailSender);
        when(javaMailSender.createMimeMessage())
                .thenAnswer(inv -> new MimeMessage(Session.getInstance(new Properties())));
        jdbcTemplate.update(
                "UPDATE users SET must_change_password = false WHERE email = 'hr1@rikkeijobs.test'");
        cleanTransientRows();
    }

    @AfterEach
    void tearDown() {
        cleanTransientRows();
        jdbcTemplate.update("UPDATE companies SET status = 'ACTIVE' WHERE id IN (1, 2)");
        jdbcTemplate.update(
                "UPDATE candidate_profiles SET is_public = true, visibility = 'PUBLIC' WHERE user_id = 2");
        jdbcTemplate.update(
                "UPDATE users SET must_change_password = true WHERE email = 'hr1@rikkeijobs.test'");
    }

    private void cleanTransientRows() {
        jdbcTemplate.update("DELETE FROM shortlists");
        jdbcTemplate.update("DELETE FROM match_scores");
        jdbcTemplate.update("DELETE FROM job_invitations");
        jdbcTemplate.update("DELETE FROM contact_requests WHERE id > 1");
        jdbcTemplate.update(
                "UPDATE contact_requests SET status = 'PENDING', reject_reason = NULL,"
                        + " reviewed_by = NULL, reviewed_at = NULL WHERE id = 1");
        jdbcTemplate.update("DELETE FROM application_status_history WHERE application_id > 9");
        jdbcTemplate.update("DELETE FROM application_cv_snapshots WHERE application_id > 9");
        jdbcTemplate.update("DELETE FROM applications WHERE id > 9");
        jdbcTemplate.update(
                "DELETE FROM skill_evidences WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'dn03-%')");
        jdbcTemplate.update(
                "DELETE FROM skill_scores WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'dn03-%')");
        jdbcTemplate.update(
                "DELETE FROM candidate_profiles WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'dn03-%')");
        jdbcTemplate.update("DELETE FROM users WHERE email LIKE 'dn03-%'");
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
    @DisplayName("V79 creates shortlists and job_invitations with unique and CHECK constraints")
    void testV79ConstraintsEnforced() {
        jdbcTemplate.update(
                "INSERT INTO shortlists (job_id, user_id, note, created_by) VALUES (1, 2, 'Note 1', 4)");
        assertThrows(
                DataIntegrityViolationException.class,
                () ->
                        jdbcTemplate.update(
                                "INSERT INTO shortlists (job_id, user_id, note, created_by) VALUES (1, 2, 'Dup', 4)"));

        jdbcTemplate.update(
                "INSERT INTO job_invitations (job_id, user_id, message, status, created_by) VALUES (1, 2, 'Invite', 'SENT', 4)");
        assertThrows(
                DataIntegrityViolationException.class,
                () ->
                        jdbcTemplate.update(
                                "INSERT INTO job_invitations (job_id, user_id, message, status, created_by) VALUES (1, 2, 'Dup', 'SENT', 4)"));
        assertThrows(
                DataIntegrityViolationException.class,
                () ->
                        jdbcTemplate.update(
                                "INSERT INTO job_invitations (job_id, user_id, message, status, created_by) VALUES (13, 2, 'Bad', 'INVALID', 4)"));
    }

    @Test
    @DisplayName(
            "GET /api/v1/companies/me/jobs/summary returns O(1) per-status pipeline & shortlist counts scoped to HR company")
    void testCompanyJobsSummary() throws Exception {
        jdbcTemplate.update(
                "INSERT INTO shortlists (job_id, user_id, note, created_by) VALUES (1, 2, 'Top Java', 4)");

        mockMvc.perform(
                        get("/api/v1/companies/me/jobs/summary")
                                .with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.items[?(@.id == 1)].statusCounts.interview").value(hasItem(1)))
                .andExpect(jsonPath("$.items[?(@.id == 1)].totalApplications").value(hasItem(1)))
                .andExpect(jsonPath("$.items[?(@.id == 1)].shortlistCount").value(hasItem(1)))
                // Job 6 only has WITHDRAWN app 7 -> excluded from 6 pipeline statuses
                .andExpect(jsonPath("$.items[?(@.id == 6)].totalApplications").value(hasItem(0)))
                .andExpect(jsonPath("$.items[?(@.id == 2)]").value(hasSize(0)));

        mockMvc.perform(
                        get("/api/v1/companies/me/jobs/summary?status=DRAFT")
                                .with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].id").value(hasItem(11)))
                .andExpect(jsonPath("$.items[?(@.id == 1)]").value(hasSize(0)));

        mockMvc.perform(
                        get("/api/v1/companies/me/jobs/summary")
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.items[?(@.id == 2)].statusCounts.submitted").value(hasItem(1)))
                .andExpect(
                        jsonPath("$.items[?(@.id == 8)].statusCounts.screening").value(hasItem(1)))
                .andExpect(jsonPath("$.items[?(@.id == 1)]").value(hasSize(0)));
    }

    @Test
    @DisplayName(
            "GET /api/v1/jobs/{id}/candidates returns only ACTIVE PUBLIC profiles, sorts score DESC, filters minScore/skillIds, and omits all PII")
    void testSearchCandidatesForJobPrivacyFiltersAndZeroPii() throws Exception {
        User tempPublic =
                createCandidate(
                        "dn03-public-" + UUID.randomUUID() + "@rikkeijobs.test",
                        "Temp Public",
                        UserStatus.ACTIVE,
                        true,
                        "PUBLIC");
        User tempLocked =
                createCandidate(
                        "dn03-locked-" + UUID.randomUUID() + "@rikkeijobs.test",
                        "Temp Locked",
                        UserStatus.LOCKED,
                        true,
                        "PUBLIC");
        seedVerifiedSkill(tempPublic.getId(), "JAVA", 99);
        seedVerifiedSkill(tempPublic.getId(), "SPRING_BOOT", 95);
        seedVerifiedSkill(tempPublic.getId(), "SQL", 90);
        seedVerifiedSkill(tempPublic.getId(), "REST_API", 90);
        seedVerifiedSkill(tempPublic.getId(), "DOCKER", 90);
        seedVerifiedSkill(tempLocked.getId(), "JAVA", 100);

        MvcResult result =
                mockMvc.perform(
                                get("/api/v1/jobs/1/candidates")
                                        .with(asEmail("hr1@rikkeijobs.test")))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.items[*].userId").value(hasItem(2)))
                        .andExpect(
                                jsonPath("$.items[*].userId")
                                        .value(hasItem(tempPublic.getId().intValue())))
                        .andExpect(
                                jsonPath("$.items[?(@.userId == 1)]").value(hasSize(0))) // PRIVATE
                        .andExpect(
                                jsonPath("$.items[?(@.userId == 3)]").value(hasSize(0))) // REJECTED
                        .andExpect(
                                jsonPath("$.items[?(@.userId == " + tempLocked.getId() + ")]")
                                        .value(hasSize(0)))
                        // UT-03 + DN-03 unified contact state for company 1 (candidate2 has V83
                        // PENDING)
                        .andExpect(
                                jsonPath("$.items[?(@.userId == 2)].canSeeContact")
                                        .value(hasItem(false)))
                        .andExpect(
                                jsonPath("$.items[?(@.userId == 2)].latestContactRequest.status")
                                        .value(hasItem("PENDING")))
                        .andReturn();

        String rawJson = result.getResponse().getContentAsString();
        assertFalse(rawJson.contains("\"email\""));
        assertFalse(rawJson.contains("\"phone\""));
        assertFalse(rawJson.contains("\"dob\""));
        assertFalse(rawJson.contains("\"address\""));
        assertFalse(rawJson.contains("candidate2@rikkeijobs.test"));
        assertFalse(rawJson.contains(tempPublic.getEmail()));

        JsonNode items = objectMapper.readTree(rawJson).get("items");
        assertTrue(items.size() >= 2);
        assertEquals(tempPublic.getId().longValue(), items.get(0).get("userId").asLong());
        assertTrue(
                items.get(0).get("matchScore").asInt() >= items.get(1).get("matchScore").asInt());

        Integer javaSkillId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM skills WHERE code = 'JAVA'", Integer.class);
        assertNotNull(javaSkillId);

        mockMvc.perform(
                        get("/api/v1/jobs/1/candidates?minScore=90&skillIds=" + javaSkillId)
                                .with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].userId").value(tempPublic.getId().intValue()));

        // Cross-company HR -> 404 anti-IDOR; invalid query params -> 400
        mockMvc.perform(get("/api/v1/jobs/1/candidates").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isNotFound());
        mockMvc.perform(
                        get("/api/v1/jobs/1/candidates?minScore=101")
                                .with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName(
            "Shortlist CRUD enforces HS-05 PUBLIC visibility, cross-company 404, note updates, and zero PII")
    void testShortlistLifecycle() throws Exception {
        mockMvc.perform(
                        post("/api/v1/jobs/1/shortlist/2")
                                .with(asEmail("hr1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"note\":\"Phu hop vi tri Backend\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.note").value("Phu hop vi tri Backend"));

        mockMvc.perform(
                        post("/api/v1/jobs/1/shortlist/2")
                                .with(asEmail("hr1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"note\":\"Cap nhat ghi chu\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.note").value("Cap nhat ghi chu"));

        MvcResult listResult =
                mockMvc.perform(
                                get("/api/v1/jobs/1/shortlist")
                                        .with(asEmail("hr1@rikkeijobs.test")))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$", hasSize(1)))
                        .andExpect(jsonPath("$[0].userId").value(2))
                        .andExpect(jsonPath("$[0].note").value("Cap nhat ghi chu"))
                        .andExpect(jsonPath("$[0].canSeeContact").value(false))
                        .andExpect(jsonPath("$[0].accessVia").value(nullValue()))
                        .andExpect(jsonPath("$[0].latestContactRequest.status").value("PENDING"))
                        .andReturn();
        assertFalse(listResult.getResponse().getContentAsString().contains("\"email\""));

        // STAFF approves V83 contact_request #1 -> shortlist & sourcing show canSeeContact=true
        // with zero PII
        jdbcTemplate.update(
                "UPDATE contact_requests SET status = 'APPROVED', reviewed_by = 7, reviewed_at = NOW() WHERE id = 1");
        MvcResult unlockedShortlist =
                mockMvc.perform(
                                get("/api/v1/jobs/1/shortlist")
                                        .with(asEmail("hr1@rikkeijobs.test")))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$", hasSize(1)))
                        .andExpect(jsonPath("$[0].canSeeContact").value(true))
                        .andExpect(jsonPath("$[0].accessVia").value("APPROVED_REQUEST"))
                        .andExpect(jsonPath("$[0].latestContactRequest.status").value("APPROVED"))
                        .andReturn();
        String unlockedRaw = unlockedShortlist.getResponse().getContentAsString();
        assertFalse(unlockedRaw.contains("\"email\""));
        assertFalse(unlockedRaw.contains("\"phone\""));

        // Candidate withdraws PUBLIC consent -> shortlist read hides candidate
        jdbcTemplate.update(
                "UPDATE candidate_profiles SET is_public = false, visibility = 'PRIVATE' WHERE user_id = 2");
        mockMvc.perform(get("/api/v1/jobs/1/shortlist").with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));

        // Private / rejected candidates or cross-company jobs -> 404
        mockMvc.perform(
                        post("/api/v1/jobs/1/shortlist/1")
                                .with(asEmail("hr1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"note\":\"Private\"}"))
                .andExpect(status().isNotFound());
        mockMvc.perform(
                        post("/api/v1/jobs/1/shortlist/3")
                                .with(asEmail("hr1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"note\":\"Rejected\"}"))
                .andExpect(status().isNotFound());
        mockMvc.perform(
                        post("/api/v1/jobs/2/shortlist/2")
                                .with(asEmail("hr1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"note\":\"Cross\"}"))
                .andExpect(status().isNotFound());

        mockMvc.perform(delete("/api/v1/jobs/1/shortlist/2").with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isNoContent());
        mockMvc.perform(delete("/api/v1/jobs/1/shortlist/2").with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName(
            "Invite sends async email, blocks duplicates/DRAFT/EXPIRED/locked company with 409, and transitions SENT->APPLIED via real Hs04CvPort while preserving DECLINED")
    void testInviteCandidateEmailDeclineAndApplyLifecycle() throws Exception {
        // 1. Non-eligible statuses -> 409
        mockMvc.perform(
                        post("/api/v1/jobs/11/invite/2")
                                .with(asEmail("hr1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"message\":\"Moi ung tuyen DRAFT\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("JOB_NOT_ELIGIBLE"));

        mockMvc.perform(
                        post("/api/v1/jobs/12/invite/2")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"message\":\"Moi ung tuyen EXPIRED\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("JOB_NOT_ELIGIBLE"));

        jdbcTemplate.update("UPDATE companies SET status = 'LOCKED' WHERE id = 1");
        mockMvc.perform(
                        post("/api/v1/jobs/1/invite/2")
                                .with(asEmail("hr1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"message\":\"Cong ty bi khoa\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("ACCOUNT_LOCKED"));
        jdbcTemplate.update("UPDATE companies SET status = 'ACTIVE' WHERE id = 1");

        // 2. Invite candidate2 on job 1 -> 201 CREATED + async email
        MvcResult inv1Res =
                mockMvc.perform(
                                post("/api/v1/jobs/1/invite/2")
                                        .with(asEmail("hr1@rikkeijobs.test"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"message\":\"RikkeiSoft moi ban ung tuyen!\"}"))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.jobId").value(1))
                        .andExpect(jsonPath("$.userId").value(2))
                        .andExpect(jsonPath("$.status").value("SENT"))
                        .andReturn();
        long inv1Id =
                objectMapper
                        .readTree(inv1Res.getResponse().getContentAsString())
                        .get("id")
                        .asLong();

        await().atMost(Duration.ofSeconds(5))
                .untilAsserted(
                        () -> {
                            ArgumentCaptor<MimeMessage> mailCaptor =
                                    ArgumentCaptor.forClass(MimeMessage.class);
                            verify(javaMailSender, times(1)).send(mailCaptor.capture());
                            MimeMessage sent = mailCaptor.getValue();
                            assertEquals(
                                    "candidate2@rikkeijobs.test",
                                    sent.getAllRecipients()[0].toString());
                            assertTrue(sent.getSubject().contains("Lời mời ứng tuyển"));
                        });

        // 3. Duplicate invite -> 409 DUPLICATE_JOB_INVITATION
        mockMvc.perform(
                        post("/api/v1/jobs/1/invite/2")
                                .with(asEmail("hr1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"message\":\"Moi lan 2\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DUPLICATE_JOB_INVITATION"));

        // 4. Candidate2 views invitations; candidate1 cannot decline candidate2's invitation (404)
        mockMvc.perform(get("/api/v1/me/invitations").with(asEmail("candidate2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value(inv1Id))
                .andExpect(jsonPath("$[0].jobEligibleToApply").value(true))
                .andExpect(jsonPath("$[0].status").value("SENT"));

        mockMvc.perform(
                        post("/api/v1/me/invitations/{id}/decline", inv1Id)
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isNotFound());

        Long cand1CvId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM cvs WHERE public_token = 'hs04-dev-cand1-backend-token-01'",
                        Long.class);
        Long cand2CvId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM cvs WHERE public_token = 'hs04-dev-cand2-react-token-03'",
                        Long.class);

        // 5. Real Hs04CvPort anti-IDOR: candidate2 using candidate1's cvId -> 404
        mockMvc.perform(
                        post("/api/v1/jobs/1/apply")
                                .with(asEmail("candidate2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"cvId\":"
                                                + cand1CvId
                                                + ",\"coverLetter\":\"Foreign CV\"}"))
                .andExpect(status().isNotFound());

        // 6. Real Hs04CvPort owned CV: candidate2 applies with owned CV -> 201 and SENT -> APPLIED
        mockMvc.perform(
                        post("/api/v1/jobs/1/apply")
                                .with(asEmail("candidate2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"cvId\":"
                                                + cand2CvId
                                                + ",\"coverLetter\":\"Ung tuyen qua loi moi\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("SUBMITTED"));

        assertEquals(
                JobInvitationStatus.APPLIED,
                jobInvitationRepository.findById(inv1Id).orElseThrow().getStatus());

        // Cannot decline after APPLIED -> 409
        mockMvc.perform(
                        post("/api/v1/me/invitations/{id}/decline", inv1Id)
                                .with(asEmail("candidate2@rikkeijobs.test")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INVITATION_STATE_CONFLICT"));

        // 7. Invite on job 13 -> decline -> stays DECLINED even if candidate2 later applies
        // directly
        MvcResult inv2Res =
                mockMvc.perform(
                                post("/api/v1/jobs/13/invite/2")
                                        .with(asEmail("hr1@rikkeijobs.test"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"message\":\"Moi job 13\"}"))
                        .andExpect(status().isCreated())
                        .andReturn();
        long inv2Id =
                objectMapper
                        .readTree(inv2Res.getResponse().getContentAsString())
                        .get("id")
                        .asLong();

        mockMvc.perform(
                        post("/api/v1/me/invitations/{id}/decline", inv2Id)
                                .with(asEmail("candidate2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DECLINED"));

        mockMvc.perform(
                        post("/api/v1/me/invitations/{id}/decline", inv2Id)
                                .with(asEmail("candidate2@rikkeijobs.test")))
                .andExpect(status().isConflict());

        mockMvc.perform(
                        post("/api/v1/jobs/13/apply")
                                .with(asEmail("candidate2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"cvId\":"
                                                + cand2CvId
                                                + ",\"coverLetter\":\"Apply truc tiep\"}"))
                .andExpect(status().isCreated());

        assertEquals(
                JobInvitationStatus.DECLINED,
                jobInvitationRepository.findById(inv2Id).orElseThrow().getStatus());
    }

    @Test
    @DisplayName("DN-03 routes enforce 401 unauthenticated and 403 wrong role")
    void testRbacEnforcement() throws Exception {
        mockMvc.perform(get("/api/v1/companies/me/jobs/summary"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/me/invitations")).andExpect(status().isUnauthorized());

        mockMvc.perform(
                        get("/api/v1/companies/me/jobs/summary")
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isForbidden());
        mockMvc.perform(
                        get("/api/v1/jobs/1/candidates")
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isForbidden());
        mockMvc.perform(
                        post("/api/v1/jobs/1/shortlist/2")
                                .with(asEmail("staff1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"note\":\"No\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/me/invitations").with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isForbidden());
        mockMvc.perform(
                        post("/api/v1/me/invitations/1/decline")
                                .with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isForbidden());
    }

    private User createCandidate(
            String email, String fullName, UserStatus status, boolean isPublic, String visibility) {
        Role role = roleRepository.findByName(Role.CANDIDATE).orElseThrow();
        OffsetDateTime now = OffsetDateTime.now();
        User user = new User(email, passwordEncoder.encode("Pass#123"), fullName, null, role, null);
        user.setMustChangePassword(false);
        user.setStatus(status);
        user.setCreatedAt(now);
        user.setUpdatedAt(now);
        User saved = userRepository.saveAndFlush(user);
        jdbcTemplate.update(
                "INSERT INTO candidate_profiles (user_id, headline, class_code, course_name, is_public, visibility) VALUES (?, ?, 'KS25-CNTT', 'Java Backend', ?, ?)",
                saved.getId(),
                "Engineer " + fullName,
                isPublic,
                visibility);
        return saved;
    }

    @Test
    @DisplayName("NT-16: search caches match scores and recomputes only after JD skills change")
    void testSearchUsesMatchCacheAndRecomputesAfterSkillChange() throws Exception {
        String url = "/api/v1/jobs/1/candidates?size=50";
        String first =
                mockMvc.perform(get(url).with(asEmail("hr1@rikkeijobs.test")))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        int total = objectMapper.readTree(first).get("totalItems").asInt();
        assertEquals(
                total,
                jdbcTemplate.queryForObject(
                        "SELECT COUNT(*) FROM match_scores WHERE job_id = 1 AND stale = FALSE",
                        Integer.class));

        // A poisoned cached score is served as is until something marks the row stale.
        jdbcTemplate.update("UPDATE match_scores SET score = 1 WHERE job_id = 1");
        mockMvc.perform(get(url).with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(jsonPath("$.items[0].matchScore").value(1));

        transactionTemplate.executeWithoutResult(
                status -> eventPublisher.publishEvent(new JobSkillsChangedEvent(1L)));
        String recomputed =
                mockMvc.perform(get(url).with(asEmail("hr1@rikkeijobs.test")))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertEquals(
                objectMapper.readTree(first).get("items").get(0).get("matchScore").asInt(),
                objectMapper.readTree(recomputed).get("items").get(0).get("matchScore").asInt());

        mockMvc.perform(
                        get("/api/v1/jobs/1/candidates?size=51")
                                .with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isBadRequest());
    }

    private void seedVerifiedSkill(Long userId, String skillCode, int score) {
        Integer skillId =
                jdbcTemplate.queryForObject(
                        "SELECT id FROM skills WHERE code = ?", Integer.class, skillCode);
        assertNotNull(skillId);
        jdbcTemplate.update(
                "INSERT INTO skill_scores (user_id, skill_id, verified_score, self_score) VALUES (?, ?, ?, NULL)",
                userId,
                skillId,
                BigDecimal.valueOf(score));
    }
}
