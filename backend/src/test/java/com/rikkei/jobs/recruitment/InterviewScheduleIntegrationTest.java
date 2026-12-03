package com.rikkei.jobs.recruitment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.atLeast;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rikkei.jobs.common.client.ExternalApiClient;
import com.rikkei.jobs.identity.MutableClock;
import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.model.InterviewRound;
import com.rikkei.jobs.recruitment.model.InterviewSchedule;
import com.rikkei.jobs.recruitment.model.InterviewScheduleStatus;
import com.rikkei.jobs.recruitment.model.InterviewSlot;
import com.rikkei.jobs.recruitment.model.InterviewSlotStatus;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.repository.InterviewRoundRepository;
import com.rikkei.jobs.recruitment.repository.InterviewScheduleRepository;
import com.rikkei.jobs.recruitment.repository.InterviewSlotRepository;
import com.rikkei.jobs.recruitment.scheduler.InterviewReminderScheduler;
import com.rikkei.jobs.recruitment.service.impl.RecruitmentMailService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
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
import org.springframework.test.context.bean.override.mockito.MockitoBean;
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
        "UT-06 End-to-End Interview Slot Proposal, Pick, Reschedule & Reminders Integration Tests")
class InterviewScheduleIntegrationTest {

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

    @MockitoBean private ExternalApiClient externalApiClient;
    @MockitoBean private RecruitmentMailService recruitmentMailService;

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private JwtService jwtService;
    @Autowired private ApplicationRepository applicationRepository;
    @Autowired private InterviewRoundRepository interviewRoundRepository;
    @Autowired private InterviewSlotRepository interviewSlotRepository;
    @Autowired private InterviewScheduleRepository interviewScheduleRepository;
    @Autowired private InterviewReminderScheduler interviewReminderScheduler;
    @Autowired private Clock clock;
    @Autowired private JdbcTemplate jdbcTemplate;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        ((MutableClock) clock).setInstant(BASE_INSTANT);
        reset(externalApiClient, recruitmentMailService);
        when(externalApiClient.createMeetRoom(anyString(), any(), any()))
                .thenReturn("https://meet.rikkei.edu.vn/e2e-room-999");
        jdbcTemplate.update(
                """
                INSERT INTO jobs (id, title, company_id, company_name, location, salary_range, status, deadline, description)
                VALUES (9101, 'UT-06 Interview Test Job', 2, 'FPT Software', 'Đà Nẵng', '18M', 'APPROVED', '2027-12-31 23:59:59+07', 'Test job 9101')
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
            "Full UT-06 lifecycle: 400 validation, 201 propose, candidate pick -> meet_url & siblings cancelled, 409 cancelled slot, HR calendar, reschedule & 1h reminder idempotency")
    void fullInterviewSchedulingLifecycle() throws Exception {
        Application app =
                applicationRepository.save(
                        new Application(
                                9101L,
                                1L,
                                701L,
                                "cv-an.pdf",
                                "Ready for interview",
                                ApplicationStatus.INTERVIEW));
        InterviewRound round =
                interviewRoundRepository.save(
                        new InterviewRound(
                                app.getId(), 1, "Vòng 1: Technical", "tech@indochina.test", null));

        // 1. Validation: past slot & <30m slot -> 400
        String pastSlotPayload =
                """
                {
                  "slots": [
                    {
                      "startAt": "2026-12-03T09:00:00Z",
                      "endAt": "2026-12-03T10:30:00Z"
                    }
                  ]
                }
                """;
        mockMvc.perform(
                        post("/api/v1/rounds/" + round.getId() + "/slots")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(pastSlotPayload))
                .andExpect(status().isBadRequest());

        String shortSlotPayload =
                """
                {
                  "slots": [
                    {
                      "startAt": "2026-12-05T09:00:00Z",
                      "endAt": "2026-12-05T09:15:00Z"
                    }
                  ]
                }
                """;
        mockMvc.perform(
                        post("/api/v1/rounds/" + round.getId() + "/slots")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(shortSlotPayload))
                .andExpect(status().isBadRequest());

        // 2. Propose 2 valid future slots >= 30m -> 201 OPEN
        String validSlotsPayload =
                """
                {
                  "slots": [
                    {
                      "startAt": "2026-12-05T09:00:00Z",
                      "endAt": "2026-12-05T10:00:00Z"
                    },
                    {
                      "startAt": "2026-12-06T14:00:00Z",
                      "endAt": "2026-12-06T15:00:00Z"
                    }
                  ]
                }
                """;
        mockMvc.perform(
                        post("/api/v1/rounds/" + round.getId() + "/slots")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(validSlotsPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].status").value("OPEN"));

        List<InterviewSlot> roundSlots =
                interviewSlotRepository.findByRoundIdOrderByStartAtAsc(round.getId());
        assertEquals(2, roundSlots.size());
        Long firstSlotId = roundSlots.get(0).getId();
        Long secondSlotId = roundSlots.get(1).getId();

        // 3. Another candidate picking -> 404
        mockMvc.perform(
                        post("/api/v1/me/interviews/" + round.getId() + "/pick")
                                .with(asEmail("candidate2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"slotId\": " + firstSlotId + "}"))
                .andExpect(status().isNotFound());

        // 4. Owner candidate lists interviews & picks slot 1 -> meet_url returned, slot 2 CANCELLED
        mockMvc.perform(get("/api/v1/me/interviews").with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$[?(@.roundId==" + round.getId() + ")].slots.length()").value(2));

        mockMvc.perform(
                        post("/api/v1/me/interviews/" + round.getId() + "/pick")
                                .with(asEmail("candidate1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"slotId\": " + firstSlotId + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SCHEDULED"))
                .andExpect(jsonPath("$.meetUrl").value("https://meet.rikkei.edu.vn/e2e-room-999"));

        assertEquals(
                InterviewSlotStatus.CANCELLED,
                interviewSlotRepository.findById(secondSlotId).orElseThrow().getStatus());
        verify(recruitmentMailService, times(2))
                .sendInterviewConfirmedWithIcs(
                        anyString(),
                        anyString(),
                        anyString(),
                        anyString(),
                        anyString(),
                        anyString(),
                        any(),
                        any(),
                        anyString(),
                        anyString());

        // 5. Picking cancelled slot -> 409
        mockMvc.perform(
                        post("/api/v1/me/interviews/" + round.getId() + "/pick")
                                .with(asEmail("candidate1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"slotId\": " + secondSlotId + "}"))
                .andExpect(status().isConflict());

        // 6. HR weekly calendar returns scheduled meeting
        mockMvc.perform(
                        get("/api/v1/companies/me/interviews")
                                .param("from", "2026-11-30T00:00:00Z")
                                .param("to", "2026-12-07T23:59:59Z")
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$[?(@.roundId==" + round.getId() + ")].meetUrl")
                                .value("https://meet.rikkei.edu.vn/e2e-room-999"));

        // 7. 1h reminder idempotency check (slot1 is 2026-12-05T09:00:00Z)
        reset(recruitmentMailService);
        ((MutableClock) clock).setInstant(Instant.parse("2026-12-05T08:15:00Z"));
        interviewReminderScheduler.sendInterviewRemindersEvery15Minutes();

        InterviewSchedule confirmed =
                interviewScheduleRepository
                        .findByRoundIdAndStatus(round.getId(), InterviewScheduleStatus.SCHEDULED)
                        .orElseThrow();
        assertNotNull(confirmed.getReminded1hAt());
        verify(recruitmentMailService, atLeast(2))
                .sendInterviewReminderEmail(
                        anyString(),
                        anyString(),
                        anyString(),
                        anyString(),
                        anyString(),
                        anyString(),
                        any(),
                        any(),
                        anyString(),
                        anyString());

        reset(recruitmentMailService);
        interviewReminderScheduler.sendInterviewRemindersEvery15Minutes();
        verifyNoMoreInteractions(recruitmentMailService);

        // 8. Reschedule: cancels old schedule & old slots, creates new OPEN slot
        ((MutableClock) clock).fastForward(Duration.ofMinutes(5));
        String reschedulePayload =
                """
                {
                  "slots": [
                    {
                      "startAt": "2026-12-08T10:00:00Z",
                      "endAt": "2026-12-08T11:00:00Z"
                    }
                  ]
                }
                """;
        mockMvc.perform(
                        post("/api/v1/rounds/" + round.getId() + "/reschedule")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(reschedulePayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$[0].status").value("OPEN"));

        InterviewSchedule oldAfterReschedule =
                interviewScheduleRepository.findById(confirmed.getId()).orElseThrow();
        assertEquals(InterviewScheduleStatus.CANCELLED, oldAfterReschedule.getStatus());
        assertTrue(
                interviewScheduleRepository
                        .findByRoundIdAndStatus(round.getId(), InterviewScheduleStatus.SCHEDULED)
                        .isEmpty());
    }
}
