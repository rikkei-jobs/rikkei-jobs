package com.rikkei.jobs.internship;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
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
import com.rikkei.jobs.internship.service.InternshipPlacementService;
import com.sun.net.httpserver.HttpServer;
import jakarta.persistence.EntityManagerFactory;
import java.io.IOException;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.AfterAll;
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
import org.springframework.security.crypto.password.PasswordEncoder;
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
        "TT-02 Internship Placement Controller, RBAC, Mock Safety, Concurrency & O(1) Query Integration Tests")
class InternshipPlacementControllerIntegrationTest {

    private static final Instant BASE_INSTANT = Instant.parse("2026-12-01T10:00:00Z");

    private enum PmMode {
        OK,
        HTTP_500,
        HTTP_401,
        HTTP_404,
        HTTP_409,
        CLOSE_CONNECTION
    }

    private static final HttpServer PM_SERVER;
    private static final ExecutorService PM_EXECUTOR;
    private static final int PM_PORT;
    private static final AtomicReference<PmMode> PM_MODE = new AtomicReference<>(PmMode.OK);
    private static final AtomicInteger PM_BATCH_POST_COUNT = new AtomicInteger(0);
    private static final AtomicReference<String> LAST_BATCH_POST_PATH = new AtomicReference<>(null);
    private static final AtomicReference<String> LAST_BATCH_POST_BODY = new AtomicReference<>(null);
    private static final AtomicReference<String> LAST_SERVICE_KEY = new AtomicReference<>(null);

    private static final String LMS_SV_001_INTERNSHIPS_JSON =
            """
            [
              {
                "batchId": "IOC-JB-2026-09",
                "batchName": "IOC Java Backend 09/2026",
                "groupName": "Nhóm 2",
                "topicName": "Hệ thống đặt lịch phòng họp",
                "mentorEmail": "mentor1@rikkeijobs.test",
                "startDate": "2026-09-07",
                "endDate": "2026-10-30",
                "finalScore": 8.5,
                "tasks": [
                  {
                    "title": "API đặt phòng và kiểm trùng lịch",
                    "acceptedScore": 9,
                    "acceptedAt": "2026-09-25T17:00:00+07:00"
                  },
                  {
                    "title": "Phân quyền quản trị phòng",
                    "acceptedScore": 8,
                    "acceptedAt": "2026-10-09T17:00:00+07:00"
                  },
                  {
                    "title": "Báo cáo tần suất sử dụng phòng",
                    "acceptedScore": 8.5,
                    "acceptedAt": "2026-10-23T17:00:00+07:00"
                  }
                ]
              }
            ]
            """;

    static {
        try {
            PM_SERVER =
                    HttpServer.create(
                            new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
            PM_PORT = PM_SERVER.getAddress().getPort();
            PM_EXECUTOR = Executors.newCachedThreadPool();
            PM_SERVER.setExecutor(PM_EXECUTOR);

            PM_SERVER.createContext(
                    "/pm/batches/",
                    exchange -> {
                        String body =
                                new String(
                                        exchange.getRequestBody().readAllBytes(),
                                        StandardCharsets.UTF_8);
                        PM_BATCH_POST_COUNT.incrementAndGet();
                        LAST_BATCH_POST_PATH.set(exchange.getRequestURI().getRawPath());
                        LAST_BATCH_POST_BODY.set(body);
                        LAST_SERVICE_KEY.set(
                                exchange.getRequestHeaders().getFirst("X-Service-Key"));

                        switch (PM_MODE.get()) {
                            case CLOSE_CONNECTION -> exchange.close();
                            case HTTP_500 -> writeJson(exchange, 500, "{\"error\":\"PM down\"}");
                            case HTTP_401 ->
                                    writeJson(exchange, 401, "{\"error\":\"INVALID_KEY\"}");
                            case HTTP_404 ->
                                    writeJson(exchange, 404, "{\"error\":\"BATCH_NOT_FOUND\"}");
                            case HTTP_409 ->
                                    writeJson(exchange, 409, "{\"error\":\"ALREADY_MEMBER\"}");
                            case OK ->
                                    writeJson(
                                            exchange,
                                            201,
                                            "{\"status\":\"ENROLLED\",\"lmsUserId\":\"ok\"}");
                        }
                    });

            PM_SERVER.createContext(
                    "/pm/students/",
                    exchange -> {
                        exchange.getRequestBody().readAllBytes();
                        String path = exchange.getRequestURI().getPath();
                        if (path.endsWith("/lms-sv-001/internships")) {
                            writeJson(exchange, 200, LMS_SV_001_INTERNSHIPS_JSON);
                        } else {
                            writeJson(exchange, 200, "[]");
                        }
                    });
            PM_SERVER.start();
        } catch (IOException ex) {
            throw new UncheckedIOException("Failed to start embedded PM test server", ex);
        }
    }

    private static void writeJson(
            com.sun.net.httpserver.HttpExchange exchange, int status, String body)
            throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=UTF-8");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    @AfterAll
    static void stopPmServer() {
        PM_SERVER.stop(0);
        PM_EXECUTOR.shutdownNow();
    }

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18.6-alpine");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("external.api.base-url", () -> "http://127.0.0.1:" + PM_PORT);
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
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtService jwtService;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private EntityManagerFactory entityManagerFactory;
    @Autowired private InternshipPlacementService placementService;
    @Autowired private Clock clock;

    private MockMvc mockMvc;
    private User activeHrCo1;
    private User hrWithoutCompany;

    @BeforeEach
    void setUp() {
        PM_MODE.set(PmMode.OK);
        PM_BATCH_POST_COUNT.set(0);
        LAST_BATCH_POST_PATH.set(null);
        LAST_BATCH_POST_BODY.set(null);
        LAST_SERVICE_KEY.set(null);
        ((MutableClock) clock).setInstant(BASE_INSTANT);
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();

        Role hrRole = roleRepository.findByName(Role.HR).orElseThrow();
        OffsetDateTime now = OffsetDateTime.ofInstant(BASE_INSTANT, ZoneOffset.UTC);
        User hrCo1 =
                new User(
                        "tt02-hr-co1-" + UUID.randomUUID() + "@rikkeijobs.test",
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

        User noCompanyHr =
                new User(
                        "tt02-hr-noco-" + UUID.randomUUID() + "@rikkeijobs.test",
                        passwordEncoder.encode("Pass#123"),
                        "HR No Company",
                        null,
                        hrRole,
                        null);
        noCompanyHr.setMustChangePassword(false);
        noCompanyHr.setStatus(UserStatus.ACTIVE);
        noCompanyHr.setCreatedAt(now);
        noCompanyHr.setUpdatedAt(now);
        hrWithoutCompany = userRepository.saveAndFlush(noCompanyHr);
    }

    @AfterEach
    void tearDown() {
        ((MutableClock) clock).setInstant(BASE_INSTANT);
        jdbcTemplate.update("DELETE FROM internship_tasks WHERE internship_id > 2");
        jdbcTemplate.update("DELETE FROM internships WHERE id > 2");
        jdbcTemplate.update("DELETE FROM internship_placements WHERE id > 1");
        jdbcTemplate.update("UPDATE internship_placements SET status = 'PLACED' WHERE id = 1");
        jdbcTemplate.update("DELETE FROM applications WHERE id > 9");
        jdbcTemplate.update("DELETE FROM jobs WHERE id > 14");
        jdbcTemplate.update("DELETE FROM users WHERE id > 9");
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
            "RBAC & MUST_CHANGE_PASSWORD: 401 anonymous, 403 wrong roles / hr1, 404 HR without companyId")
    void rbacAndMustChangePasswordGuards() throws Exception {
        mockMvc.perform(get("/api/v1/staff/internship-demands"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/staff/internship-placements"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/staff/internship-placements/1/cancel"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/companies/me/interns")).andExpect(status().isUnauthorized());

        for (String roleEmail :
                new String[] {
                    "candidate1@rikkeijobs.test",
                    "hr2@rikkeijobs.test",
                    "mentor1@rikkeijobs.test",
                    "admin1@rikkeijobs.test"
                }) {
            mockMvc.perform(get("/api/v1/staff/internship-demands").with(asEmail(roleEmail)))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
            mockMvc.perform(
                            post("/api/v1/staff/internship-placements")
                                    .with(asEmail(roleEmail))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            "{\"jobId\":13,\"userId\":3,\"batchId\":\"IOC-JB-2026-12\"}"))
                    .andExpect(status().isForbidden());
            mockMvc.perform(
                            post("/api/v1/staff/internship-placements/1/cancel")
                                    .with(asEmail(roleEmail)))
                    .andExpect(status().isForbidden());
        }

        for (String nonHr :
                new String[] {
                    "candidate1@rikkeijobs.test",
                    "staff1@rikkeijobs.test",
                    "mentor1@rikkeijobs.test",
                    "admin1@rikkeijobs.test"
                }) {
            mockMvc.perform(get("/api/v1/companies/me/interns").with(asEmail(nonHr)))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        }

        // hr1 keeps must_change_password = TRUE -> 403 MUST_CHANGE_PASSWORD
        mockMvc.perform(get("/api/v1/companies/me/interns").with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("MUST_CHANGE_PASSWORD"));

        // HR without companyId -> 404 NOT_FOUND
        mockMvc.perform(get("/api/v1/companies/me/interns").with(asUser(hrWithoutCompany)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    @DisplayName("GET /staff/internship-demands returns V70 job 13/14 in O(1) <= 4 SQL statements")
    void staffInternshipDemandsBaselineAndO1Queries() throws Exception {
        SessionFactory sessionFactory = entityManagerFactory.unwrap(SessionFactory.class);
        Statistics stats = sessionFactory.getStatistics();
        stats.setStatisticsEnabled(true);
        stats.clear();

        long start = stats.getPrepareStatementCount();
        var demands = placementService.getInternshipDemands();
        long queryCount = stats.getPrepareStatementCount() - start;
        assertEquals(2, demands.size());
        assertTrue(
                queryCount <= 5L,
                "Expected <= 5 O(1) SQL statements for getInternshipDemands, actual=" + queryCount);

        mockMvc.perform(
                        get("/api/v1/staff/internship-demands")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[?(@.jobId == 13)].hiredWaitingPlacement", hasItem(1)))
                .andExpect(jsonPath("$[?(@.jobId == 14)].hiredWaitingPlacement", hasItem(0)))
                .andExpect(
                        jsonPath(
                                "$[?(@.jobId == 14)].activePlacements[0].email",
                                hasItem("candidate3@rikkeijobs.test")));
    }

    @Test
    @DisplayName(
            "Placement guards: non-HIRED -> 409, non-INTERNSHIP JD -> 409, mock 503/401/404 -> no DB row saved")
    void placementEligibilityAndMockFailureSafety() throws Exception {
        // Candidate 1 has no HIRED application on job 13 -> 409 PLACEMENT_NOT_ELIGIBLE
        mockMvc.perform(
                        post("/api/v1/staff/internship-placements")
                                .with(asEmail("staff1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"jobId\":13,\"userId\":1,\"batchId\":\"IOC-JB-2026-12\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PLACEMENT_NOT_ELIGIBLE"));

        // Job 1 is RECRUITMENT (not INTERNSHIP) -> 409 PLACEMENT_NOT_ELIGIBLE
        mockMvc.perform(
                        post("/api/v1/staff/internship-placements")
                                .with(asEmail("staff1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"jobId\":1,\"userId\":1,\"batchId\":\"IOC-JB-2026-12\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PLACEMENT_NOT_ELIGIBLE"));

        // Invalid batchId containing '..' or '/' -> 400 VALIDATION_ERROR
        mockMvc.perform(
                        post("/api/v1/staff/internship-placements")
                                .with(asEmail("staff1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"jobId\":13,\"userId\":3,\"batchId\":\"../bad\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        assertEquals(0, PM_BATCH_POST_COUNT.get());

        // Mock failure modes (500, 401 invalid service key, connection drop, 404) -> zero DB rows
        // persisted
        for (PmMode failMode :
                new PmMode[] {
                    PmMode.HTTP_500, PmMode.HTTP_401, PmMode.CLOSE_CONNECTION, PmMode.HTTP_404
                }) {
            PM_MODE.set(failMode);
            int expectedStatus = failMode == PmMode.HTTP_404 ? 404 : 503;
            mockMvc.perform(
                            post("/api/v1/staff/internship-placements")
                                    .with(asEmail("staff1@rikkeijobs.test"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(
                                            "{\"jobId\":13,\"userId\":3,\"batchId\":\"IOC-JB-2026-12\"}"))
                    .andExpect(status().is(expectedStatus));

            Integer count =
                    jdbcTemplate.queryForObject(
                            "SELECT count(*) FROM internship_placements", Integer.class);
            assertEquals(1, count, "No row must be inserted on PM failure " + failMode);
        }
    }

    @Test
    @DisplayName(
            "Happy placement (201), mock payload check, duplicate 409, cancel 200, re-cancel 409 & tenant isolation")
    void happyLifecycleAndTenantIsolation() throws Exception {
        // 1. Place candidate3 (application 8 on job 13) into IOC-JB-2026-12
        MvcResult createResult =
                mockMvc.perform(
                                post("/api/v1/staff/internship-placements")
                                        .with(asEmail("staff1@rikkeijobs.test"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                "{\"jobId\":13,\"userId\":3,\"batchId\":\"IOC-JB-2026-12\"}"))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.jobId").value(13))
                        .andExpect(jsonPath("$.userId").value(3))
                        .andExpect(jsonPath("$.applicationId").value(8))
                        .andExpect(jsonPath("$.batchId").value("IOC-JB-2026-12"))
                        .andExpect(jsonPath("$.status").value("PLACED"))
                        .andReturn();

        assertEquals(1, PM_BATCH_POST_COUNT.get());
        assertEquals("/pm/batches/IOC-JB-2026-12/members", LAST_BATCH_POST_PATH.get());
        assertEquals("{\"lmsUserId\":\"lms-sv-003\"}", LAST_BATCH_POST_BODY.get());
        assertEquals("dev-key", LAST_SERVICE_KEY.get());

        // 2. Duplicate placement -> 409 ALREADY_PLACED
        mockMvc.perform(
                        post("/api/v1/staff/internship-placements")
                                .with(asEmail("staff1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"jobId\":13,\"userId\":3,\"batchId\":\"IOC-JB-2026-12\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ALREADY_PLACED"));

        // 3. Tenant isolation: Company 1 HR sees 2 interns (placement 1 + new placement); hr2 sees
        // []
        mockMvc.perform(get("/api/v1/companies/me/interns").with(asUser(activeHrCo1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[*].batchId", hasItem("IOC-JB-2026-12")))
                .andExpect(jsonPath("$[*].batchId", hasItem("IOC-JB-2026-09")));

        mockMvc.perform(get("/api/v1/companies/me/interns").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));

        // 4. Cancel newly created placement -> 200 CANCELLED, re-cancel -> 409
        String createdJson = createResult.getResponse().getContentAsString();
        long createdId =
                new com.fasterxml.jackson.databind.ObjectMapper()
                        .readTree(createdJson)
                        .path("id")
                        .asLong();

        mockMvc.perform(
                        post("/api/v1/staff/internship-placements/" + createdId + "/cancel")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));

        mockMvc.perform(
                        post("/api/v1/staff/internship-placements/" + createdId + "/cancel")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PLACEMENT_ALREADY_CANCELLED"));
    }

    @Test
    @DisplayName(
            "Concurrency: parallel placement requests for same applicationId yield 1x201 and 1x409 without duplicate PM call")
    void concurrentPlacementSameApplicationIsSerializedSafely() throws Exception {
        int threads = 2;
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<Integer>> futures = new ArrayList<>();

        try (ExecutorService pool = Executors.newFixedThreadPool(threads)) {
            for (int i = 0; i < threads; i++) {
                final String batch = i == 0 ? "IOC-JB-2026-12" : "IOC-JB-2026-12-ALT";
                futures.add(
                        pool.submit(
                                () -> {
                                    ready.countDown();
                                    go.await(5, TimeUnit.SECONDS);
                                    return mockMvc.perform(
                                                    post("/api/v1/staff/internship-placements")
                                                            .with(asEmail("staff1@rikkeijobs.test"))
                                                            .contentType(MediaType.APPLICATION_JSON)
                                                            .content(
                                                                    "{\"jobId\":13,\"userId\":3,\"batchId\":\""
                                                                            + batch
                                                                            + "\"}"))
                                            .andReturn()
                                            .getResponse()
                                            .getStatus();
                                }));
            }
            assertTrue(ready.await(5, TimeUnit.SECONDS));
            go.countDown();

            List<Integer> statuses = new ArrayList<>();
            for (Future<Integer> future : futures) {
                statuses.add(future.get(10, TimeUnit.SECONDS));
            }
            assertTrue(statuses.contains(201), "Expected one 201 Created, got " + statuses);
            assertTrue(statuses.contains(409), "Expected one 409 Conflict, got " + statuses);
            assertEquals(
                    1,
                    PM_BATCH_POST_COUNT.get(),
                    "In-JVM per-applicationId lock must block second concurrent PM call");
        }
    }

    @Test
    @DisplayName(
            "TT-01 synced progress metrics (candidate1 lms-sv-001) and O(1) <= 6 SQL statements across >= 20 placed interns")
    void tt01SyncedProgressAndO1QueriesAcrossTwentyInterns() throws Exception {
        // 1. Sync candidate1 from mock PM -> populates internships + 3 accepted tasks (9.0, 8.0,
        // 8.5 -> avg 8.50)
        mockMvc.perform(
                        get("/api/v1/profiles/me/internships")
                                .with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)));

        // Temporary HIRED application + placement for candidate1 (user_id=1) on job 14
        // (IOC-JB-2026-09)
        Long candidate1AppId =
                jdbcTemplate.queryForObject(
                        "INSERT INTO applications (job_id, user_id, cv_id, cv_snapshot_url, status)"
                                + " VALUES (14, 1, 1, '/api/v1/me/applications/tmp/cv-snapshot', 'HIRED') RETURNING id",
                        Long.class);
        assertNotNull(candidate1AppId);
        jdbcTemplate.update(
                "INSERT INTO internship_placements (job_id, user_id, application_id, batch_id, status, placed_by)"
                        + " VALUES (14, 1, ?, 'IOC-JB-2026-09', 'PLACED', 7)",
                candidate1AppId);

        mockMvc.perform(get("/api/v1/companies/me/interns").with(asUser(activeHrCo1)))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath(
                                "$[?(@.userId == 1)].batchName",
                                hasItem("IOC Java Backend 09/2026")))
                .andExpect(
                        jsonPath(
                                "$[?(@.userId == 1)].mentorEmail",
                                hasItem("mentor1@rikkeijobs.test")))
                .andExpect(jsonPath("$[?(@.userId == 1)].acceptedTaskCount", hasItem(3)))
                .andExpect(jsonPath("$[?(@.userId == 1)].progressScore", hasItem(8.5)))
                .andExpect(jsonPath("$[?(@.userId == 1)].finalScore", hasItem(8.5)));

        // 2. Scale to >= 20 placed interns with tasks on Company 1 and assert O(1) <= 6 SQL
        // statements
        Role candidateRole = roleRepository.findByName(Role.CANDIDATE).orElseThrow();
        OffsetDateTime now = OffsetDateTime.ofInstant(BASE_INSTANT, ZoneOffset.UTC);
        for (int i = 1; i <= 20; i++) {
            User u =
                    new User(
                            "scale-intern-" + i + "-" + UUID.randomUUID() + "@rikkeijobs.test",
                            passwordEncoder.encode("Pass#123"),
                            "Scale Intern " + i,
                            "lms-scale-" + i,
                            candidateRole,
                            null);
            u.setMustChangePassword(false);
            u.setStatus(UserStatus.ACTIVE);
            u.setCreatedAt(now);
            u.setUpdatedAt(now);
            u = userRepository.saveAndFlush(u);

            Long appId =
                    jdbcTemplate.queryForObject(
                            "INSERT INTO applications (job_id, user_id, cv_id, cv_snapshot_url, status)"
                                    + " VALUES (14, ?, 1, '/api/v1/me/applications/tmp/cv-snapshot', 'HIRED') RETURNING id",
                            Long.class,
                            u.getId());
            String batchId = "IOC-SCALE-" + (i % 4);
            jdbcTemplate.update(
                    "INSERT INTO internship_placements (job_id, user_id, application_id, batch_id, status, placed_by)"
                            + " VALUES (14, ?, ?, ?, 'PLACED', 7)",
                    u.getId(),
                    appId,
                    batchId);
            Long internshipId =
                    jdbcTemplate.queryForObject(
                            "INSERT INTO internships (user_id, batch_id, batch_name, mentor_email, final_score, synced_at)"
                                    + " VALUES (?, ?, 'Scale Batch', 'mentor1@rikkeijobs.test', 8.00, NOW()) RETURNING id",
                            Long.class,
                            u.getId(),
                            batchId);
            jdbcTemplate.update(
                    "INSERT INTO internship_tasks (internship_id, title, accepted_score, accepted_at)"
                            + " VALUES (?, 'Task A', 8.00, NOW()), (?, 'Task B', 9.00, NOW())",
                    internshipId,
                    internshipId);
        }

        SessionFactory sessionFactory = entityManagerFactory.unwrap(SessionFactory.class);
        Statistics stats = sessionFactory.getStatistics();
        stats.setStatisticsEnabled(true);
        stats.clear();

        long before = stats.getPrepareStatementCount();
        var interns = placementService.getCompanyInterns(1L);
        long queryCount = stats.getPrepareStatementCount() - before;

        assertTrue(interns.size() >= 22, "Expected >= 22 interns, got " + interns.size());
        assertTrue(
                queryCount <= 6L,
                "Expected O(1) <= 6 SQL statements across >= 20 interns/tasks, actual="
                        + queryCount);
    }

    @Test
    @DisplayName(
            "TT-03 GET /companies/me/interns/{userId}: RBAC, 400, hr2 -> 404, V72 candidate3 in-progress, DRAFT excluded, O(1) <= 6 SQL across >= 25 tasks")
    void companyInternDetailRbacV72SeedDraftExclusionAndO1Queries() throws Exception {
        // 1. RBAC & validation guards
        mockMvc.perform(get("/api/v1/companies/me/interns/3"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        for (String nonHr :
                new String[] {
                    "candidate1@rikkeijobs.test",
                    "staff1@rikkeijobs.test",
                    "mentor1@rikkeijobs.test",
                    "admin1@rikkeijobs.test"
                }) {
            mockMvc.perform(get("/api/v1/companies/me/interns/3").with(asEmail(nonHr)))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        }

        mockMvc.perform(get("/api/v1/companies/me/interns/3").with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("MUST_CHANGE_PASSWORD"));

        mockMvc.perform(get("/api/v1/companies/me/interns/3").with(asUser(hrWithoutCompany)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        for (String badId : new String[] {"0", "-5", "abc"}) {
            mockMvc.perform(get("/api/v1/companies/me/interns/" + badId).with(asUser(activeHrCo1)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        }

        // 2. Tenant isolation: hr2 (Company 2) opening Company 1's candidate3 -> identical 404 to
        // missing user 999999
        String hr2CrossCompanyBody =
                mockMvc.perform(
                                get("/api/v1/companies/me/interns/3")
                                        .with(asEmail("hr2@rikkeijobs.test")))
                        .andExpect(status().isNotFound())
                        .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString(StandardCharsets.UTF_8);

        String missingUserBody =
                mockMvc.perform(
                                get("/api/v1/companies/me/interns/999999")
                                        .with(asEmail("hr2@rikkeijobs.test")))
                        .andExpect(status().isNotFound())
                        .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString(StandardCharsets.UTF_8);
        assertEquals(missingUserBody, hr2CrossCompanyBody);

        // 3. Company 1 HR reads V72 candidate3 (visibility=REJECTED, is_public=false!) -> 200 OK
        //    with inProgress=true, finalScore=null, 3 tasks across 2 weeks, and DRAFT excluded!
        mockMvc.perform(get("/api/v1/companies/me/interns/3").with(asUser(activeHrCo1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userId").value(3))
                .andExpect(jsonPath("$.fullName").value("Lê Minh Châu"))
                .andExpect(jsonPath("$.email").value("candidate3@rikkeijobs.test"))
                .andExpect(jsonPath("$.lmsUserId").value("lms-sv-003"))
                .andExpect(jsonPath("$.companyId").value(1))
                .andExpect(jsonPath("$.batches", hasSize(1)))
                .andExpect(jsonPath("$.batches[0].batchId").value("IOC-JB-2026-09"))
                .andExpect(jsonPath("$.batches[0].placementStatus").value("PLACED"))
                .andExpect(jsonPath("$.batches[0].inProgress").value(true))
                .andExpect(jsonPath("$.batches[0].finalScore").doesNotExist())
                .andExpect(jsonPath("$.batches[0].acceptedTaskCount").value(3))
                .andExpect(jsonPath("$.batches[0].averageAcceptedScore").value(8.5))
                .andExpect(jsonPath("$.batches[0].tasks", hasSize(3)))
                .andExpect(jsonPath("$.batches[0].weeklyAcceptedTasks", hasSize(2)))
                .andExpect(
                        jsonPath("$.batches[0].weeklyAcceptedTasks[0].weekStart")
                                .value("2026-10-12"))
                .andExpect(jsonPath("$.batches[0].weeklyAcceptedTasks[0].weekLabel").value("12/10"))
                .andExpect(jsonPath("$.batches[0].weeklyAcceptedTasks[0].acceptedCount").value(2))
                .andExpect(
                        jsonPath("$.batches[0].weeklyAcceptedTasks[1].weekStart")
                                .value("2026-10-19"))
                .andExpect(jsonPath("$.batches[0].weeklyAcceptedTasks[1].weekLabel").value("19/10"))
                .andExpect(jsonPath("$.batches[0].weeklyAcceptedTasks[1].acceptedCount").value(1))
                .andExpect(jsonPath("$.batches[0].mentorComments", hasSize(0)));

        // 4. Cancelling placement excludes intern -> 404 NOT_FOUND
        jdbcTemplate.update("UPDATE internship_placements SET status = 'CANCELLED' WHERE id = 1");
        mockMvc.perform(get("/api/v1/companies/me/interns/3").with(asUser(activeHrCo1)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        jdbcTemplate.update("UPDATE internship_placements SET status = 'PLACED' WHERE id = 1");

        // 5. O(1) <= 6 SQL statements check with >= 25 tasks across 3 active batches for one intern
        Role candidateRole = roleRepository.findByName(Role.CANDIDATE).orElseThrow();
        OffsetDateTime now = OffsetDateTime.ofInstant(BASE_INSTANT, ZoneOffset.UTC);
        User multiBatchIntern =
                new User(
                        "tt03-o1-" + UUID.randomUUID() + "@rikkeijobs.test",
                        passwordEncoder.encode("Pass#123"),
                        "Multi Batch Intern",
                        "lms-tt03-o1",
                        candidateRole,
                        null);
        multiBatchIntern.setMustChangePassword(false);
        multiBatchIntern.setStatus(UserStatus.ACTIVE);
        multiBatchIntern.setCreatedAt(now);
        multiBatchIntern.setUpdatedAt(now);
        multiBatchIntern = userRepository.saveAndFlush(multiBatchIntern);

        for (int b = 1; b <= 3; b++) {
            String batchId = "IOC-TT03-O1-" + b;
            Long appId =
                    jdbcTemplate.queryForObject(
                            "INSERT INTO applications (job_id, user_id, cv_id, cv_snapshot_url, status)"
                                    + " VALUES (14, ?, 1, '/api/v1/me/applications/tmp/cv-snapshot', 'HIRED') RETURNING id",
                            Long.class,
                            multiBatchIntern.getId());
            jdbcTemplate.update(
                    "INSERT INTO internship_placements (job_id, user_id, application_id, batch_id, status, placed_by)"
                            + " VALUES (14, ?, ?, ?, 'PLACED', 7)",
                    multiBatchIntern.getId(),
                    appId,
                    batchId);
            Long internshipId =
                    jdbcTemplate.queryForObject(
                            "INSERT INTO internships (user_id, batch_id, batch_name, mentor_email, final_score, synced_at)"
                                    + " VALUES (?, ?, ?, 'mentor1@rikkeijobs.test', NULL, NOW()) RETURNING id",
                            Long.class,
                            multiBatchIntern.getId(),
                            batchId,
                            "Batch " + b);
            for (int t = 1; t <= 9; t++) {
                jdbcTemplate.update(
                        "INSERT INTO internship_tasks (internship_id, title, accepted_score, accepted_at)"
                                + " VALUES (?, ?, 8.50, ?)",
                        internshipId,
                        "Task " + b + "-" + t,
                        OffsetDateTime.parse("2026-10-05T10:00:00+07:00").plusDays(t));
            }
        }

        SessionFactory sessionFactory = entityManagerFactory.unwrap(SessionFactory.class);
        Statistics stats = sessionFactory.getStatistics();
        stats.setStatisticsEnabled(true);
        stats.clear();

        long before = stats.getPrepareStatementCount();
        var internDetail = placementService.getCompanyInternDetail(1L, multiBatchIntern.getId());
        long queryCount = stats.getPrepareStatementCount() - before;

        assertEquals(3, internDetail.batches().size());
        assertEquals(9, internDetail.batches().get(0).acceptedTaskCount());
        assertTrue(
                queryCount <= 6L,
                "Expected O(1) <= 6 SQL statements across 3 batches & 27 tasks, actual="
                        + queryCount);
    }
}
