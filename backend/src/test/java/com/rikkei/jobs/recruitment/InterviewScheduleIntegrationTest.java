package com.rikkei.jobs.recruitment;

import static org.awaitility.Awaitility.await;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.atLeast;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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
import com.rikkei.jobs.recruitment.scheduler.InterviewExpiryScheduler;
import com.rikkei.jobs.recruitment.scheduler.InterviewReminderScheduler;
import com.sun.net.httpserver.HttpServer;
import jakarta.mail.BodyPart;
import jakarta.mail.Multipart;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Properties;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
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
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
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
        "UT-06 End-to-End Interview Slot Proposal, Pick, Meet, ICS, Reschedule & Reminders Integration Tests")
class InterviewScheduleIntegrationTest {

    private static final Instant BASE_INSTANT = Instant.parse("2026-12-03T10:00:00Z");
    private static final String TEST_SERVICE_KEY = "test-meet-service-key";

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    private static HttpServer mockMeetServer;
    private static final AtomicBoolean meetFailWith503 = new AtomicBoolean(false);
    private static final AtomicInteger meetRoomCounter = new AtomicInteger(0);
    private static final List<String> capturedMeetHeaders = new ArrayList<>();
    private static final List<String> capturedMeetBodies = new ArrayList<>();

    @BeforeAll
    static void startMockMeetServer() throws IOException {
        mockMeetServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockMeetServer.createContext(
                "/meet/rooms",
                exchange -> {
                    capturedMeetHeaders.add(exchange.getRequestHeaders().getFirst("X-Service-Key"));
                    try (InputStream is = exchange.getRequestBody()) {
                        capturedMeetBodies.add(
                                new String(is.readAllBytes(), StandardCharsets.UTF_8));
                    }
                    if (meetFailWith503.get()) {
                        byte[] err = "{\"error\":\"unavailable\"}".getBytes(StandardCharsets.UTF_8);
                        exchange.getResponseHeaders().set("Content-Type", "application/json");
                        exchange.sendResponseHeaders(503, err.length);
                        try (OutputStream os = exchange.getResponseBody()) {
                            os.write(err);
                        }
                        return;
                    }
                    int seq = meetRoomCounter.incrementAndGet();
                    String json =
                            String.format(
                                    "{\"roomId\":\"room-%d\",\"roomUrl\":\"https://meet.rikkei.edu.vn/e2e-room-%d\"}",
                                    seq, seq);
                    byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
                    exchange.getResponseHeaders().set("Content-Type", "application/json");
                    exchange.sendResponseHeaders(201, bytes.length);
                    try (OutputStream os = exchange.getResponseBody()) {
                        os.write(bytes);
                    }
                });
        mockMeetServer.start();
    }

    @AfterAll
    static void stopMockMeetServer() {
        if (mockMeetServer != null) {
            mockMeetServer.stop(0);
        }
    }

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add(
                "external.api.base-url",
                () -> "http://127.0.0.1:" + mockMeetServer.getAddress().getPort());
        registry.add("external.api.service-key", () -> TEST_SERVICE_KEY);
        registry.add("external.api.max-retries", () -> "0");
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
    @Autowired private JwtService jwtService;
    @Autowired private ApplicationRepository applicationRepository;
    @Autowired private InterviewRoundRepository interviewRoundRepository;
    @Autowired private InterviewSlotRepository interviewSlotRepository;
    @Autowired private InterviewScheduleRepository interviewScheduleRepository;
    @Autowired private InterviewReminderScheduler interviewReminderScheduler;
    @Autowired private InterviewExpiryScheduler interviewExpiryScheduler;
    @Autowired private Clock clock;
    @Autowired private JdbcTemplate jdbcTemplate;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        ((MutableClock) clock).setInstant(BASE_INSTANT);
        meetFailWith503.set(false);
        meetRoomCounter.set(0);
        capturedMeetHeaders.clear();
        capturedMeetBodies.clear();
        reset(javaMailSender);
        when(javaMailSender.createMimeMessage())
                .thenAnswer(inv -> new MimeMessage(Session.getInstance(new Properties())));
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
        meetFailWith503.set(false);
        jdbcTemplate.update("DELETE FROM interview_schedules WHERE id > 1");
        jdbcTemplate.update("DELETE FROM interview_slots WHERE id > 4");
        jdbcTemplate.update("DELETE FROM interview_rounds WHERE application_id > 9");
        jdbcTemplate.update("DELETE FROM applications WHERE id > 9");
        jdbcTemplate.update("DELETE FROM jobs WHERE id = 9101");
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
            "Full UT-06 lifecycle: 403 MUST_CHANGE_PASSWORD, 400 validation, 201 propose, 503 rollback-free Meet failure, candidate pick + AFTER_COMMIT .ics emails, 409 cancelled slot, HR calendar, 24h & 1h reminder idempotency, reschedule & 409 ROUND_ALREADY_EVALUATED")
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
                                app.getId(),
                                1,
                                "Vòng 1: <script>Technical</script>",
                                "tech@indochina.test",
                                null));

        // 0. Unchanged-password HR blocked with 403 MUST_CHANGE_PASSWORD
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
                                .with(asEmail("hr1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(validSlotsPayload))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("MUST_CHANGE_PASSWORD"));

        // 1. Validation: past slot, <30m slot & overlapping slots -> 400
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

        String overlapSlotPayload =
                """
                {
                  "slots": [
                    {
                      "startAt": "2026-12-05T09:00:00Z",
                      "endAt": "2026-12-05T10:00:00Z"
                    },
                    {
                      "startAt": "2026-12-05T09:30:00Z",
                      "endAt": "2026-12-05T10:30:00Z"
                    }
                  ]
                }
                """;
        mockMvc.perform(
                        post("/api/v1/rounds/" + round.getId() + "/slots")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(overlapSlotPayload))
                .andExpect(status().isBadRequest());

        // 2. Propose 2 valid future slots >= 30m -> 201 OPEN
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

        // 3. Another candidate picking -> 404 IDOR
        mockMvc.perform(
                        post("/api/v1/me/interviews/" + round.getId() + "/pick")
                                .with(asEmail("candidate2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"slotId\": " + firstSlotId + "}"))
                .andExpect(status().isNotFound());

        // 4. Meet server 503 outage -> 503 EXTERNAL_UNAVAILABLE, zero DB mutations & zero emails
        meetFailWith503.set(true);
        mockMvc.perform(
                        post("/api/v1/me/interviews/" + round.getId() + "/pick")
                                .with(asEmail("candidate1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"slotId\": " + firstSlotId + "}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("EXTERNAL_UNAVAILABLE"));
        assertEquals(
                InterviewSlotStatus.OPEN,
                interviewSlotRepository.findById(firstSlotId).orElseThrow().getStatus());
        assertTrue(
                interviewScheduleRepository
                        .findByRoundIdAndStatus(round.getId(), InterviewScheduleStatus.SCHEDULED)
                        .isEmpty());
        verifyNoInteractions(javaMailSender);

        // 5. Recover Meet server -> candidate1 lists interviews & picks slot 1 -> 200 SCHEDULED
        meetFailWith503.set(false);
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
                .andExpect(jsonPath("$.meetUrl").value("https://meet.rikkei.edu.vn/e2e-room-1"));

        assertTrue(capturedMeetHeaders.contains(TEST_SERVICE_KEY));
        assertTrue(
                capturedMeetBodies.stream()
                        .anyMatch(body -> body.contains("UT-06 Interview Test Job")));
        assertEquals(
                InterviewSlotStatus.CANCELLED,
                interviewSlotRepository.findById(secondSlotId).orElseThrow().getStatus());
        assertNotNull(
                interviewRoundRepository.findById(round.getId()).orElseThrow().getScheduledAt());

        // Verify AFTER_COMMIT async confirmation emails with .ics attachment & BOTH attendees
        await().atMost(Duration.ofSeconds(5))
                .untilAsserted(
                        () -> {
                            ArgumentCaptor<MimeMessage> mailCaptor =
                                    ArgumentCaptor.forClass(MimeMessage.class);
                            verify(javaMailSender, times(2)).send(mailCaptor.capture());
                            List<MimeMessage> sent = mailCaptor.getAllValues();
                            List<String> recipients = new ArrayList<>();
                            for (MimeMessage msg : sent) {
                                recipients.add(msg.getAllRecipients()[0].toString());
                                assertTrue(msg.getSubject().contains("Xác nhận lịch phỏng vấn"));
                                String html = extractHtmlContent(msg);
                                assertTrue(html.contains("(GMT+7)"));
                                assertTrue(html.contains("&lt;script&gt;Technical&lt;/script&gt;"));
                                assertFalse(html.contains("<script>Technical</script>"));
                                String ics = extractAttachmentContent(msg);
                                assertNotNull(ics);
                                assertTrue(ics.contains("METHOD:REQUEST"));
                                assertTrue(ics.contains("MAILTO:candidate1@rikkeijobs.test"));
                                assertTrue(ics.contains("MAILTO:tech@indochina.test"));
                                assertTrue(ics.contains("https://meet.rikkei.edu.vn/e2e-room-1"));
                            }
                            assertTrue(recipients.contains("candidate1@rikkeijobs.test"));
                            assertTrue(recipients.contains("tech@indochina.test"));
                        });

        // 6. Picking cancelled slot -> 409
        mockMvc.perform(
                        post("/api/v1/me/interviews/" + round.getId() + "/pick")
                                .with(asEmail("candidate1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"slotId\": " + secondSlotId + "}"))
                .andExpect(status().isConflict());

        // 7. HR weekly calendar returns scheduled meeting & rejects from > to with 400
        mockMvc.perform(
                        get("/api/v1/companies/me/interviews")
                                .param("from", "2026-12-08T00:00:00Z")
                                .param("to", "2026-12-07T00:00:00Z")
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isBadRequest());

        mockMvc.perform(
                        get("/api/v1/companies/me/interviews")
                                .param("from", "2026-11-30T00:00:00Z")
                                .param("to", "2026-12-07T23:59:59Z")
                                .with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$[?(@.roundId==" + round.getId() + ")].meetUrl")
                                .value("https://meet.rikkei.edu.vn/e2e-room-1"));

        // 8. 24h reminder once-only idempotency (slot1 is 2026-12-05T09:00:00Z)
        reset(javaMailSender);
        when(javaMailSender.createMimeMessage())
                .thenAnswer(inv -> new MimeMessage(Session.getInstance(new Properties())));
        ((MutableClock) clock).setInstant(Instant.parse("2026-12-04T12:00:00Z"));
        assertEquals(1, interviewReminderScheduler.runWithAdvisoryLock());

        InterviewSchedule after24h =
                interviewScheduleRepository
                        .findByRoundIdAndStatus(round.getId(), InterviewScheduleStatus.SCHEDULED)
                        .orElseThrow();
        assertNotNull(after24h.getReminded24hAt());
        assertNull(after24h.getReminded1hAt());
        verify(javaMailSender, atLeast(2))
                .send(org.mockito.ArgumentMatchers.any(MimeMessage.class));

        reset(javaMailSender);
        assertEquals(0, interviewReminderScheduler.runWithAdvisoryLock());
        verifyNoInteractions(javaMailSender);

        // 9. 1h reminder once-only idempotency
        when(javaMailSender.createMimeMessage())
                .thenAnswer(inv -> new MimeMessage(Session.getInstance(new Properties())));
        ((MutableClock) clock).setInstant(Instant.parse("2026-12-05T08:15:00Z"));
        assertEquals(1, interviewReminderScheduler.runWithAdvisoryLock());

        InterviewSchedule after1h =
                interviewScheduleRepository
                        .findByRoundIdAndStatus(round.getId(), InterviewScheduleStatus.SCHEDULED)
                        .orElseThrow();
        assertNotNull(after1h.getReminded1hAt());
        verify(javaMailSender, atLeast(2))
                .send(org.mockito.ArgumentMatchers.any(MimeMessage.class));

        reset(javaMailSender);
        assertEquals(0, interviewReminderScheduler.runWithAdvisoryLock());
        verifyNoInteractions(javaMailSender);

        // 10. Reschedule: cancels old schedule & old slots, creates new OPEN slot, emits notice
        when(javaMailSender.createMimeMessage())
                .thenAnswer(inv -> new MimeMessage(Session.getInstance(new Properties())));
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
                interviewScheduleRepository.findById(after1h.getId()).orElseThrow();
        assertEquals(InterviewScheduleStatus.CANCELLED, oldAfterReschedule.getStatus());
        assertTrue(
                interviewScheduleRepository
                        .findByRoundIdAndStatus(round.getId(), InterviewScheduleStatus.SCHEDULED)
                        .isEmpty());

        await().atMost(Duration.ofSeconds(5))
                .untilAsserted(
                        () -> {
                            ArgumentCaptor<MimeMessage> mailCaptor =
                                    ArgumentCaptor.forClass(MimeMessage.class);
                            verify(javaMailSender, times(2)).send(mailCaptor.capture());
                            for (MimeMessage msg : mailCaptor.getAllValues()) {
                                assertTrue(msg.getSubject().contains("Thay đổi lịch phỏng vấn"));
                            }
                        });

        // 11. Evaluate round as PASS -> propose & reschedule now blocked with 409
        // ROUND_ALREADY_EVALUATED
        Long latestVersion =
                interviewRoundRepository.findById(round.getId()).orElseThrow().getVersion();
        mockMvc.perform(
                        put("/api/v1/applications/" + app.getId() + "/rounds/" + round.getId())
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"result\":\"PASS\",\"score\":85.5,\"note\":\"Good\",\"version\":"
                                                + latestVersion
                                                + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result").value("PASS"));

        mockMvc.perform(
                        post("/api/v1/rounds/" + round.getId() + "/slots")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(reschedulePayload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ROUND_ALREADY_EVALUATED"));

        mockMvc.perform(
                        post("/api/v1/rounds/" + round.getId() + "/reschedule")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(reschedulePayload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ROUND_ALREADY_EVALUATED"));
    }

    @Test
    @DisplayName(
            "Expiry job: unanswered slots expire, silent meetings become NO_SHOW once, and a late result closes them as DONE")
    void expiryAndNoShowLifecycle() throws Exception {
        // The job also sweeps seeded rows, so put them back afterwards.
        List<Map<String, Object>> seedSlots =
                jdbcTemplate.queryForList("SELECT id, status FROM interview_slots");
        List<Map<String, Object>> seedSchedules =
                jdbcTemplate.queryForList("SELECT id, status FROM interview_schedules");
        try {
            Application app =
                    applicationRepository.save(
                            new Application(
                                    9101L,
                                    1L,
                                    701L,
                                    "cv-an.pdf",
                                    "Ready",
                                    ApplicationStatus.INTERVIEW));
            InterviewRound unanswered = newRound(app, 1);
            InterviewRound silent = newRound(app, 2);
            OffsetDateTime start = OffsetDateTime.parse("2026-12-05T09:00:00Z");

            InterviewSlot lapsed =
                    interviewSlotRepository.save(
                            new InterviewSlot(unanswered.getId(), start, start.plusHours(1)));
            InterviewSlot picked = new InterviewSlot(silent.getId(), start, start.plusHours(1));
            picked.setStatus(InterviewSlotStatus.PICKED);
            picked = interviewSlotRepository.save(picked);
            InterviewSchedule schedule =
                    interviewScheduleRepository.save(
                            new InterviewSchedule(
                                    silent.getId(), picked.getId(), "https://meet.test/silent"));

            // The slot has started but not ended: still open.
            ((MutableClock) clock).setInstant(Instant.parse("2026-12-05T09:30:00Z"));
            interviewExpiryScheduler.runWithAdvisoryLock();
            assertEquals(InterviewSlotStatus.OPEN, slotStatus(lapsed));

            // Ended, still inside the 24h no-show grace period.
            ((MutableClock) clock).setInstant(Instant.parse("2026-12-06T09:00:00Z"));
            interviewExpiryScheduler.runWithAdvisoryLock();
            assertEquals(InterviewSlotStatus.EXPIRED, slotStatus(lapsed));
            assertEquals(InterviewScheduleStatus.SCHEDULED, scheduleStatus(schedule));

            ((MutableClock) clock).setInstant(Instant.parse("2026-12-06T10:30:00Z"));
            interviewExpiryScheduler.runWithAdvisoryLock();
            assertEquals(InterviewScheduleStatus.NO_SHOW, scheduleStatus(schedule));
            assertEquals(InterviewSlotStatus.EXPIRED, slotStatus(picked));
            assertEquals(0, interviewExpiryScheduler.runWithAdvisoryLock());
            assertEquals(
                    ApplicationStatus.INTERVIEW,
                    applicationRepository.findById(app.getId()).orElseThrow().getStatus());

            await().atMost(Duration.ofSeconds(5))
                    .untilAsserted(
                            () ->
                                    verify(javaMailSender, atLeast(4))
                                            .send(
                                                    org.mockito.ArgumentMatchers.any(
                                                            MimeMessage.class)));

            Long version =
                    interviewRoundRepository.findById(silent.getId()).orElseThrow().getVersion();
            mockMvc.perform(
                            put("/api/v1/applications/" + app.getId() + "/rounds/" + silent.getId())
                                    .with(asEmail("hr2@rikkeijobs.test"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            "{\"result\":\"PASS\",\"score\":80,\"version\":"
                                                    + version
                                                    + "}"))
                    .andExpect(status().isOk());
            assertEquals(InterviewScheduleStatus.DONE, scheduleStatus(schedule));
        } finally {
            seedSlots.forEach(
                    row ->
                            jdbcTemplate.update(
                                    "UPDATE interview_slots SET status = ? WHERE id = ?",
                                    row.get("status"),
                                    row.get("id")));
            seedSchedules.forEach(
                    row ->
                            jdbcTemplate.update(
                                    "UPDATE interview_schedules SET status = ? WHERE id = ?",
                                    row.get("status"),
                                    row.get("id")));
        }
    }

    private InterviewRound newRound(Application app, int roundNo) {
        return interviewRoundRepository.save(
                new InterviewRound(
                        app.getId(), roundNo, "Vòng " + roundNo, "tech@indochina.test", null));
    }

    private InterviewSlotStatus slotStatus(InterviewSlot slot) {
        return interviewSlotRepository.findById(slot.getId()).orElseThrow().getStatus();
    }

    private InterviewScheduleStatus scheduleStatus(InterviewSchedule schedule) {
        return interviewScheduleRepository.findById(schedule.getId()).orElseThrow().getStatus();
    }

    @Test
    @DisplayName(
            "Concurrent pickSlot race on same round: exactly 1 succeeds (200) and 1 fails (409) with 1 SCHEDULED row")
    void concurrentPickSlotRace_onlyOneSucceedsAndOtherGets409() throws Exception {
        Application app =
                applicationRepository.save(
                        new Application(
                                9101L,
                                1L,
                                701L,
                                "cv-an.pdf",
                                "Concurrent race",
                                ApplicationStatus.INTERVIEW));
        InterviewRound round =
                interviewRoundRepository.save(
                        new InterviewRound(app.getId(), 1, "Race Round", "tech@co2.test", null));

        String slotsPayload =
                """
                {
                  "slots": [
                    {
                      "startAt": "2026-12-09T09:00:00Z",
                      "endAt": "2026-12-09T10:00:00Z"
                    },
                    {
                      "startAt": "2026-12-10T09:00:00Z",
                      "endAt": "2026-12-10T10:00:00Z"
                    }
                  ]
                }
                """;
        mockMvc.perform(
                        post("/api/v1/rounds/" + round.getId() + "/slots")
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(slotsPayload))
                .andExpect(status().isCreated());

        List<InterviewSlot> slots =
                interviewSlotRepository.findByRoundIdOrderByStartAtAsc(round.getId());
        assertEquals(2, slots.size());
        Long slotA = slots.get(0).getId();
        Long slotB = slots.get(1).getId();

        User candidate1 = userRepository.findByEmail("candidate1@rikkeijobs.test").orElseThrow();
        String token = jwtService.generateToken(candidate1);

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> f1 =
                    executor.submit(
                            () -> {
                                ready.countDown();
                                start.await(5, TimeUnit.SECONDS);
                                MvcResult res =
                                        mockMvc.perform(
                                                        post("/api/v1/me/interviews/"
                                                                        + round.getId()
                                                                        + "/pick")
                                                                .header(
                                                                        "Authorization",
                                                                        "Bearer " + token)
                                                                .contentType(
                                                                        MediaType.APPLICATION_JSON)
                                                                .content(
                                                                        "{\"slotId\":"
                                                                                + slotA
                                                                                + "}"))
                                                .andReturn();
                                return res.getResponse().getStatus();
                            });
            Future<Integer> f2 =
                    executor.submit(
                            () -> {
                                ready.countDown();
                                start.await(5, TimeUnit.SECONDS);
                                MvcResult res =
                                        mockMvc.perform(
                                                        post("/api/v1/me/interviews/"
                                                                        + round.getId()
                                                                        + "/pick")
                                                                .header(
                                                                        "Authorization",
                                                                        "Bearer " + token)
                                                                .contentType(
                                                                        MediaType.APPLICATION_JSON)
                                                                .content(
                                                                        "{\"slotId\":"
                                                                                + slotB
                                                                                + "}"))
                                                .andReturn();
                                return res.getResponse().getStatus();
                            });

            assertTrue(ready.await(5, TimeUnit.SECONDS));
            start.countDown();
            List<Integer> statuses =
                    List.of(f1.get(15, TimeUnit.SECONDS), f2.get(15, TimeUnit.SECONDS));
            assertEquals(
                    1, statuses.stream().filter(s -> s == 200).count(), "Statuses: " + statuses);
            assertEquals(
                    1, statuses.stream().filter(s -> s == 409).count(), "Statuses: " + statuses);
        } finally {
            executor.shutdownNow();
        }

        List<InterviewSchedule> schedules =
                interviewScheduleRepository.findByRoundIdInOrderByCreatedAtDescIdDesc(
                        List.of(round.getId()));
        assertEquals(1, schedules.size());
        assertEquals(InterviewScheduleStatus.SCHEDULED, schedules.get(0).getStatus());

        await().atMost(Duration.ofSeconds(5))
                .untilAsserted(
                        () ->
                                verify(javaMailSender, times(2))
                                        .send(org.mockito.ArgumentMatchers.any(MimeMessage.class)));
    }

    private static String extractHtmlContent(MimeMessage msg) throws Exception {
        if (msg.getDataHandler().getContentType().toLowerCase(Locale.ROOT).contains("text/html")) {
            return String.valueOf(msg.getContent());
        }
        return collectHtml(msg.getContent());
    }

    private static String collectHtml(Object content) throws Exception {
        if (content instanceof Multipart mp) {
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < mp.getCount(); i++) {
                BodyPart part = mp.getBodyPart(i);
                if (part.getFileName() == null) {
                    Object partContent = part.getContent();
                    if (partContent instanceof Multipart nested) {
                        sb.append(collectHtml(nested));
                    } else if (partContent instanceof String str
                            && part.getDataHandler()
                                    .getContentType()
                                    .toLowerCase(Locale.ROOT)
                                    .contains("text/html")) {
                        sb.append(str);
                    }
                }
            }
            return sb.toString();
        }
        return "";
    }

    private static String extractAttachmentContent(MimeMessage msg) throws Exception {
        Object content = msg.getContent();
        if (content instanceof Multipart mp) {
            for (int i = 0; i < mp.getCount(); i++) {
                BodyPart part = mp.getBodyPart(i);
                if (part.getFileName() != null && part.getFileName().endsWith(".ics")) {
                    try (InputStream is = part.getInputStream()) {
                        return new String(is.readAllBytes(), StandardCharsets.UTF_8);
                    }
                }
                if (part.getContent() instanceof Multipart nested) {
                    for (int j = 0; j < nested.getCount(); j++) {
                        BodyPart nestedPart = nested.getBodyPart(j);
                        if (nestedPart.getFileName() != null
                                && nestedPart.getFileName().endsWith(".ics")) {
                            try (InputStream is = nestedPart.getInputStream()) {
                                return new String(is.readAllBytes(), StandardCharsets.UTF_8);
                            }
                        }
                    }
                }
            }
        }
        return null;
    }
}
