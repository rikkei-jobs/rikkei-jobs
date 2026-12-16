package com.rikkei.jobs.recruitment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.identity.model.User;
import com.rikkei.jobs.identity.repository.UserRepository;
import com.rikkei.jobs.identity.security.JwtService;
import com.rikkei.jobs.recruitment.dto.JobBoardResponse;
import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.service.RecruitmentBoardService;
import jakarta.persistence.EntityManagerFactory;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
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
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"spring.jpa.properties.hibernate.generate_statistics=true"})
@Testcontainers
@ActiveProfiles("dev")
@DisplayName(
        "UT-04 End-to-End Kanban Board, Index, O(1) Query Invariance, Transition & STAFF Read-Only Integration Tests")
class RecruitmentBoardIntegrationTest {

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
    @Autowired private ApplicationRepository applicationRepository;
    @Autowired private RecruitmentBoardService recruitmentBoardService;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private EntityManagerFactory entityManagerFactory;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @AfterEach
    void tearDown() {
        jdbcTemplate.update(
                "UPDATE users SET must_change_password = true WHERE email = 'hr1@rikkeijobs.test'");
        jdbcTemplate.update("DELETE FROM applications WHERE job_id IN (9401, 9402, 9403)");
        jdbcTemplate.update("DELETE FROM job_skills WHERE job_id IN (9401, 9402, 9403)");
        jdbcTemplate.update("DELETE FROM jobs WHERE id IN (9401, 9402, 9403)");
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
            "Verifies idx_applications_job_status, O(1) SQL count invariance (no N+1), UT-06 nextInterviewAt, transition rules, and STAFF read-only")
    void fullKanbanBoardAndRoleSecurityFlow() throws Exception {
        // 1. Verify composite index applications(job_id, status, ...) exists from V67 migration
        Boolean hasCompositeIndex =
                jdbcTemplate.queryForObject(
                        """
                        SELECT EXISTS(
                            SELECT 1 FROM pg_indexes
                            WHERE tablename = 'applications'
                              AND indexname = 'idx_applications_job_status'
                              AND indexdef LIKE '%(job_id, status%'
                        )
                        """,
                        Boolean.class);
        assertTrue(
                Boolean.TRUE.equals(hasCompositeIndex),
                "Composite index idx_applications_job_status(job_id, status) must exist");

        // 2. Verify paginated HR & STAFF selector APIs return PageResponse DB data
        mockMvc.perform(get("/api/v1/hr/jobs?page=1&size=20").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[?(@.id==2)].companyId").value(2))
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.size").value(20));

        mockMvc.perform(
                        get("/api/v1/staff/companies?page=1&size=20")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[?(@.id==2)]").exists())
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.size").value(20));

        mockMvc.perform(
                        get("/api/v1/staff/companies?page=0&size=20")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(
                        get("/api/v1/staff/companies?page=1&size=101")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(
                        get("/api/v1/staff/companies/2/jobs?page=1&size=20")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[?(@.id==2)]").exists())
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.size").value(20));

        mockMvc.perform(
                        get("/api/v1/staff/companies/999999/jobs?page=1&size=20")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        // 3. Cross-company active HR -> 404 byte-identical to missing JD (zero IDOR oracle);
        // Candidate / Mentor / Admin -> 403
        jdbcTemplate.update(
                "UPDATE users SET must_change_password = false WHERE email = 'hr1@rikkeijobs.test'");
        String crossCompany404Body =
                mockMvc.perform(get("/api/v1/jobs/2/board").with(asEmail("hr1@rikkeijobs.test")))
                        .andExpect(status().isNotFound())
                        .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        String missingJob404Body =
                mockMvc.perform(
                                get("/api/v1/jobs/999999/board")
                                        .with(asEmail("hr1@rikkeijobs.test")))
                        .andExpect(status().isNotFound())
                        .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertEquals(
                missingJob404Body,
                crossCompany404Body,
                "Cross-company HR 404 payload MUST be byte-identical to non-existent job 404 payload");
        mockMvc.perform(get("/api/v1/jobs/2/board").with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/jobs/2/board").with(asEmail("mentor1@rikkeijobs.test")))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/jobs/2/board").with(asEmail("admin1@rikkeijobs.test")))
                .andExpect(status().isForbidden());

        // 4. Create isolated JDs for N=1 vs N=5 O(1) query invariance and UT-06 schedule hydration
        jdbcTemplate.update(
                """
                INSERT INTO jobs (id, title, company_id, company_name, location, salary_range, status, deadline, description)
                VALUES
                    (9401, 'UT-04 Board No-Skills Job', 2, 'FPT Software', 'Đà Nẵng', '18M', 'APPROVED', '2027-12-31 23:59:59+07', 'No skills JD'),
                    (9402, 'UT-04 Board 1-Card Job', 2, 'FPT Software', 'Đà Nẵng', '20M', 'APPROVED', '2027-12-31 23:59:59+07', '1 card JD'),
                    (9403, 'UT-04 Board 5-Card Job', 2, 'FPT Software', 'Đà Nẵng', '22M', 'APPROVED', '2027-12-31 23:59:59+07', '5 card JD')
                ON CONFLICT (id) DO NOTHING
                """);
        jdbcTemplate.update(
                """
                INSERT INTO job_skills (job_id, skill_code, required_level, mandatory)
                VALUES
                    (9402, 'JAVA', 80, true),
                    (9403, 'JAVA', 80, true)
                """);

        // Job 9401 (no skills): 3 cards + active UT-06 schedule on INTERVIEW card
        Application appSub =
                applicationRepository.save(
                        new Application(
                                9401L,
                                1L,
                                801L,
                                "cv-an.pdf",
                                "Board candidate 1",
                                ApplicationStatus.SUBMITTED));
        Application appInterview =
                applicationRepository.save(
                        new Application(
                                9401L,
                                2L,
                                802L,
                                "cv-binh.pdf",
                                "Board candidate 2",
                                ApplicationStatus.INTERVIEW));
        applicationRepository.save(
                new Application(
                        9401L,
                        3L,
                        803L,
                        "cv-chau.pdf",
                        "Board candidate 3",
                        ApplicationStatus.REJECTED));

        OffsetDateTime futureInterviewStart =
                OffsetDateTime.now(ZoneOffset.UTC).plusDays(3).withNano(0);
        OffsetDateTime futureInterviewEnd = futureInterviewStart.plusHours(1);
        Long roundId =
                jdbcTemplate.queryForObject(
                        """
                        INSERT INTO interview_rounds (application_id, round_no, name, interviewer_email, result)
                        VALUES (?, 1, 'Vòng 1', 'interviewer@fpt.test', 'PENDING')
                        RETURNING id
                        """,
                        Long.class,
                        appInterview.getId());
        Long slotId =
                jdbcTemplate.queryForObject(
                        """
                        INSERT INTO interview_slots (round_id, start_at, end_at, status)
                        VALUES (?, ?, ?, 'PICKED')
                        RETURNING id
                        """,
                        Long.class,
                        roundId,
                        futureInterviewStart,
                        futureInterviewEnd);
        jdbcTemplate.update(
                """
                INSERT INTO interview_schedules (round_id, slot_id, meet_url, status)
                VALUES (?, ?, 'https://meet.rikkei.edu.vn/ut04-test', 'SCHEDULED')
                """,
                roundId,
                slotId);

        // Job 9402 (with skills): N = 1 card
        applicationRepository.save(
                new Application(
                        9402L, 1L, 804L, "cv-n1.pdf", "Card 1", ApplicationStatus.SUBMITTED));

        // Job 9403 (with skills): N = 5 cards
        applicationRepository.save(
                new Application(
                        9403L, 1L, 805L, "cv-n5-1.pdf", "Card 1", ApplicationStatus.SUBMITTED));
        applicationRepository.save(
                new Application(
                        9403L, 2L, 806L, "cv-n5-2.pdf", "Card 2", ApplicationStatus.SCREENING));
        applicationRepository.save(
                new Application(
                        9403L, 3L, 807L, "cv-n5-3.pdf", "Card 3", ApplicationStatus.INTERVIEW));
        applicationRepository.save(
                new Application(9403L, 1L, 808L, "cv-n5-4.pdf", "Card 4", ApplicationStatus.HIRED));
        applicationRepository.save(
                new Application(
                        9403L, 2L, 809L, "cv-n5-5.pdf", "Card 5", ApplicationStatus.REJECTED));

        // 5. Assert O(1) constant SQL statement count (N=1 == N=5, <= 7 with skills, <= 5 without
        // skills)
        User hr2User = userRepository.findByEmail("hr2@rikkeijobs.test").orElseThrow();
        UserPrincipal hr2Principal =
                new UserPrincipal(hr2User.getId(), hr2User.getEmail(), "HR", 2L, false);

        Statistics stats = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        stats.setStatisticsEnabled(true);

        stats.clear();
        JobBoardResponse noSkillsBoard = recruitmentBoardService.getJobBoard(9401L, hr2Principal);
        long queryCountNoSkills = stats.getPrepareStatementCount();
        assertTrue(
                queryCountNoSkills <= 5L,
                "Expected <= 5 prepared SQL statements when job has no skills, got: "
                        + queryCountNoSkills);

        stats.clear();
        JobBoardResponse oneCardBoard = recruitmentBoardService.getJobBoard(9402L, hr2Principal);
        long queryCountOne = stats.getPrepareStatementCount();

        stats.clear();
        JobBoardResponse fiveCardBoard = recruitmentBoardService.getJobBoard(9403L, hr2Principal);
        long queryCountFive = stats.getPrepareStatementCount();

        assertEquals(
                queryCountOne,
                queryCountFive,
                "Query count MUST be invariant between N=1 ("
                        + queryCountOne
                        + ") and N=5 ("
                        + queryCountFive
                        + ") cards (zero N+1)");
        // O(1) constant upper bound: 1 jobs + 1 board native + 2 users/roles batch
        // + 2 job_skills/skills + 2 skill_scores/skills = 8 SQL statements regardless of N.
        assertTrue(
                queryCountFive <= 8L,
                "Expected <= 8 O(1) prepared SQL statements for 6-column board with skills, got: "
                        + queryCountFive);
        assertEquals(6, oneCardBoard.columns().size());
        assertEquals(6, fiveCardBoard.columns().size());

        // Verify UT-06 SCHEDULED interview slot surfaced as nextInterviewAt
        var interviewCard = noSkillsBoard.columns().get(2).items().get(0);
        assertNotNull(
                interviewCard.nextInterviewAt(),
                "nextInterviewAt must hydrate from active UT-06 SCHEDULED interview_schedules");
        assertEquals(futureInterviewStart.toInstant(), interviewCard.nextInterviewAt().toInstant());

        // 6. Verify HTTP GET /api/v1/jobs/{id}/board returns 6 columns
        mockMvc.perform(get("/api/v1/jobs/9401/board").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.readOnly").value(false))
                .andExpect(jsonPath("$.columns.length()").value(6))
                .andExpect(jsonPath("$.columns[0].status").value("SUBMITTED"))
                .andExpect(jsonPath("$.columns[0].count").value(1));

        // 7. Invalid drag-drop SUBMITTED -> OFFER with required note returns 409 INVALID_TRANSITION
        mockMvc.perform(
                        post("/api/v1/applications/{id}/transition", appSub.getId())
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"toStatus\":\"OFFER\",\"note\":\"Thử chuyển sai luật từ Kanban\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INVALID_TRANSITION"));

        // 8. Valid drag-drop SUBMITTED -> SCREENING persists on subsequent GET /board (F5)
        mockMvc.perform(
                        post("/api/v1/applications/{id}/transition", appSub.getId())
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"toStatus\":\"SCREENING\",\"note\":\"Chuyển trạng thái từ bảng Kanban\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SCREENING"));

        mockMvc.perform(get("/api/v1/jobs/9401/board").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns[0].count").value(0))
                .andExpect(jsonPath("$.columns[1].status").value("SCREENING"))
                .andExpect(jsonPath("$.columns[1].count").value(1));

        // 9. STAFF gets readOnly=true on board and is blocked (403) from mutating
        mockMvc.perform(get("/api/v1/jobs/9401/board").with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.readOnly").value(true));

        mockMvc.perform(
                        post("/api/v1/applications/{id}/transition", appSub.getId())
                                .with(asEmail("staff1@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"toStatus\":\"INTERVIEW\",\"note\":\"Staff blocked\"}"))
                .andExpect(status().isForbidden());
    }
}
