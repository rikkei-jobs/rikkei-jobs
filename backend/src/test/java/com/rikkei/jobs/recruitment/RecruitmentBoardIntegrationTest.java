package com.rikkei.jobs.recruitment;

import static org.junit.jupiter.api.Assertions.assertEquals;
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
import com.rikkei.jobs.recruitment.model.Application;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import com.rikkei.jobs.recruitment.repository.ApplicationRepository;
import com.rikkei.jobs.recruitment.service.RecruitmentBoardService;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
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
        "UT-04 End-to-End Kanban Board, Index, No-N+1, Transition & STAFF Read-Only Integration Tests")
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
            "Verifies idx_applications_job_status, constant SQL count (no N+1), HR/STAFF selectors, transition rules, and STAFF read-only enforcement")
    void fullKanbanBoardAndRoleSecurityFlow() throws Exception {
        // 1. Verify composite index applications(job_id, status, ...) exists from V21 migration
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

        // 2. Verify HR & STAFF selector APIs return DB data
        mockMvc.perform(get("/api/v1/companies/me/jobs").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id==2)].companyId").value(2));

        mockMvc.perform(get("/api/v1/staff/companies").with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id==2)]").exists());

        mockMvc.perform(
                        get("/api/v1/staff/companies/2/jobs")
                                .with(asEmail("staff1@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id==2)]").exists());

        // 3. Cross-company active HR (must_change_password = false) cannot view JD of another
        // company -> 404; Candidate -> 403
        jdbcTemplate.update(
                "UPDATE users SET must_change_password = false WHERE email = 'hr1@rikkeijobs.test'");
        mockMvc.perform(get("/api/v1/jobs/2/board").with(asEmail("hr1@rikkeijobs.test")))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/jobs/2/board").with(asEmail("candidate1@rikkeijobs.test")))
                .andExpect(status().isForbidden());

        // 4. Create an isolated JD with multiple applications to test drag-drop + F5 + query count
        jdbcTemplate.update(
                """
                INSERT INTO jobs (id, title, company_id, company_name, location, salary_range, status, deadline, description)
                VALUES (9401, 'UT-04 Kanban Integration Job', 2, 'FPT Software', 'Đà Nẵng', '18M', 'APPROVED', '2027-12-31 23:59:59+07', 'UT-04 test JD')
                ON CONFLICT (id) DO NOTHING
                """);
        Application appSub =
                applicationRepository.save(
                        new Application(
                                9401L,
                                1L,
                                801L,
                                "cv-an.pdf",
                                "Board candidate 1",
                                ApplicationStatus.SUBMITTED));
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

        // 5. Assert constant SQL statement count (no N+1) for loading the board via Hibernate stats
        User hr2User = userRepository.findByEmail("hr2@rikkeijobs.test").orElseThrow();
        UserPrincipal hr2Principal =
                new UserPrincipal(hr2User.getId(), hr2User.getEmail(), "HR", 2L, false);

        Statistics stats = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        stats.setStatisticsEnabled(true);
        stats.clear();

        var boardDto = recruitmentBoardService.getJobBoard(9401L, hr2Principal);
        long queryCount = stats.getPrepareStatementCount();
        assertTrue(
                queryCount <= 3L,
                "Expected <= 3 prepared SQL statements for 6-column board load (no N+1), got: "
                        + queryCount);
        assertEquals(6, boardDto.columns().size());

        // 6. Verify HTTP GET /api/v1/jobs/{id}/board returns 6 columns
        mockMvc.perform(get("/api/v1/jobs/9401/board").with(asEmail("hr2@rikkeijobs.test")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.readOnly").value(false))
                .andExpect(jsonPath("$.columns.length()").value(6))
                .andExpect(jsonPath("$.columns[0].status").value("SUBMITTED"))
                .andExpect(jsonPath("$.columns[0].count").value(1));

        // 7. Invalid drag-drop SUBMITTED -> OFFER returns 409 INVALID_TRANSITION
        mockMvc.perform(
                        post("/api/v1/applications/{id}/transition", appSub.getId())
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"toStatus\":\"OFFER\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INVALID_TRANSITION"));

        // 8. Valid drag-drop SUBMITTED -> SCREENING persists on subsequent GET /board (F5)
        mockMvc.perform(
                        post("/api/v1/applications/{id}/transition", appSub.getId())
                                .with(asEmail("hr2@rikkeijobs.test"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"toStatus\":\"SCREENING\"}"))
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
                                .content("{\"toStatus\":\"INTERVIEW\"}"))
                .andExpect(status().isForbidden());
    }
}
