package com.rikkei.jobs.recruitment;

import static org.awaitility.Awaitility.await;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rikkei.jobs.identity.MutableClock;
import com.rikkei.jobs.identity.model.Role;
import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.model.UserStatus;
import com.rikkei.jobs.identity.repository.RoleRepository;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.model.InterviewResult;
import com.rikkei.jobs.recruitment.model.InterviewRound;
import com.rikkei.jobs.recruitment.model.OfferStatus;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.EmploymentRecordRepository;
import com.rikkei.jobs.recruitment.repository.InterviewRoundRepository;
import com.rikkei.jobs.recruitment.repository.OfferRepository;
import com.rikkei.jobs.recruitment.scheduler.OfferExpirationScheduler;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Properties;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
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
@DisplayName("UT-07 End-to-End Offer, Expiry, Employment Record & Security Integration Tests")
class OfferFlowIntegrationTest {

    private static final Instant BASE_INSTANT = Instant.parse("2026-12-03T10:00:00Z");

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

    @MockitoBean private JavaMailSender javaMailSender;

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private RoleRepository roleRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtService jwtService;
    @Autowired private ApplicationRepository applicationRepository;
    @Autowired private InterviewRoundRepository interviewRoundRepository;
    @Autowired private OfferRepository offerRepository;
    @Autowired private EmploymentRecordRepository employmentRecordRepository;
    @Autowired private OfferExpirationScheduler offerExpirationScheduler;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private TransactionTemplate transactionTemplate;
    @Autowired private Clock clock;

    private MockMvc mockMvc;
    private User activeHrCo1;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        ((MutableClock) clock).setInstant(BASE_INSTANT);
        reset(javaMailSender);
        when(javaMailSender.createMimeMessage())
                .thenAnswer(inv -> new MimeMessage(Session.getInstance(new Properties())));

        Role hrRole = roleRepository.findByName(Role.HR).orElseThrow();
        OffsetDateTime now = OffsetDateTime.ofInstant(BASE_INSTANT, ZoneOffset.UTC);
        User hrCo1 =
                new User(
                        "ut07-hr-co1-" + UUID.randomUUID() + "@rikkeijobs.test",
                        passwordEncoder.encode("Pass#123"),
                        "HR Company 1",
                        null,
                        hrRole,
                        1L);
        hrCo1.setMustChangePassword(false);
        hrCo1.setStatus(UserStatus.ACTIVE);
        hrCo1.setCreatedAt(now);
        hrCo1.setUpdatedAt(now);
        activeHrCo1 = userRepository.saveAndFlush(hrCo1);
    }

    @AfterEach
    void tearDown() {
        ((MutableClock) clock).setInstant(BASE_INSTANT);
        jdbcTemplate.update("DELETE FROM employment_records WHERE id > 1");
        jdbcTemplate.update("DELETE FROM offers WHERE id > 2");
        jdbcTemplate.update("DELETE FROM application_status_history WHERE application_id > 7");
        jdbcTemplate.update("DELETE FROM interview_rounds WHERE application_id > 7");
        jdbcTemplate.update("DELETE FROM applications WHERE id > 7");
        if (activeHrCo1 != null && activeHrCo1.getId() != null) {
            userRepository.deleteById(activeHrCo1.getId());
            activeHrCo1 = null;
        }
    }

    private RequestPostProcessor asEmail(String email) {
        return asUser(userRepository.findByEmail(email).orElseThrow());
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
            "Full UT-07 lifecycle: 409/404/403 guards, send offer + AFTER_COMMIT mail, accept -> HIRED, confirm onboard idempotency")
    void fullAcceptAndOnboardLifecycle() throws Exception {
        // Seed App A (candidate2 -> job 8 owned by company 2 / hr2) in INTERVIEW with PASS round
        Application appA =
                applicationRepository.save(
                        new Application(
                                8L,
                                2L,
                                501L,
                                "cv-2.pdf",
                                "Interested",
                                ApplicationStatus.INTERVIEW));
        InterviewRound round =
                new InterviewRound(
                        appA.getId(), 1, "Vòng 1", "qa@company2.test", OffsetDateTime.now(clock));
        round.setResult(InterviewResult.PASS);
        interviewRoundRepository.save(round);

        // Seed App B for same candidate2 in SUBMITTED to verify other applications remain untouched
        Application otherApp =
                applicationRepository.save(
                        new Application(
                                10L, 2L, 502L, "cv-2b.pdf", null, ApplicationStatus.SUBMITTED));

        // Seed App C without PASS round (candidate2 on job 2 owned by company 2 / hr2) -> must fail
        // 409
        Application appPending =
                applicationRepository.save(
                        new Application(
                                2L, 2L, 503L, "cv-1.pdf", null, ApplicationStatus.INTERVIEW));
        InterviewRound pendingRound =
                new InterviewRound(
                        appPending.getId(),
                        1,
                        "Vòng 1",
                        "qa@company2.test",
                        OffsetDateTime.now(clock));
        pendingRound.setResult(InterviewResult.PENDING);
        interviewRoundRepository.save(pendingRound);

        String validOfferJson =
                """
                {
                  "position": "Backend Developer",
                  "salary": "24.000.000 VND / tháng",
                  "startDate": "2026-12-25",
                  "workLocation": "Đà Nẵng",
                  "note": "Thử việc 2 tháng",
                  "responseDeadline": "2026-12-10T17:00:00Z"
                }
                """;

        // 1. Sending offer when round is PENDING -> 409
        mockMvc.perform(
                        post("/api/v1/applications/{id}/offer", appPending.getId())
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(validOfferJson))
                .andExpect(status().isConflict());

        // 2. Manual UT-02 transition INTERVIEW -> OFFER -> 409 INVALID_TRANSITION
        mockMvc.perform(
                        post("/api/v1/applications/{id}/transition", appA.getId())
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"toStatus\":\"OFFER\",\"note\":\"manual\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INVALID_TRANSITION"));

        // 3. STAFF trying to send offer -> 403 FORBIDDEN; cross-company HR (company 1) -> 404 IDOR
        mockMvc.perform(
                        post("/api/v1/applications/{id}/offer", appA.getId())
                                .with(asEmail("staff1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(validOfferJson))
                .andExpect(status().isForbidden());
        mockMvc.perform(
                        post("/api/v1/applications/{id}/offer", appA.getId())
                                .with(asUser(activeHrCo1))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(validOfferJson))
                .andExpect(status().isNotFound());

        // 4. HR2 sends valid Offer on App A -> 201 CREATED, app status = OFFER, updatedAt updated
        Instant offerSentInstant = BASE_INSTANT.plus(Duration.ofMinutes(15));
        ((MutableClock) clock).setInstant(offerSentInstant);

        mockMvc.perform(
                        post("/api/v1/applications/{id}/offer", appA.getId())
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(validOfferJson))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("SENT"))
                .andExpect(jsonPath("$.position").value("Backend Developer"));

        var offer = offerRepository.findByApplicationId(appA.getId()).orElseThrow();
        var afterSendApp = applicationRepository.findById(appA.getId()).orElseThrow();
        assertEquals(ApplicationStatus.OFFER, afterSendApp.getStatus());
        assertEquals(offerSentInstant, afterSendApp.getUpdatedAt().toInstant());

        await().atMost(Duration.ofSeconds(5))
                .untilAsserted(
                        () -> {
                            ArgumentCaptor<MimeMessage> mailCaptor =
                                    ArgumentCaptor.forClass(MimeMessage.class);
                            verify(javaMailSender, times(1)).send(mailCaptor.capture());
                            assertTrue(
                                    mailCaptor
                                            .getValue()
                                            .getSubject()
                                            .contains("Backend Developer"));
                        });

        // 5. Another candidate (candidate1) opening or accepting candidate2's offer -> 404
        mockMvc.perform(
                        get("/api/v1/me/offers/{id}", offer.getId())
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isNotFound());
        mockMvc.perform(
                        post("/api/v1/me/offers/{id}/accept", offer.getId())
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isNotFound());

        // 6. Candidate2 accepts offer -> 200, OFFER ACCEPTED, APP HIRED + updatedAt,
        // employment_records created
        Instant acceptedInstant = BASE_INSTANT.plus(Duration.ofHours(1));
        ((MutableClock) clock).setInstant(acceptedInstant);

        mockMvc.perform(
                        post("/api/v1/me/offers/{id}/accept", offer.getId())
                                .with(asEmail("candidate2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACCEPTED"));

        var afterAcceptApp = applicationRepository.findById(appA.getId()).orElseThrow();
        assertEquals(ApplicationStatus.HIRED, afterAcceptApp.getStatus());
        assertEquals(acceptedInstant, afterAcceptApp.getUpdatedAt().toInstant());
        assertEquals(
                ApplicationStatus.SUBMITTED,
                applicationRepository.findById(otherApp.getId()).orElseThrow().getStatus());
        assertTrue(employmentRecordRepository.findByApplicationId(appA.getId()).isPresent());

        mockMvc.perform(
                        get("/api/v1/me/employment-records")
                                .with(asEmail("candidate2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].position").value("Backend Developer"));

        // 7. Cross-company HR cannot confirm onboard (404); HR2 confirms onboard -> confirmedAt set
        // & idempotent
        Instant onboardInstant = BASE_INSTANT.plus(Duration.ofHours(2));
        ((MutableClock) clock).setInstant(onboardInstant);

        mockMvc.perform(
                        post("/api/v1/applications/{id}/offer/confirm-onboard", appA.getId())
                                .with(asUser(activeHrCo1)))
                .andExpect(status().isNotFound());

        mockMvc.perform(
                        post("/api/v1/applications/{id}/offer/confirm-onboard", appA.getId())
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.confirmedAt").isNotEmpty());

        var empRecord = employmentRecordRepository.findByApplicationId(appA.getId()).orElseThrow();
        assertNotNull(empRecord.getConfirmedAt());
        Instant firstConfirmedAt = empRecord.getConfirmedAt().toInstant();
        assertEquals(onboardInstant, firstConfirmedAt);

        // Repeat confirm-onboard later -> confirmedAt stays idempotent
        ((MutableClock) clock).setInstant(onboardInstant.plus(Duration.ofHours(4)));
        mockMvc.perform(
                        post("/api/v1/applications/{id}/offer/confirm-onboard", appA.getId())
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.confirmedAt").isNotEmpty());
        assertEquals(
                firstConfirmedAt,
                employmentRecordRepository
                        .findByApplicationId(appA.getId())
                        .orElseThrow()
                        .getConfirmedAt()
                        .toInstant());

        // 8. STAFF can view read-only detail including offer.confirmedAt & canSendOffer=false
        mockMvc.perform(
                        get("/api/v1/applications/{id}", appA.getId())
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("HIRED"))
                .andExpect(jsonPath("$.canSendOffer").value(false))
                .andExpect(jsonPath("$.offer.status").value("ACCEPTED"))
                .andExpect(jsonPath("$.offer.confirmedAt").isNotEmpty());
    }

    @Test
    @DisplayName(
            "Decline requires reason, read paths reflect EXPIRED before cron runs, and Scheduler advisory-lock job persists EXPIRED & REJECTED")
    void declineAndExpiryBehavior() throws Exception {
        // App 1 for Decline test (candidate2 on job 8 owned by company 2 / hr2)
        Application declineApp =
                applicationRepository.save(
                        new Application(
                                8L, 2L, 601L, "cv-decline.pdf", null, ApplicationStatus.INTERVIEW));
        InterviewRound r1 =
                new InterviewRound(
                        declineApp.getId(), 1, "R1", "qa@company2.test", OffsetDateTime.now(clock));
        r1.setResult(InterviewResult.PASS);
        interviewRoundRepository.save(r1);

        mockMvc.perform(
                        post("/api/v1/applications/{id}/offer", declineApp.getId())
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        """
                                        {
                                          "position": "QA Engineer",
                                          "salary": "16M",
                                          "startDate": "2026-12-22",
                                          "workLocation": "Ha Noi",
                                          "responseDeadline": "2026-12-08T17:00:00Z"
                                        }
                                        """))
                .andExpect(status().isCreated());
        var declineOffer = offerRepository.findByApplicationId(declineApp.getId()).orElseThrow();

        // Blank reason -> 400
        mockMvc.perform(
                        post("/api/v1/me/offers/{id}/decline", declineOffer.getId())
                                .with(asEmail("candidate2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"reason\":\"   \"}"))
                .andExpect(status().isBadRequest());

        // Valid decline -> 200, HR sees declineReason, app = REJECTED
        mockMvc.perform(
                        post("/api/v1/me/offers/{id}/decline", declineOffer.getId())
                                .with(asEmail("candidate2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"reason\":\"Mức lương chưa phù hợp kỳ vọng\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DECLINED"));

        mockMvc.perform(
                        get("/api/v1/applications/{id}", declineApp.getId())
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REJECTED"))
                .andExpect(
                        jsonPath("$.offer.declineReason").value("Mức lương chưa phù hợp kỳ vọng"));

        // App 2 for Expiry test (candidate2 on job 2 owned by company 2 / hr2)
        Application expireApp =
                applicationRepository.save(
                        new Application(
                                2L, 2L, 602L, "cv-exp.pdf", null, ApplicationStatus.INTERVIEW));
        InterviewRound r2 =
                new InterviewRound(
                        expireApp.getId(), 1, "R1", "qa@company2.test", OffsetDateTime.now(clock));
        r2.setResult(InterviewResult.PASS);
        interviewRoundRepository.save(r2);

        mockMvc.perform(
                        post("/api/v1/applications/{id}/offer", expireApp.getId())
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        """
                                        {
                                          "position": "Java Fresher",
                                          "salary": "12M",
                                          "startDate": "2026-12-28",
                                          "workLocation": "Da Nang",
                                          "responseDeadline": "2026-12-03T12:00:00Z"
                                        }
                                        """))
                .andExpect(status().isCreated());
        var expireOffer = offerRepository.findByApplicationId(expireApp.getId()).orElseThrow();

        // Advance clock 3 hours past responseDeadline BEFORE running scheduler
        Instant expiredInstant = BASE_INSTANT.plus(Duration.ofHours(3));
        ((MutableClock) clock).setInstant(expiredInstant);

        // Both candidate GET /me/offers/{id} and HR GET /applications/{id} agree status = EXPIRED
        mockMvc.perform(
                        get("/api/v1/me/offers/{id}", expireOffer.getId())
                                .with(asEmail("candidate2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("EXPIRED"));
        mockMvc.perform(
                        get("/api/v1/applications/{id}", expireApp.getId())
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.offer.status").value("EXPIRED"));
        assertEquals(
                OfferStatus.SENT,
                offerRepository.findById(expireOffer.getId()).orElseThrow().getStatus());

        // Run hourly advisory-lock scheduler job -> persists EXPIRED & REJECTED with updatedAt
        int expiredCount = offerExpirationScheduler.runWithAdvisoryLock();
        assertTrue(expiredCount >= 1);

        assertEquals(
                OfferStatus.EXPIRED,
                offerRepository.findById(expireOffer.getId()).orElseThrow().getStatus());
        var afterExpireApp = applicationRepository.findById(expireApp.getId()).orElseThrow();
        assertEquals(ApplicationStatus.REJECTED, afterExpireApp.getStatus());
        assertEquals(expiredInstant, afterExpireApp.getUpdatedAt().toInstant());

        // Candidate cannot accept expired offer -> 409 OFFER_EXPIRED
        mockMvc.perform(
                        post("/api/v1/me/offers/{id}/accept", expireOffer.getId())
                                .with(asEmail("candidate2@rikkeijobs.test")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("OFFER_EXPIRED"));
    }

    @Test
    @DisplayName(
            "Concurrent accept/decline/expire never reads stale Offer from JPA 1st-level cache and returns OFFER_ALREADY_RESPONDED / OFFER_EXPIRED")
    void concurrentResponseNeverReadsStaleOfferFromPersistenceContext() throws Exception {
        // Case 1: Thread 2 blocks on Application lock during declineMyOffer while Thread 1 commits
        // ACCEPTED
        Application app1 =
                applicationRepository.save(
                        new Application(
                                8L, 2L, 701L, "cv-race1.pdf", null, ApplicationStatus.INTERVIEW));
        InterviewRound r1 =
                new InterviewRound(
                        app1.getId(), 1, "R1", "qa@company2.test", OffsetDateTime.now(clock));
        r1.setResult(InterviewResult.PASS);
        interviewRoundRepository.save(r1);

        mockMvc.perform(
                        post("/api/v1/applications/{id}/offer", app1.getId())
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        """
                                        {
                                          "position": "Race Test Dev 1",
                                          "salary": "20M",
                                          "startDate": "2026-12-28",
                                          "workLocation": "Da Nang",
                                          "responseDeadline": "2026-12-10T17:00:00Z"
                                        }
                                        """))
                .andExpect(status().isCreated());
        var offer1 = offerRepository.findByApplicationId(app1.getId()).orElseThrow();

        // Case 2: Thread 2 blocks on Application lock during acceptMyOffer while Thread 1 commits
        // EXPIRED
        Application app2 =
                applicationRepository.save(
                        new Application(
                                2L, 2L, 702L, "cv-race2.pdf", null, ApplicationStatus.INTERVIEW));
        InterviewRound r2 =
                new InterviewRound(
                        app2.getId(), 1, "R1", "qa@company2.test", OffsetDateTime.now(clock));
        r2.setResult(InterviewResult.PASS);
        interviewRoundRepository.save(r2);

        mockMvc.perform(
                        post("/api/v1/applications/{id}/offer", app2.getId())
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        """
                                        {
                                          "position": "Race Test Dev 2",
                                          "salary": "22M",
                                          "startDate": "2026-12-29",
                                          "workLocation": "Ha Noi",
                                          "responseDeadline": "2026-12-10T17:00:00Z"
                                        }
                                        """))
                .andExpect(status().isCreated());
        var offer2 = offerRepository.findByApplicationId(app2.getId()).orElseThrow();

        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            CountDownLatch tx1LockedApp1 = new CountDownLatch(1);
            Future<?> locker1 =
                    pool.submit(
                            () ->
                                    transactionTemplate.executeWithoutResult(
                                            status -> {
                                                Application lockedApp =
                                                        applicationRepository
                                                                .findByIdForUpdate(app1.getId())
                                                                .orElseThrow();
                                                tx1LockedApp1.countDown();
                                                await().atMost(Duration.ofSeconds(5))
                                                        .until(() -> countLockWaiters() >= 1);
                                                var lockedOffer =
                                                        offerRepository
                                                                .findByIdForUpdate(offer1.getId())
                                                                .orElseThrow();
                                                lockedOffer.setStatus(OfferStatus.ACCEPTED);
                                                lockedOffer.setUpdatedAt(OffsetDateTime.now(clock));
                                                offerRepository.saveAndFlush(lockedOffer);
                                                lockedApp.setStatus(ApplicationStatus.HIRED);
                                                lockedApp.setUpdatedAt(OffsetDateTime.now(clock));
                                                applicationRepository.saveAndFlush(lockedApp);
                                            }));

            assertTrue(tx1LockedApp1.await(5, TimeUnit.SECONDS));
            Future<MvcResult> declineRace =
                    pool.submit(
                            () ->
                                    mockMvc.perform(
                                                    post(
                                                                    "/api/v1/me/offers/{id}/decline",
                                                                    offer1.getId())
                                                            .with(
                                                                    asEmail(
                                                                            "candidate2@rikkeijobs.test"))
                                                            .contentType(MediaType.APPLICATION_JSON)
                                                            .content("{\"reason\":\"Race test\"}"))
                                            .andReturn());

            locker1.get(10, TimeUnit.SECONDS);
            MvcResult declineResult = declineRace.get(10, TimeUnit.SECONDS);
            assertEquals(409, declineResult.getResponse().getStatus());
            assertTrue(
                    declineResult
                            .getResponse()
                            .getContentAsString()
                            .contains("OFFER_ALREADY_RESPONDED"),
                    "Expected OFFER_ALREADY_RESPONDED but got: "
                            + declineResult.getResponse().getContentAsString());

            CountDownLatch tx1LockedApp2 = new CountDownLatch(1);
            Future<?> locker2 =
                    pool.submit(
                            () ->
                                    transactionTemplate.executeWithoutResult(
                                            status -> {
                                                Application lockedApp =
                                                        applicationRepository
                                                                .findByIdForUpdate(app2.getId())
                                                                .orElseThrow();
                                                tx1LockedApp2.countDown();
                                                await().atMost(Duration.ofSeconds(5))
                                                        .until(() -> countLockWaiters() >= 1);
                                                var lockedOffer =
                                                        offerRepository
                                                                .findByIdForUpdate(offer2.getId())
                                                                .orElseThrow();
                                                lockedOffer.setStatus(OfferStatus.EXPIRED);
                                                lockedOffer.setUpdatedAt(OffsetDateTime.now(clock));
                                                offerRepository.saveAndFlush(lockedOffer);
                                                lockedApp.setStatus(ApplicationStatus.REJECTED);
                                                lockedApp.setUpdatedAt(OffsetDateTime.now(clock));
                                                applicationRepository.saveAndFlush(lockedApp);
                                            }));

            assertTrue(tx1LockedApp2.await(5, TimeUnit.SECONDS));
            Future<MvcResult> acceptRace =
                    pool.submit(
                            () ->
                                    mockMvc.perform(
                                                    post(
                                                                    "/api/v1/me/offers/{id}/accept",
                                                                    offer2.getId())
                                                            .with(
                                                                    asEmail(
                                                                            "candidate2@rikkeijobs.test")))
                                            .andReturn());

            locker2.get(10, TimeUnit.SECONDS);
            MvcResult acceptResult = acceptRace.get(10, TimeUnit.SECONDS);
            assertEquals(409, acceptResult.getResponse().getStatus());
            assertTrue(
                    acceptResult.getResponse().getContentAsString().contains("OFFER_EXPIRED"),
                    "Expected OFFER_EXPIRED but got: "
                            + acceptResult.getResponse().getContentAsString());
        }
    }

    private int countLockWaiters() {
        Integer count =
                jdbcTemplate.queryForObject(
                        "SELECT COUNT(*) FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND state = 'active'",
                        Integer.class);
        return count != null ? count : 0;
    }
}
