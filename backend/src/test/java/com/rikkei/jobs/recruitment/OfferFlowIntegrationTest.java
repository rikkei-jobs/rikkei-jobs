package com.rikkei.jobs.recruitment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rikkei.jobs.identity.MutableClock;
import com.rikkei.jobs.identity.model.User;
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
import com.rikkei.jobs.recruitment.service.OfferService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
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
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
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

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private JwtService jwtService;
    @Autowired private ApplicationRepository applicationRepository;
    @Autowired private InterviewRoundRepository interviewRoundRepository;
    @Autowired private OfferRepository offerRepository;
    @Autowired private EmploymentRecordRepository employmentRecordRepository;
    @Autowired private OfferService offerService;
    @Autowired private Clock clock;
    @Autowired private JdbcTemplate jdbcTemplate;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        ((MutableClock) clock).setInstant(BASE_INSTANT);
        jdbcTemplate.update(
                """
                INSERT INTO jobs (id, title, company_id, company_name, location, salary_range, status, deadline, description)
                VALUES
                  (9001, 'UT-07 Test Pending Offer Job', 2, 'FPT Software', 'Đà Nẵng', '15M', 'APPROVED', '2027-12-31 23:59:59+07', 'Test job 9001'),
                  (9002, 'UT-07 Test Decline Offer Job', 2, 'FPT Software', 'Hà Nội', '16M', 'APPROVED', '2027-12-31 23:59:59+07', 'Test job 9002'),
                  (9003, 'UT-07 Test Expire Offer Job', 2, 'FPT Software', 'Đà Nẵng', '12M', 'APPROVED', '2027-12-31 23:59:59+07', 'Test job 9003'),
                  (9004, 'UT-07 Test Accept Offer Job', 2, 'FPT Software', 'Đà Nẵng', '24M', 'APPROVED', '2027-12-31 23:59:59+07', 'Test job 9004')
                ON CONFLICT (id) DO NOTHING
                """);
    }

    @AfterEach
    void tearDown() {
        ((MutableClock) clock).setInstant(BASE_INSTANT);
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
            "Full UT-07 lifecycle: 409 gate, send offer, accept -> HIRED & employment_records, other apps untouched, confirm onboard")
    void fullAcceptAndOnboardLifecycle() throws Exception {
        // Seed App A (candidate2 -> job 9004 owned by company 2 / hr2) in INTERVIEW with PASS round
        Application appA =
                applicationRepository.save(
                        new Application(
                                9004L,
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

        // Seed App C without PASS round -> must fail 409 when sending Offer
        Application appPending =
                applicationRepository.save(
                        new Application(
                                9001L, 1L, 503L, "cv-1.pdf", null, ApplicationStatus.INTERVIEW));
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

        // 3. STAFF trying to send offer -> 403 FORBIDDEN
        mockMvc.perform(
                        post("/api/v1/applications/{id}/offer", appA.getId())
                                .with(asEmail("staff1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(validOfferJson))
                .andExpect(status().isForbidden());

        // 4. HR2 sends valid Offer on App A -> 201 CREATED, app status = OFFER
        mockMvc.perform(
                        post("/api/v1/applications/{id}/offer", appA.getId())
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(validOfferJson))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("SENT"))
                .andExpect(jsonPath("$.position").value("Backend Developer"));

        var offer = offerRepository.findByApplicationId(appA.getId()).orElseThrow();

        // 5. Another candidate (candidate1) opening or accepting candidate2's offer -> 404
        mockMvc.perform(
                        get("/api/v1/me/offers/{id}", offer.getId())
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isNotFound());
        mockMvc.perform(
                        post("/api/v1/me/offers/{id}/accept", offer.getId())
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isNotFound());

        // 6. Candidate2 accepts offer -> 200, OFFER ACCEPTED, APP HIRED, employment_records created
        mockMvc.perform(
                        post("/api/v1/me/offers/{id}/accept", offer.getId())
                                .with(asEmail("candidate2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACCEPTED"));

        assertEquals(
                ApplicationStatus.HIRED,
                applicationRepository.findById(appA.getId()).orElseThrow().getStatus());
        assertEquals(
                ApplicationStatus.SUBMITTED,
                applicationRepository.findById(otherApp.getId()).orElseThrow().getStatus());
        assertTrue(employmentRecordRepository.findByApplicationId(appA.getId()).isPresent());

        mockMvc.perform(
                        get("/api/v1/me/employment-records")
                                .with(asEmail("candidate2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].position").value("Backend Developer"));

        // 7. HR2 confirms onboard -> confirmedAt set
        mockMvc.perform(
                        post("/api/v1/applications/{id}/offer/confirm-onboard", appA.getId())
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.confirmedAt").isNotEmpty());

        var empRecord = employmentRecordRepository.findByApplicationId(appA.getId()).orElseThrow();
        assertNotNull(empRecord.getConfirmedAt());

        // 8. STAFF can view read-only detail
        mockMvc.perform(
                        get("/api/v1/applications/{id}", appA.getId())
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("HIRED"))
                .andExpect(jsonPath("$.offer.status").value("ACCEPTED"));
    }

    @Test
    @DisplayName("Decline requires reason and Expiry job sets EXPIRED & REJECTED blocking accept")
    void declineAndExpiryBehavior() throws Exception {
        // App 1 for Decline test
        Application declineApp =
                applicationRepository.save(
                        new Application(
                                9002L,
                                1L,
                                601L,
                                "cv-decline.pdf",
                                null,
                                ApplicationStatus.INTERVIEW));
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
                                .with(asEmail("candidate1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"reason\":\"   \"}"))
                .andExpect(status().isBadRequest());

        // Valid decline -> 200, HR sees declineReason, app = REJECTED
        mockMvc.perform(
                        post("/api/v1/me/offers/{id}/decline", declineOffer.getId())
                                .with(asEmail("candidate1@rikkeijobs.test"))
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

        // App 2 for Expiry test
        Application expireApp =
                applicationRepository.save(
                        new Application(
                                9003L, 1L, 602L, "cv-exp.pdf", null, ApplicationStatus.INTERVIEW));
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

        // Advance clock 3 hours past responseDeadline and run hourly expiration job
        ((MutableClock) clock).setInstant(BASE_INSTANT.plus(Duration.ofHours(3)));
        int expiredCount = offerService.expireOverdueOffers();
        assertTrue(expiredCount >= 1);

        assertEquals(
                OfferStatus.EXPIRED,
                offerRepository.findById(expireOffer.getId()).orElseThrow().getStatus());
        assertEquals(
                ApplicationStatus.REJECTED,
                applicationRepository.findById(expireApp.getId()).orElseThrow().getStatus());

        // Candidate cannot accept expired offer -> 409
        mockMvc.perform(
                        post("/api/v1/me/offers/{id}/accept", expireOffer.getId())
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isConflict());
    }
}
